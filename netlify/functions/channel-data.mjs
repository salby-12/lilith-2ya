const CHANNEL_ID = "63886995";
const BASE = "https://web.kick.com/api/v1";
const ALLOWED_ORIGINS = new Set([
  "https://salby-12.github.io",
  "https://lilith-2ya.netlify.app"
]);
const RESOURCES = {
  botrix: "https://botrix.live/api/public/leaderboard?platform=kick&user=lilith_2ya",
  channel: "https://kick.com/api/v2/channels/lilith_2ya/info",
  subscriptions: `${BASE}/channels/${CHANNEL_ID}/subscriptions/leaderboard`,
  kicks: `${BASE}/kicks/${CHANNEL_ID}/leaderboard`,
  videos: `${BASE}/channels/${CHANNEL_ID}/videos`,
  clips: `${BASE}/channels/${CHANNEL_ID}/clips?sort=views&time=all`,
  categories: `${BASE}/channels/${CHANNEL_ID}/recent-categories`,
  prediction: "https://kick.com/api/v2/channels/lilith_2ya/predictions/latest",
  chat: `${BASE}/chat/${CHANNEL_ID}/history`,
  discord: "https://discord.com/api/v9/invites/a4mNMBC2PA?with_counts=true&with_expiration=true&with_permissions=true&with_games=true"
};
const NO_CACHE = new Set(["chat", "channel"]);

function corsHeaders(event) {
  const headers = event.headers || {};
  const origin = headers.origin || headers.Origin;
  const result = { Vary: "Origin" };
  if (ALLOWED_ORIGINS.has(origin)) {
    result["Access-Control-Allow-Origin"] = origin;
    result["Access-Control-Allow-Methods"] = "GET, OPTIONS";
    result["Access-Control-Allow-Headers"] = "Content-Type";
  }
  return result;
}

function respond(statusCode, body, resource, event) {
  return {
    statusCode,
    headers: Object.assign({
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": NO_CACHE.has(resource) ? "no-store" : "public, max-age=30, stale-while-revalidate=60",
      "X-Content-Type-Options": "nosniff"
    }, corsHeaders(event)),
    body: JSON.stringify(body)
  };
}

export async function handler(event) {
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: corsHeaders(event), body: "" };
  }

  const resource = event.queryStringParameters && event.queryStringParameters.resource;
  const url = RESOURCES[resource];
  if (!url) return respond(400, { ok: false, error: "Unknown resource" }, resource, event);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);
  try {
    const response = await fetch(url, {
      headers: {
        Accept: "application/json, text/plain, */*",
        Referer: "https://kick.com/",
        "User-Agent": "Mozilla/5.0 (compatible; Lilith-2ya-community-site/1.0)"
      },
      signal: controller.signal
    });
    if (!response.ok) {
      return respond(502, { ok: false, error: `Upstream request failed (${response.status})`, resource }, resource, event);
    }
    const body = await response.text();
    if (!body.trim()) {
      return respond(502, { ok: false, error: "Upstream returned an empty response", resource }, resource, event);
    }
    let data;
    try {
      data = JSON.parse(body);
    } catch (error) {
      return respond(502, { ok: false, error: "Upstream returned invalid JSON", resource }, resource, event);
    }
    if (data === null || (typeof data !== "object" && !Array.isArray(data))) {
      return respond(502, { ok: false, error: "Upstream returned an unexpected response", resource }, resource, event);
    }
    const empty = Array.isArray(data) ? data.length === 0 : Object.keys(data).length === 0;
    return respond(200, { ok: true, source: "upstream", resource, data, empty }, resource, event);
  } catch (error) {
    const message = error && error.name === "AbortError" ? "Upstream request timed out" : "Upstream request unavailable";
    return respond(502, { ok: false, error: message, resource }, resource, event);
  } finally {
    clearTimeout(timeout);
  }
}
