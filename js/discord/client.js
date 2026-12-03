let adminKey = "";

function encodeAdminKey(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function getDiscordAdminKey() {
  return adminKey;
}

export function setDiscordAdminKey(value) {
  adminKey = value.trim();
}

export async function requestDiscord(action, payload, key = adminKey, signal) {
  if (!key) throw new Error("Enter the Discord admin key first.");
  setDiscordAdminKey(key);
  const response = await fetch("/api/discord", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${encodeAdminKey(adminKey)}`,
    },
    body: JSON.stringify({ action, ...payload }),
    signal,
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Discord request failed.");
  return result;
}
