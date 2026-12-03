const CHANNEL_ID = "63886995";
const BASE = "https://web.kick.com/api/v1";
const RESOURCES = {
  botrix: "https://botrix.live/api/public/leaderboard?platform=kick&user=lilith_2ya",
  channel: "https://kick.com/api/v2/channels/lilith_2ya/info",
  subscriptions: `${BASE}/channels/${CHANNEL_ID}/subscriptions/leaderboard`,
  kicks: `${BASE}/kicks/${CHANNEL_ID}/leaderboard`,
  videos: `${BASE}/channels/${CHANNEL_ID}/videos`,
  clips: `${BASE}/channels/${CHANNEL_ID}/clips?sort=views&time=all`,
  categories: `${BASE}/channels/${CHANNEL_ID}/recent-categories`,
  prediction: "https://kick.com/api/v2/channels/lilith_2ya/predictions/latest",
  emotes: "https://kick.com/emotes/lilith_2ya",
  chat: `${BASE}/chat/${CHANNEL_ID}/history`,
  discord: "https://discord.com/api/v9/invites/a4mNMBC2PA?with_counts=true&with_expiration=true&with_permissions=true&with_games=true"
};
const NO_CACHE = new Set(["chat", "channel"]);

function respond(statusCode, body, resource) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": NO_CACHE.has(resource) ? "no-store" : "public, max-age=30, stale-while-revalidate=60",
      "X-Content-Type-Options": "nosniff"
    },
    body: JSON.stringify(body)
  };
}

export async function handler(event) {
  const resource = event.queryStringParameters && event.queryStringParameters.resource;
  const url = RESOURCES[resource];
  if (!url) return respond(400, { ok: false, error: "Unknown resource" }, resource);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);
  try {
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "Lilith-2ya-community-site/1.0"
      },
      signal: controller.signal
    });
    if (!response.ok) {
      return respond(502, { ok: false, error: `Upstream request failed (${response.status})`, resource }, resource);
    }
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("json")) {
      return respond(502, { ok: false, error: "Upstream did not return JSON", resource }, resource);
    }
    const data = await response.json();
    return respond(200, { ok: true, source: "upstream", resource, data }, resource);
  } catch (error) {
    const message = error && error.name === "AbortError" ? "Upstream request timed out" : "Upstream request unavailable";
    return respond(502, { ok: false, error: message, resource }, resource);
  } finally {
    clearTimeout(timeout);
  }
}
