import { createRequire } from "node:module";
import test from "node:test";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const handler = require("../api/discord.js");

function bearerToken(key) {
  return Buffer.from(key, "utf8").toString("base64url");
}

function mockResponse() {
  return {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

function withEnv(values, callback) {
  const previous = Object.fromEntries(Object.keys(values).map((key) => [key, process.env[key]]));
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  return Promise.resolve()
    .then(callback)
    .finally(() => {
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    });
}

test("Discord endpoint rejects unauthenticated requests", async () => {
  await withEnv({ DISCORD_ADMIN_KEY: "test-admin-key" }, async () => {
    const response = mockResponse();
    await handler({ method: "POST", headers: {}, body: { action: "publish", message: "Hello" } }, response);
    assert.equal(response.statusCode, 401);
    assert.equal(response.body.error, "Invalid admin key.");
  });
});

test("Discord endpoint accepts a UTF-8 admin key encoded as a bearer token", async () => {
  const adminKey = "مفتاح الإدارة";
  await withEnv({
    DISCORD_ADMIN_KEY: adminKey,
    DISCORD_BOT_TOKEN: undefined,
    DISCORD_CHANNEL_ID: undefined,
  }, async () => {
    const response = mockResponse();
    await handler({
      method: "POST",
      headers: { authorization: `Bearer ${bearerToken(adminKey)}` },
      body: { action: "publish", message: "Hello" },
    }, response);
    assert.equal(response.statusCode, 503);
    assert.match(response.body.error, /DISCORD_BOT_TOKEN/);
  });
});

test("Discord endpoint generates an announcement with server-side AI credentials", async () => {
  const previousFetch = globalThis.fetch;
  let providerRequest;
  globalThis.fetch = async (url, options) => {
    providerRequest = { url, options };
    return {
      ok: true,
      json: async () => ({ candidates: [{ content: { parts: [{ text: "New update is live." }] } }] }),
    };
  };
  try {
    await withEnv({
      DISCORD_ADMIN_KEY: "test-admin-key",
      GEMINI_API_KEY: "server-only-test-key",
      LLM_PROVIDER: "gemini",
    }, async () => {
      const response = mockResponse();
      await handler({
        method: "POST",
        headers: { authorization: `Bearer ${bearerToken("test-admin-key")}` },
        body: { action: "generate", changes: "Added a new search filter." },
      }, response);
      assert.equal(response.statusCode, 200);
      assert.equal(response.body.message, "New update is live.");
      assert.equal(providerRequest.options.headers["x-goog-api-key"], "server-only-test-key");
    });
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("Discord endpoint includes the draft and feedback when revising an announcement", async () => {
  const previousFetch = globalThis.fetch;
  let prompt;
  globalThis.fetch = async (url, options) => {
    prompt = JSON.parse(options.body).contents[0].parts[0].text;
    return {
      ok: true,
      json: async () => ({ candidates: [{ content: { parts: [{ text: "Revised announcement." }] } }] }),
    };
  };
  try {
    await withEnv({
      DISCORD_ADMIN_KEY: "test-admin-key",
      GEMINI_API_KEY: "server-only-test-key",
      LLM_PROVIDER: "gemini",
    }, async () => {
      const response = mockResponse();
      await handler({
        method: "POST",
        headers: { authorization: `Bearer ${bearerToken("test-admin-key")}` },
        body: { action: "revise", message: "Initial draft", feedback: "Mention the search filter." },
      }, response);
      assert.equal(response.statusCode, 200);
      assert.equal(response.body.message, "Revised announcement.");
      assert.match(prompt, /Initial draft/);
      assert.match(prompt, /Mention the search filter/);
    });
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("Discord endpoint generates a structured poll draft", async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    assert.match(JSON.parse(options.body).systemInstruction.parts[0].text, /valid JSON/);
    return {
      ok: true,
      json: async () => ({
        candidates: [{
          content: {
            parts: [{ text: JSON.stringify({ question: "Which feature next?", answers: ["Search filters", "Playlists"] }) }],
          },
        }],
      }),
    };
  };
  try {
    await withEnv({
      DISCORD_ADMIN_KEY: "test-admin-key",
      GEMINI_API_KEY: "server-only-test-key",
      LLM_PROVIDER: "gemini",
    }, async () => {
      const response = mockResponse();
      await handler({
        method: "POST",
        headers: { authorization: `Bearer ${bearerToken("test-admin-key")}` },
        body: { action: "generatePoll", topic: "Ask users which feature they want next" },
      }, response);
      assert.equal(response.statusCode, 200);
      assert.deepEqual(response.body.poll, {
        question: "Which feature next?",
        answers: ["Search filters", "Playlists"],
      });
    });
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("Discord endpoint revises the poll question and choices using the requested feedback", async () => {
  const previousFetch = globalThis.fetch;
  let prompt;
  globalThis.fetch = async (url, options) => {
    prompt = JSON.parse(options.body).contents[0].parts[0].text;
    return {
      ok: true,
      json: async () => ({
        candidates: [{
          content: {
            parts: [{ text: JSON.stringify({ question: "Favorite improvement?", answers: ["Search filters", "Faster loading"] }) }],
          },
        }],
      }),
    };
  };
  try {
    await withEnv({
      DISCORD_ADMIN_KEY: "test-admin-key",
      GEMINI_API_KEY: "server-only-test-key",
      LLM_PROVIDER: "gemini",
    }, async () => {
      const response = mockResponse();
      await handler({
        method: "POST",
        headers: { authorization: `Bearer ${bearerToken("test-admin-key")}` },
        body: {
          action: "revisePoll",
          question: "Which thing should improve?",
          answers: ["Search", "Loading"],
          feedback: "Make the question about favorite improvements.",
        },
      }, response);
      assert.equal(response.statusCode, 200);
      assert.deepEqual(response.body.poll.answers, ["Search filters", "Faster loading"]);
      assert.match(prompt, /Which thing should improve/);
      assert.match(prompt, /Make the question about favorite improvements/);
    });
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("Discord endpoint publishes a native poll with the approved settings", async () => {
  const previousFetch = globalThis.fetch;
  let discordRequest;
  globalThis.fetch = async (url, options) => {
    discordRequest = { url, options };
    return { ok: true, json: async () => ({ id: "poll-message-id" }) };
  };
  try {
    await withEnv({
      DISCORD_ADMIN_KEY: "test-admin-key",
      DISCORD_BOT_TOKEN: "server-only-bot-token",
      DISCORD_CHANNEL_ID: "channel-id",
    }, async () => {
      const response = mockResponse();
      await handler({
        method: "POST",
        headers: { authorization: `Bearer ${bearerToken("test-admin-key")}` },
        body: {
          action: "publishPoll",
          question: "Which feature next?",
          answers: ["Search filters", "Playlists"],
          duration: 48,
          allowMultiselect: true,
        },
      }, response);
      const requestBody = JSON.parse(discordRequest.options.body);
      assert.equal(response.statusCode, 200);
      assert.deepEqual(requestBody.poll, {
        question: { text: "Which feature next?" },
        answers: [
          { poll_media: { text: "Search filters" } },
          { poll_media: { text: "Playlists" } },
        ],
        duration: 48,
        allow_multiselect: true,
        layout_type: 1,
      });
    });
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("Discord endpoint publishes only after an authorized publish action and disables mentions", async () => {
  const previousFetch = globalThis.fetch;
  let discordRequest;
  globalThis.fetch = async (url, options) => {
    discordRequest = { url, options };
    return { ok: true, json: async () => ({ id: "message-id" }) };
  };
  try {
    await withEnv({
      DISCORD_ADMIN_KEY: "test-admin-key",
      DISCORD_BOT_TOKEN: "server-only-bot-token",
      DISCORD_CHANNEL_ID: "channel-id",
    }, async () => {
      const response = mockResponse();
      await handler({
        method: "POST",
        headers: { authorization: `Bearer ${bearerToken("test-admin-key")}` },
        body: { action: "publish", message: "Release notes" },
      }, response);
      assert.equal(response.statusCode, 200);
      assert.equal(response.body.published, true);
      assert.equal(discordRequest.options.headers.authorization, "Bot server-only-bot-token");
      assert.deepEqual(JSON.parse(discordRequest.options.body).allowed_mentions, { parse: [] });
    });
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("Discord endpoint surfaces permission codes and targeted guidance", async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: false,
    status: 403,
    json: async () => ({ code: 50001, message: "Missing Access" }),
  });
  try {
    await withEnv({
      DISCORD_ADMIN_KEY: "test-admin-key",
      DISCORD_BOT_TOKEN: "server-only-bot-token",
      DISCORD_CHANNEL_ID: "channel-id",
    }, async () => {
      const response = mockResponse();
      await handler({
        method: "POST",
        headers: { authorization: `Bearer ${bearerToken("test-admin-key")}` },
        body: { action: "publish", message: "Release notes" },
      }, response);
      assert.equal(response.statusCode, 502);
      assert.match(response.body.error, /code 50001: Missing Access/);
      assert.match(response.body.error, /channel ID, not the server ID/);
    });
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("Discord endpoint explains invalid bot credentials without exposing the token", async () => {
  const previousFetch = globalThis.fetch;
  let requestAuthorization;
  globalThis.fetch = async (url, options) => {
    requestAuthorization = options.headers.authorization;
    return {
      ok: false,
      status: 401,
      json: async () => ({ message: "401: Unauthorized" }),
    };
  };
  try {
    await withEnv({
      DISCORD_ADMIN_KEY: "test-admin-key",
      DISCORD_BOT_TOKEN: "server-only-bot-token",
      DISCORD_CHANNEL_ID: "channel-id",
    }, async () => {
      const response = mockResponse();
      await handler({
        method: "POST",
        headers: { authorization: `Bearer ${bearerToken("test-admin-key")}` },
        body: { action: "publish", message: "Release notes" },
      }, response);
      assert.equal(response.statusCode, 502);
      assert.match(requestAuthorization, /^Bot server-only-bot-token$/);
      assert.match(response.body.error, /raw bot token.*do not include the 'Bot ' prefix/);
      assert.doesNotMatch(response.body.error, /server-only-bot-token/);
    });
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("Discord endpoint enforces Discord's message length limit", async () => {
  await withEnv({ DISCORD_ADMIN_KEY: "test-admin-key" }, async () => {
    const response = mockResponse();
    await handler({
      method: "POST",
      headers: { authorization: `Bearer ${bearerToken("test-admin-key")}` },
      body: { action: "publish", message: "x".repeat(2001) },
    }, response);
    assert.equal(response.statusCode, 400);
    assert.match(response.body.error, /2000/);
  });
});
