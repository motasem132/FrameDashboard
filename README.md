# Frame Admin Preview

A static dashboard preview with a Vercel serverless AI chat. The dashboard metrics, tables, and local assistant are sample data; the AI chat is not connected to Frame's production data.

## Deploy to Vercel

Import this folder as a Vercel project. Add one provider's server-side environment variables in **Project Settings → Environment Variables**:

Gemini:

```text
LLM_PROVIDER=gemini
GEMINI_API_KEY=your-gemini-api-key
LLM_MODEL=gemini-3.5-flash-lite
```

Anthropic:

```text
LLM_PROVIDER=anthropic
LLM_API_KEY=your-anthropic-api-key
LLM_MODEL=claude-3-5-sonnet-20241022
```

`LLM_MODEL` is optional. Redeploy after changing environment variables. Enable Vercel Deployment Protection before using a paid AI key; without access protection, visitors may use the AI endpoint and consume the provider quota.

The server-side `/api/agent` function reads the key from the Vercel environment and never exposes it to browser code. Do not commit provider keys or put them in `js/` files.

## Discord announcements

From Chat or the **Create Discord post** shortcut below **New chat**, request an announcement from release notes or a native Discord poll. For example, ask Chat to "create an announcement" or "اعمل تصويت". Review/edit the draft, request revisions in Chat or on its review card, and approve it there to publish. Polls support 2–10 choices, a 1–768 hour duration, and optional multiple-choice voting. Configure these Vercel environment variables:

```text
DISCORD_BOT_TOKEN=your-discord-bot-token
DISCORD_CHANNEL_ID=your-announcements-channel-id
DISCORD_ADMIN_KEY=a-long-random-admin-secret
```

Invite the bot to your server with permission to view the target channel and send messages. Use the channel ID for the channel where announcements should appear (for example, `#general`). Keep the bot token server-side. Configure the admin key on the server, then enter it in the Discord post page or the review card in Chat; it is sent over HTTPS and is not saved in browser storage. Set a long, unique admin key and share it only with trusted admins. Redeploy after setting these variables. Discord notifications are sent with mention parsing disabled.

Protect the Vercel deployment and `/api/agent` as recommended above. The announcement endpoint separately requires `DISCORD_ADMIN_KEY`.

## Local preview

For the mocked assistant and sample dashboard, set `AI_BACKEND` to `"demo"` in `js/config.js`, then serve the folder:

```powershell
python -m http.server 8000
```

Open `http://localhost:8000`. To test the Vercel API locally, use `vercel dev` with the provider environment variables available to the Vercel CLI.

## Tests

```powershell
node --test tests/vercelAgent.test.mjs tests/demoAgent.test.mjs tests/discord.test.mjs
```

## Project structure

- `index.html`, `css/`, `js/` — dashboard preview and browser code.
- `api/agent.js` — Vercel serverless endpoint for Gemini or Anthropic.
- `api/discord.js` — authenticated draft/revision and Discord publishing endpoint.
- `tests/` — focused API behavior tests.
- `docs/VERCEL.md` — deployment and environment setup.
