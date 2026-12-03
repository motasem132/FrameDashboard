export async function requestDiscord(action, payload, signal) {
  const response = await fetch("/api/discord", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action, ...payload }),
    signal,
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Discord request failed.");
  return result;
}
