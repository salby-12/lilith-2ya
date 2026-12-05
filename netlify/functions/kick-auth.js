const {
  createHash,
  createHmac,
  createSign,
  randomBytes,
  timingSafeEqual
} = require("node:crypto");

const DEFAULT_REDIRECT_URI = "https://lilith-2ya.netlify.app/.netlify/functions/kick-auth";
const DEFAULT_RETURN_URL = "https://salby-12.github.io/lilith-2ya/";
const SESSION_COOKIE = "__Host-kick_session";
const STATE_COOKIE = "__Host-kick_oauth_state";
const VERIFIER_COOKIE = "__Host-kick_code_verifier";
const RETURN_URL_COOKIE = "__Host-kick_return_url";
const SESSION_MAX_AGE = 60 * 60;
const FLOW_MAX_AGE = 10 * 60;
const BOTRIX_URL = "https://botrix.live/api/public/leaderboard?platform=kick&user=lilith_2ya";
const FIREBASE_SCOPE = "https://www.googleapis.com/auth/firebase.database";

function base64Url(value) {
  return Buffer.from(value).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function cookiesFrom(event) {
  const headers = event.headers || {};
  const cookieHeader = headers.cookie || headers.Cookie || "";
  return cookieHeader.split(";").reduce(function (result, part) {
    const separator = part.indexOf("=");
    if (separator > 0) {
      result[part.slice(0, separator).trim()] = part.slice(separator + 1).trim();
    }
    return result;
  }, {});
}

function cookie(name, value, maxAge) {
  return name + "=" + value + "; Path=/; Max-Age=" + maxAge + "; Secure; HttpOnly; SameSite=Lax";
}

function clearCookie(name) {
  return cookie(name, "", 0);
}

function configuredReturnUrls() {
  const urls = new Set([
    DEFAULT_RETURN_URL,
    "https://lilith-2ya.netlify.app/"
  ]);
  if (process.env.LILITH_PUBLIC_URL) {
    try {
      const url = new URL(process.env.LILITH_PUBLIC_URL);
      if (url.protocol === "https:" && !url.search && !url.hash && !url.username && !url.password) {
        urls.add(url.toString().endsWith("/") ? url.toString() : url.toString() + "/");
      }
    } catch (error) {
      console.error("Ignoring invalid LILITH_PUBLIC_URL.");
    }
  }
  return urls;
}

function safeReturnUrl(value) {
  const urls = configuredReturnUrls();
  return urls.has(value) ? value : DEFAULT_RETURN_URL;
}

function corsHeaders(event) {
  const headers = event && event.headers ? event.headers : {};
  const origin = headers.origin || headers.Origin;
  const allowedOrigins = new Set(Array.from(configuredReturnUrls()).map(function (value) {
    return new URL(value).origin;
  }));
  allowedOrigins.add("https://lilith-2ya.netlify.app");
  const result = { Vary: "Origin" };
  if (allowedOrigins.has(origin)) {
    result["Access-Control-Allow-Origin"] = origin;
    result["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    result["Access-Control-Allow-Headers"] = "Authorization, Content-Type";
  }
  return result;
}

function response(statusCode, body, headers, cookies, event) {
  const result = {
    statusCode: statusCode,
    headers: Object.assign({
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer"
    }, headers || {}, corsHeaders(event))
  };
  if (body !== null && body !== undefined) {
    result.headers["Content-Type"] = "application/json; charset=utf-8";
    result.body = JSON.stringify(body);
  }
  if (cookies && cookies.length) {
    result.multiValueHeaders = { "Set-Cookie": cookies };
  }
  return result;
}

function json(statusCode, body, cookies, event) {
  return response(statusCode, body, null, cookies, event);
}

function redirect(url, cookies) {
  return response(302, null, { Location: url }, cookies);
}

function rootRedirect(result, cookies, returnUrl, username, syncStatus) {
  const url = new URL(safeReturnUrl(returnUrl));
  url.searchParams.set("auth", result);
  if (!["success", "cancelled", "logout"].includes(result)) url.searchParams.set("reason", result);
  if (result === "success" && username) url.searchParams.set("username", username);
  if (result === "success" && syncStatus) url.searchParams.set("sync", syncStatus);
  return redirect(url.toString(), cookies);
}

function configuration() {
  const clientId = process.env.KICK_CLIENT_ID;
  const clientSecret = process.env.KICK_CLIENT_SECRET;
  const redirectUri = process.env.KICK_REDIRECT_URI || DEFAULT_REDIRECT_URI;
  if (!clientId || !clientSecret) return null;
  try {
    const parsedRedirectUri = new URL(redirectUri);
    if (parsedRedirectUri.protocol !== "https:" || parsedRedirectUri.username || parsedRedirectUri.password) return null;
  } catch (error) {
    return null;
  }
  return { clientId: clientId, clientSecret: clientSecret, redirectUri: redirectUri };
}

function sessionKey(clientSecret) {
  return createHash("sha256").update("lilith-2ya-session:").update(clientSecret).digest();
}

function createSession(profile, clientSecret) {
  const payload = base64Url(JSON.stringify({
    user_id: profile.user_id,
    username: profile.username,
    profile_picture: profile.profile_picture,
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE
  }));
  const signature = base64Url(createHmac("sha256", sessionKey(clientSecret)).update(payload).digest());
  return payload + "." + signature;
}

function verifySession(value, clientSecret) {
  if (!value || value.length > 4096 || !clientSecret) return null;
  const parts = value.split(".");
  if (parts.length !== 2) return null;
  const expected = base64Url(createHmac("sha256", sessionKey(clientSecret)).update(parts[0]).digest());
  const actualBytes = Buffer.from(parts[1]);
  const expectedBytes = Buffer.from(expected);
  if (actualBytes.length !== expectedBytes.length || !timingSafeEqual(actualBytes, expectedBytes)) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[0].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
    if (!payload.username || !Number.isFinite(payload.exp) || payload.exp <= Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch (error) {
    return null;
  }
}

function sameValue(left, right) {
  if (!left || !right || left.length > 256 || right.length > 256) return false;
  const leftBytes = Buffer.from(left);
  const rightBytes = Buffer.from(right);
  return leftBytes.length === rightBytes.length && timingSafeEqual(leftBytes, rightBytes);
}

async function fetchJson(url, options) {
  const controller = new AbortController();
  const timeout = setTimeout(function () { controller.abort(); }, 9000);
  try {
    const requestOptions = Object.assign({}, options || {}, { signal: controller.signal });
    const upstream = await fetch(url, requestOptions);
    const body = await upstream.text();
    let payload;
    try {
      payload = body ? JSON.parse(body) : null;
    } catch (error) {
      throw new Error("Upstream returned invalid JSON");
    }
    if (!upstream.ok) throw new Error("Upstream request failed");
    if (!payload || typeof payload !== "object") throw new Error("Upstream response was empty");
    return payload;
  } finally {
    clearTimeout(timeout);
  }
}

function firstUser(payload) {
  if (Array.isArray(payload.data)) return payload.data[0] || null;
  if (payload.data && typeof payload.data === "object") return payload.data;
  if (Array.isArray(payload.users)) return payload.users[0] || null;
  return payload;
}

function extractRows(payload, depth) {
  const level = depth || 0;
  if (level > 4 || !payload || typeof payload !== "object") return [];
  if (Array.isArray(payload)) return payload;
  for (const key of ["data", "leaderboard", "results", "users", "items"]) {
    if (Array.isArray(payload[key])) return payload[key];
    if (payload[key] && typeof payload[key] === "object") {
      const rows = extractRows(payload[key], level + 1);
      if (rows.length) return rows;
    }
  }
  return [];
}

function numericValue(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

async function lookupBotrix(username) {
  try {
    const payload = await fetchJson(BOTRIX_URL, {
      headers: {
        Accept: "application/json",
        "User-Agent": "Mozilla/5.0 (compatible; Lilith-2ya-community-site/1.0)"
      }
    });
    const rows = extractRows(payload);
    const target = String(username).trim().toLowerCase();
    const index = rows.findIndex(function (entry) {
      const name = entry && (entry.name || entry.username);
      return typeof name === "string" && name.trim().toLowerCase() === target;
    });
    if (index < 0) return { available: true, found: false, points: null, level: null, xp: null, rank: null };
    const entry = rows[index];
    return {
      available: true,
      found: true,
      points: numericValue(entry.points),
      level: numericValue(entry.level),
      xp: numericValue(entry.xp),
      rank: numericValue(entry.rank) || index + 1
    };
  } catch (error) {
    return { available: false, found: false, points: null, level: null, xp: null, rank: null };
  }
}

function serverTimestamp() {
  return { ".sv": "timestamp" };
}

function firebaseServiceAccount() {
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) return null;
  let account;
  try {
    account = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
  } catch (error) {
    throw new Error("FIREBASE_SERVICE_ACCOUNT is not valid JSON.");
  }
  if (!account.project_id || !account.client_email || !account.private_key) {
    throw new Error("FIREBASE_SERVICE_ACCOUNT is incomplete.");
  }
  return account;
}

async function firebaseAccessToken(account) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64Url(JSON.stringify({
    iss: account.client_email,
    scope: FIREBASE_SCOPE,
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 300
  }));
  const unsigned = header + "." + payload;
  const signer = createSign("RSA-SHA256");
  signer.update(unsigned);
  signer.end();
  const assertion = unsigned + "." + base64Url(signer.sign(account.private_key));
  const token = await fetchJson("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: assertion
    }).toString()
  });
  if (typeof token.access_token !== "string" || !token.access_token) {
    throw new Error("Firebase access token was not returned.");
  }
  return token.access_token;
}

async function syncVerifiedMember(profile, botrix) {
  if (!botrix.available || !botrix.found) return "not_found";
  try {
    const account = firebaseServiceAccount();
    if (!account) return "not_configured";
    const databaseUrl = process.env.FIREBASE_DATABASE_URL ||
      "https://" + account.project_id + "-default-rtdb.firebaseio.com";
    const parsedDatabaseUrl = new URL(databaseUrl);
    if (parsedDatabaseUrl.protocol !== "https:" || parsedDatabaseUrl.username || parsedDatabaseUrl.password) {
      throw new Error("FIREBASE_DATABASE_URL must be an HTTPS URL.");
    }

    const token = await firebaseAccessToken(account);
    const username = profile.username.toLowerCase();
    const memberUrl = new URL(
      "/lilith_2ya/members/" + encodeURIComponent(username) + ".json",
      parsedDatabaseUrl.origin
    );
    const write = await fetch(memberUrl, {
      method: "PATCH",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: "Bearer " + token
      },
      body: JSON.stringify({
        username: profile.username,
        userId: profile.user_id,
        profilePicture: profile.profile_picture,
        identityVerified: true,
        botrix: botrix,
        updatedAt: serverTimestamp()
      })
    });
    if (!write.ok) throw new Error("Firebase member update failed.");
    return "saved";
  } catch (error) {
    console.error("Verified member sync failed.", error && error.message ? error.message : "unknown error");
    return "unavailable";
  }
}

async function verifyKickAccessToken(accessToken) {
  const payload = await fetchJson("https://api.kick.com/public/v1/users", {
    headers: {
      Accept: "application/json",
      Authorization: "Bearer " + accessToken
    }
  });
  const user = firstUser(payload);
  const username = user && (user.username || user.name);
  if (!user || typeof username !== "string" || !/^[a-zA-Z0-9_]{1,25}$/.test(username.trim())) {
    throw new Error("Kick did not return a valid user profile.");
  }
  return {
    user_id: user.user_id || user.id || null,
    username: username.trim(),
    profile_picture: typeof user.profile_picture === "string" && user.profile_picture.startsWith("https://")
      ? user.profile_picture
      : ""
  };
}

async function syncWithAccessToken(event) {
  const headers = event.headers || {};
  const authorization = headers.authorization || headers.Authorization || "";
  const match = /^Bearer\s+(.+)$/i.exec(authorization);
  if (!match) return json(401, { ok: false, error: "Kick sign-in is required." }, null, event);
  try {
    const profile = await verifyKickAccessToken(match[1]);
    const botrix = await lookupBotrix(profile.username);
    const sync = await syncVerifiedMember(profile, botrix);
    return json(200, { ok: true, user: profile, botrix: botrix, sync: sync }, null, event);
  } catch (error) {
    console.error("Kick sign-in verification failed.", error && error.message ? error.message : "unknown error");
    return json(401, { ok: false, error: "Kick sign-in could not be verified." }, null, event);
  }
}

async function startLogin(event) {
  const config = configuration();
  const query = event.queryStringParameters || {};
  const returnUrl = safeReturnUrl(query.returnTo);
  if (!config) return rootRedirect("config", [], returnUrl);

  const verifier = base64Url(randomBytes(32));
  const challenge = base64Url(createHash("sha256").update(verifier).digest());
  const state = base64Url(randomBytes(32));
  const authorizeUrl = new URL("https://id.kick.com/oauth/authorize");
  authorizeUrl.searchParams.set("response_type", "code");
  authorizeUrl.searchParams.set("client_id", config.clientId);
  authorizeUrl.searchParams.set("redirect_uri", config.redirectUri);
  authorizeUrl.searchParams.set("scope", "user:read");
  authorizeUrl.searchParams.set("code_challenge", challenge);
  authorizeUrl.searchParams.set("code_challenge_method", "S256");
  authorizeUrl.searchParams.set("state", state);

  return redirect(authorizeUrl.toString(), [
    cookie(STATE_COOKIE, state, FLOW_MAX_AGE),
    cookie(VERIFIER_COOKIE, verifier, FLOW_MAX_AGE),
    cookie(RETURN_URL_COOKIE, encodeURIComponent(returnUrl), FLOW_MAX_AGE)
  ]);
}

async function handleCallback(event) {
  const config = configuration();
  const query = event.queryStringParameters || {};
  const cookies = cookiesFrom(event);
  let returnUrl = DEFAULT_RETURN_URL;
  try {
    returnUrl = safeReturnUrl(decodeURIComponent(cookies[RETURN_URL_COOKIE] || ""));
  } catch (error) {
    returnUrl = DEFAULT_RETURN_URL;
  }
  const clearFlowCookies = [
    clearCookie(STATE_COOKIE),
    clearCookie(VERIFIER_COOKIE),
    clearCookie(RETURN_URL_COOKIE)
  ];
  const callbackState = query.state;
  const savedState = cookies[STATE_COOKIE];
  const verifier = cookies[VERIFIER_COOKIE];

  if (!sameValue(callbackState, savedState) || !verifier) {
    return rootRedirect("state", clearFlowCookies, returnUrl);
  }
  if (query.error) {
    return rootRedirect(query.error === "access_denied" ? "cancelled" : "kick", clearFlowCookies, returnUrl);
  }
  if (!config) return rootRedirect("config", clearFlowCookies, returnUrl);
  if (typeof query.code !== "string" || query.code.length < 1 || query.code.length > 4096) {
    return rootRedirect("code", clearFlowCookies, returnUrl);
  }

  try {
    const tokenBody = new URLSearchParams({
      grant_type: "authorization_code",
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
      code: query.code,
      code_verifier: verifier
    });
    const token = await fetchJson("https://id.kick.com/oauth/token", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: tokenBody.toString()
    });
    if (typeof token.access_token !== "string" || !token.access_token) {
      return rootRedirect("token", clearFlowCookies, returnUrl);
    }

    const profile = await verifyKickAccessToken(token.access_token);
    const session = createSession(profile, config.clientSecret);
    const botrix = await lookupBotrix(profile.username);
    const syncStatus = await syncVerifiedMember(profile, botrix);
    return rootRedirect("success", clearFlowCookies.concat([
      cookie(SESSION_COOKIE, session, SESSION_MAX_AGE)
    ]), returnUrl, profile.username, syncStatus);
  } catch (error) {
    return rootRedirect("kick", clearFlowCookies, returnUrl);
  }
}

async function currentUser(event) {
  const config = configuration();
  if (!config) return json(503, { ok: false, error: "Authentication is not configured" }, null, event);
  const cookies = cookiesFrom(event);
  const user = verifySession(cookies[SESSION_COOKIE], config.clientSecret);
  if (!user) {
    const expired = cookies[SESSION_COOKIE] ? [clearCookie(SESSION_COOKIE)] : [];
    return json(200, { ok: true, loggedIn: false }, expired, event);
  }
  const botrix = await lookupBotrix(user.username);
  return json(200, {
    ok: true,
    loggedIn: true,
    user: {
      user_id: user.user_id,
      username: user.username,
      profile_picture: user.profile_picture
    },
    botrix: botrix
  }, null, event);
}

function logout(event) {
  return rootRedirect("logout", [
    clearCookie(SESSION_COOKIE),
    clearCookie(STATE_COOKIE),
    clearCookie(VERIFIER_COOKIE),
    clearCookie(RETURN_URL_COOKIE)
  ], safeReturnUrl((event.queryStringParameters || {}).returnTo));
}

exports.handler = async function (event) {
  const query = event.queryStringParameters || {};
  const action = query.action || "";
  const method = event.httpMethod || "GET";

  if (method === "OPTIONS") {
    return response(204, null, null, null, event);
  }
  if (action === "login") {
    if (method !== "GET") return json(405, { ok: false, error: "Method not allowed" }, null, event);
    return startLogin(event);
  }
  if (action === "me") {
    if (method !== "GET") return json(405, { ok: false, error: "Method not allowed" }, null, event);
    return currentUser(event);
  }
  if (action === "sync") {
    if (method !== "POST") return json(405, { ok: false, error: "Method not allowed" }, null, event);
    return syncWithAccessToken(event);
  }
  if (action === "logout") {
    if (method !== "GET") return json(405, { ok: false, error: "Method not allowed" }, null, event);
    return logout(event);
  }
  if (method !== "GET") return json(405, { ok: false, error: "Method not allowed" }, null, event);
  return handleCallback(event);
};
