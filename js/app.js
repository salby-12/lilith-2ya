(function () {
  "use strict";

  const config = window.LILITH_CONFIG;
  const firebaseConfig = window.LILITH_FIREBASE_CONFIG;
  const numberFormat = new Intl.NumberFormat("ar");
  let leaderboard = config.fallbacks.botrix.slice();
  let chatMessages = [];
  let firebaseStatsLoaded = false;
  let firebaseStatsData = null;
  let firebaseLeaderboardLoaded = false;
  let botrixLeaderboardLoaded = false;
  let firebaseChatLoaded = false;
  let infoBaseline = window.LILITH_INFO_FALLBACK && typeof window.LILITH_INFO_FALLBACK === "object"
    ? window.LILITH_INFO_FALLBACK
    : {};
  let infoBaselinePromise = null;
  let contentData = {};
  let publicContentData = {};
  let firebaseContentData = {};
  const leaderboardSortKeys = ["xp", "points", "watchtime", "level"];
  const RANK_HISTORY_KEY = "lilith_2ya_rank_history";
  let rankHistory = readRankHistory();
  let rankMovements = {};

  function initializeRealtimeDatabase() {
    if (!window.validateFirebaseConfig(firebaseConfig)) {
      console.error("Firebase configuration is incomplete or invalid.");
      return null;
    }
    if (!window.firebase || typeof window.firebase.database !== "function") {
      console.error("Firebase Realtime Database SDK failed to load.");
      return null;
    }

    try {
      const app = window.firebase.apps.length
        ? window.firebase.app()
        : window.firebase.initializeApp(firebaseConfig);
      return app.database();
    } catch (error) {
      console.error("Firebase Realtime Database initialization failed.", error);
      return null;
    }
  }

  window.LILITH_DATABASE = initializeRealtimeDatabase();
  const database = window.LILITH_DATABASE;
  const DATABASE_ROOT = "lilith_2ya/";

  function ref(path) {
    if (!database) throw new Error("Realtime Database is not initialized.");
    return database.ref(DATABASE_ROOT + path);
  }

  function onValue(reference, callback, onError) {
    return reference.on("value", callback, onError);
  }

  function byId(id) {
    return document.getElementById(id);
  }

  function initSakuraCanvas() {
    const canvas = byId("sakura-canvas");
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let width = 0;
    let height = 0;
    let particles = [];
    let pointer = { x: -1000, y: -1000 };
    let frame = 0;

    function resize() {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      const count = width < 640 ? 24 : 52;
      particles = Array.from({ length: count }, function (_, index) {
        return {
          sparkle: index % 5 === 0,
          x: Math.random() * width,
          y: Math.random() * height,
          size: index % 5 === 0 ? Math.random() * 1.5 + 1 : Math.random() * 4 + 3,
          speed: Math.random() * 0.55 + 0.3,
          drift: (Math.random() - 0.5) * 0.35,
          angle: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 0.012,
          alpha: Math.random() * 0.4 + 0.18
        };
      });
      if (motionPreference.matches) context.clearRect(0, 0, width, height);
    }

    function animate() {
      frame = 0;
      if (motionPreference.matches || document.hidden) return;
      context.clearRect(0, 0, width, height);
      particles.forEach(function (particle) {
        particle.y += particle.speed;
        particle.x += particle.drift + Math.sin(particle.angle) * 0.16;
        particle.angle += particle.spin;

        const deltaX = particle.x - pointer.x;
        const deltaY = particle.y - pointer.y;
        const distanceSquared = deltaX * deltaX + deltaY * deltaY;
        if (distanceSquared < 8100 && distanceSquared > 0) {
          const distance = Math.sqrt(distanceSquared);
          particle.x += deltaX / distance;
          particle.y += deltaY / distance;
        }

        if (particle.y > height + 12) {
          particle.y = -12;
          particle.x = Math.random() * width;
        }
        if (particle.x > width + 12) particle.x = -12;
        if (particle.x < -12) particle.x = width + 12;

        context.globalAlpha = particle.alpha;
        context.fillStyle = particle.sparkle ? "#ffd9ec" : (particle.angle % 2 < 1 ? "#ff79b9" : "#ffb0d2");
        context.beginPath();
        if (particle.sparkle) {
          context.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
        } else {
          context.save();
          context.translate(particle.x, particle.y);
          context.rotate(particle.angle);
          context.moveTo(0, -particle.size);
          context.bezierCurveTo(particle.size, -particle.size, particle.size, particle.size, 0, particle.size * 1.2);
          context.bezierCurveTo(-particle.size, particle.size, -particle.size, -particle.size, 0, -particle.size);
          context.restore();
        }
        context.fill();
      });
      context.globalAlpha = 1;
      frame = window.requestAnimationFrame(animate);
    }

    function stop() {
      if (frame) window.cancelAnimationFrame(frame);
      frame = 0;
      context.clearRect(0, 0, width, height);
    }

    function start() {
      if (!motionPreference.matches && !document.hidden && !frame) {
        frame = window.requestAnimationFrame(animate);
      }
    }

    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("pointermove", function (event) {
      pointer = { x: event.clientX, y: event.clientY };
    }, { passive: true });
    window.addEventListener("pointerleave", function () {
      pointer = { x: -1000, y: -1000 };
    }, { passive: true });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) stop();
      else start();
    });
    if (typeof motionPreference.addEventListener === "function") {
      motionPreference.addEventListener("change", function () {
        if (motionPreference.matches) stop();
        else start();
      });
    } else if (typeof motionPreference.addListener === "function") {
      motionPreference.addListener(function () {
        if (motionPreference.matches) stop();
        else start();
      });
    }
    resize();
    start();
  }

  function updateMoroccoSchedule() {
    const clock = byId("morocco-clock");
    if (!clock) return;
    const now = new Date();
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Africa/Casablanca",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23"
    }).formatToParts(now);
    const timeParts = {};
    parts.forEach(function (part) {
      if (part.type !== "literal") timeParts[part.type] = Number(part.value);
    });
    clock.textContent = [timeParts.hour, timeParts.minute, timeParts.second]
      .map(function (value) { return String(value).padStart(2, "0"); }).join(":");
  }

  function setText(id, value) {
    const node = byId(id);
    if (node) node.textContent = value;
  }

  function formatNumber(value) {
    const numeric = Number(value);
    return Number.isFinite(numeric) ? numberFormat.format(numeric) : "—";
  }

  function firstDefined() {
    for (let index = 0; index < arguments.length; index += 1) {
      const value = arguments[index];
      if (value !== undefined && value !== null && value !== "") return value;
    }
    return null;
  }

  function readRankHistory() {
    try {
      const saved = window.sessionStorage.getItem(RANK_HISTORY_KEY);
      const parsed = saved ? JSON.parse(saved) : {};
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch (error) {
      console.warn("Could not read the previous leaderboard ranks.", error);
      return {};
    }
  }

  function sortedLeaderboard(entries, sortKey) {
    return entries.slice().sort(function (left, right) {
      const difference = (Number(right[sortKey]) || 0) - (Number(left[sortKey]) || 0);
      return difference || String(left.name || "").localeCompare(String(right.name || ""));
    });
  }

  function setLeaderboard(entries) {
    leaderboard = entries;
    const nextHistory = {};
    const nextMovements = {};
    leaderboardSortKeys.forEach(function (sortKey) {
      const ranked = sortedLeaderboard(entries, sortKey);
      const previous = rankHistory[sortKey] || {};
      const current = {};
      ranked.forEach(function (entry, index) {
        const key = String(entry.name || "").trim().toLowerCase();
        if (!key) return;
        const currentRank = index + 1;
        current[key] = currentRank;
        const previousRank = Number(previous[key]);
        if (Number.isFinite(previousRank) && previousRank !== currentRank) {
          if (!nextMovements[sortKey]) nextMovements[sortKey] = {};
          nextMovements[sortKey][key] = {
            direction: currentRank < previousRank ? "up" : "down",
            distance: Math.abs(previousRank - currentRank),
            previousRank: previousRank,
            currentRank: currentRank
          };
        }
      });
      nextHistory[sortKey] = current;
    });
    rankHistory = nextHistory;
    rankMovements = nextMovements;
    try {
      window.sessionStorage.setItem(RANK_HISTORY_KEY, JSON.stringify(rankHistory));
    } catch (error) {
      console.warn("Could not save the current leaderboard ranks for this session.", error);
    }
  }

  function asList(data, depth) {
    const level = depth || 0;
    if (level > 4) return [];
    if (Array.isArray(data)) return data;
    if (!data || typeof data !== "object") return [];
    if (typeof data.content === "string" && data.sender && typeof data.sender === "object") return [data];
    for (const key of ["data", "items", "results", "videos", "clips", "categories", "messages", "leaderboard", "gifts", "kicks_gifts_lifetime", "outcomes"]) {
      if (Array.isArray(data[key])) return data[key];
      if (data[key] && typeof data[key] === "object") {
        const nested = asList(data[key], level + 1);
        if (nested.length) return nested;
      }
    }
    return Object.keys(data).map(function (key) {
      const value = data[key];
      return value && typeof value === "object" ? Object.assign({ id: key }, value) : value;
    }).filter(function (value) { return value !== undefined && value !== null; });
  }

  function leaderboardEntries(data) {
    const list = asList(data);
    if (list.length) return list;
    if (!data || typeof data !== "object" || Array.isArray(data)) return [];
    return Object.keys(data).map(function (name) {
      const entry = data[name];
      return entry && typeof entry === "object"
        ? Object.assign({ name: name }, entry)
        : null;
    }).filter(Boolean);
  }

  function databaseError(resource, error) {
    const code = error && error.code ? " (" + error.code + ")" : "";
    console.warn("Realtime Database " + resource + " request failed" + code + "; keeping fallback data.", error);
  }

  async function fetchResource(resource) {
    const publicUrl = config.publicDataEndpoints && config.publicDataEndpoints[resource];
    const endpoint = publicUrl || config.channelDataEndpoint;
    if (!endpoint) throw new Error("Data source is not configured for " + resource + ".");
    const url = new URL(endpoint);
    if (!publicUrl) url.searchParams.set("resource", resource);
    const response = await fetch(url.toString(), {
      headers: { Accept: "application/json" },
      cache: resource === "chat" || resource === "channel" ? "no-store" : "default"
    });
    const payload = await response.json();
    if (!response.ok || payload.ok === false) {
      throw new Error(payload.error || "Failed to load " + resource + ".");
    }
    return payload.ok === true ? payload : { ok: true, source: "public", resource: resource, data: payload };
  }

  function loadInfoBaseline() {
    if (!infoBaselinePromise) {
      infoBaselinePromise = fetch("./info.txt", { headers: { Accept: "application/json, text/plain" }, cache: "no-store" })
        .then(function (response) {
          if (!response.ok) throw new Error("info.txt returned " + response.status + ".");
          return response.text();
        })
        .then(function (text) {
          const data = JSON.parse(text);
          if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("info.txt must contain a JSON object.");
          const embedded = window.LILITH_INFO_FALLBACK || {};
          infoBaseline = Object.assign({}, embedded, data, {
            stats: Object.assign({}, embedded.stats || {}, data.stats || {}),
            content: Object.assign({}, embedded.content || {}, data.content || {})
          });
        })
        .catch(function (error) {
          console.warn("Could not load the info.txt baseline; using configured defaults.", error);
        });
    }
    return infoBaselinePromise.then(function () { return infoBaseline; });
  }

  function renderSocials() {
    const container = byId("social-grid");
    const fragment = document.createDocumentFragment();
    config.socials.forEach(function (social) {
      const card = document.createElement(social.url ? "a" : "div");
      card.className = "social-card " + social.style + (social.url ? "" : " disabled");
      if (social.url) {
        card.href = social.url;
        card.target = "_blank";
        card.rel = "noopener noreferrer";
      } else {
        card.setAttribute("aria-disabled", "true");
      }
      const artwork = document.createElement("img");
      artwork.className = "social-art";
      artwork.src = social.image;
      artwork.alt = social.imageAlt;
      artwork.loading = "lazy";
      artwork.decoding = "async";
      const name = document.createElement("span");
      name.className = "social-name";
      name.textContent = social.name;
      const label = document.createElement("span");
      label.className = "social-handle";
      label.textContent = social.label;
      const info = document.createElement("span");
      info.className = "social-info";
      const arrow = document.createElement("span");
      arrow.className = "social-arrow";
      arrow.setAttribute("aria-hidden", "true");
      arrow.textContent = "↗";
      const copy = document.createElement("span");
      copy.className = "social-copy";
      copy.append(name, label);
      info.append(copy, arrow);
      card.append(artwork, info);
      fragment.appendChild(card);
    });
    container.replaceChildren(fragment);
  }

  function renderDiscord(data) {
    const profile = data && (data.profile || data);
    const guild = data && data.guild;
    const fallback = config.fallbacks.discord;
    const name = firstDefined(profile && profile.name, guild && guild.name, fallback.name);
    const members = firstDefined(profile && profile.member_count, profile && profile.approximate_member_count, profile && profile.members, data && data.members, fallback.members);
    const online = firstDefined(profile && profile.online_count, profile && profile.approximate_presence_count, profile && profile.online, data && data.online, fallback.online);
    const profileGames = Array.isArray(profile && profile.games)
      ? profile.games.map(function (game) { return typeof game === "string" ? game : game && game.name; })
        .filter(function (game) { return typeof game === "string" && game; })
      : [];
    const games = profileGames.length ? profileGames : fallback.games;
    setText("discord-name", name);
    const meta = byId("discord-meta");
    const membersLabel = document.createElement("span");
    membersLabel.className = "discord-stat discord-members-stat";
    const membersValue = document.createElement("strong");
    membersValue.textContent = formatNumber(members);
    membersLabel.append(membersValue, document.createTextNode(" عضو"));
    const onlineLabel = document.createElement("span");
    onlineLabel.className = "discord-stat discord-online-stat";
    const onlineValue = document.createElement("strong");
    onlineValue.textContent = formatNumber(online);
    const onlineDot = document.createElement("span");
    onlineDot.className = "discord-live-dot";
    onlineDot.setAttribute("aria-hidden", "true");
    onlineLabel.append(onlineDot);
    onlineLabel.append(onlineValue, document.createTextNode(" متصل"));
    const gamesLabel = document.createElement("span");
    gamesLabel.className = "discord-games";
    games.slice(0, 3).forEach(function (game) {
      const gameLabel = document.createElement("span");
      gameLabel.className = "discord-game";
      gameLabel.textContent = game;
      gamesLabel.appendChild(gameLabel);
    });
    meta.replaceChildren(membersLabel, onlineLabel, gamesLabel);
  }

  function renderCommunityStats(data) {
    const discord = data.discord || data.discordStats || {};
    const games = Array.isArray(discord.games) ? discord.games : config.fallbacks.discord.games;
    renderDiscord({
      name: firstDefined(discord.name, data.discordName, config.fallbacks.discord.name),
      members: firstDefined(discord.members, discord.member_count, discord.approximate_member_count),
      online: firstDefined(discord.online, discord.online_count, discord.approximate_presence_count),
      profile: {
        games: games,
        members: firstDefined(discord.members, discord.member_count, discord.approximate_member_count),
        online: firstDefined(discord.online, discord.online_count, discord.approximate_presence_count)
      }
    });

    const channel = data.channel || data.kick || {};
    const followers = firstDefined(channel.followers, channel.followers_count, data.followers, data.followersCount);
    const viewers = firstDefined(channel.viewers, channel.viewer_count, data.viewers, data.viewerCount);
    if (followers !== null) setText("follower-count", formatNumber(followers) + "+");
    if (viewers !== null) setText("viewer-count", formatNumber(viewers));
  }

  function applyStats(data) {
    const base = infoBaseline.stats || {};
    const incoming = data || {};
    const merged = Object.assign({}, base, incoming);
    const incomingChannel = incoming.channel || incoming.kick || {};
    merged.discord = Object.assign({}, base.discord || {}, incoming.discord || incoming.discordStats || {});
    merged.channel = Object.assign({}, base.channel || {}, incomingChannel);
    const incomingFollowers = firstDefined(
      incomingChannel.followers_count,
      incomingChannel.followers,
      incoming.followers,
      incoming.followersCount
    );
    const incomingViewers = firstDefined(
      incomingChannel.viewer_count,
      incomingChannel.viewers,
      incomingChannel.livestream && incomingChannel.livestream.viewer_count,
      incoming.viewers,
      incoming.viewerCount
    );
    if (incomingFollowers !== null) merged.channel.followers_count = incomingFollowers;
    if (incomingViewers !== null) {
      merged.channel.viewer_count = incomingViewers;
      if (merged.channel.livestream && typeof merged.channel.livestream === "object") {
        merged.channel.livestream = Object.assign({}, merged.channel.livestream, { viewer_count: incomingViewers });
      }
    }
    renderCommunityStats(merged);
    renderChannel(merged.channel);
  }

  function subscribeCommunityStats() {
    if (!database) return;
    try {
      onValue(ref("stats"), function (snapshot) {
        const data = snapshot.val();
        if (data && typeof data === "object") {
          firebaseStatsLoaded = true;
          firebaseStatsData = data;
          applyStats(data);
        }
      }, function (error) {
        databaseError("stats", error);
      });
    } catch (error) {
      databaseError("stats", error);
    }
  }

  function subscribeChat() {
    if (!database) return;
    try {
      onValue(ref("chat"), function (snapshot) {
        const messages = normalizeChat(snapshot.val());
        if (!messages.length) return;
        firebaseChatLoaded = true;
        chatMessages = messages;
        renderChat();
        setText("chat-updated", "مباشر من Firebase");
      }, function (error) {
        databaseError("chat", error);
        setText("chat-updated", "تعذّر الاتصال بـ Firebase · إعادة المحاولة");
      });
    } catch (error) {
      databaseError("chat", error);
    }
  }

  function subscribeMembers() {
    if (!database) return;
    try {
      onValue(ref("members"), function (snapshot) {
        const members = snapshot.val();
        if (!members || typeof members !== "object") return;
        const entries = Object.keys(members).map(function (key) {
          const member = members[key];
          if (!member || member.identityVerified !== true || !member.botrix) return null;
          return Object.assign({ name: member.username || key }, member.botrix);
        }).filter(Boolean);
        if (!entries.length || firebaseLeaderboardLoaded || botrixLeaderboardLoaded) return;
        setLeaderboard(entries);
        setText("leaderboard-source", "أعضاء موثقون من Firebase");
        renderLeaderboard();
      }, function (error) {
        databaseError("members", error);
      });
    } catch (error) {
      databaseError("members", error);
    }
  }

  function setBannerImage(channel) {
    const candidates = [
      channel && channel.banner_image && channel.banner_image.src,
      channel && channel.offline_banner_image && channel.offline_banner_image.src,
      channel && channel.user && channel.user.banner_image && channel.user.banner_image.src,
      channel && channel.bannerImage,
      config.channel.bannerImage,
      "./officiel kick.png"
    ].filter(function (value) {
      return typeof value === "string" && (value.startsWith("https://") || value.startsWith("./"));
    });
    if (!candidates.length) return;
    const banner = byId("hero-banner");
    const image = new Image();
    let candidateIndex = 0;
    image.onload = function () {
      const source = image.src.replace(/['"\\]/g, "");
      banner.style.backgroundImage = "linear-gradient(90deg,rgba(13,9,15,.84),rgba(17,11,17,.64) 54%,rgba(16,12,16,.22)),linear-gradient(0deg,rgba(14,9,15,.8),transparent 40%),url('" + source + "')";
      banner.classList.add("has-image");
    };
    image.onerror = function () {
      candidateIndex += 1;
      if (candidateIndex < candidates.length) image.src = candidates[candidateIndex];
    };
    image.src = candidates[0];
  }

  function setPlayerStatus(state) {
    const labels = {
      checking: "Checking live status…",
      live: "Live now",
      offline: "Offline",
      unavailable: "Open Kick for live status"
    };
    const status = byId("player-live-status");
    if (!status) return;
    status.dataset.state = state;
    setText("player-live-text", labels[state] || labels.unavailable);
  }

  function renderChannel(data) {
    const channel = data && (data.data || data);
    if (!channel || typeof channel !== "object") return;
    setBannerImage(channel);
    const livestream = firstDefined(channel.livestream, channel.stream);
    const channelLiveState = typeof channel.is_live === "boolean" ? channel.is_live : null;
    const streamLiveState = livestream && typeof livestream.is_live === "boolean" ? livestream.is_live : null;
    const isLive = channelLiveState !== null ? channelLiveState : Boolean(livestream && streamLiveState !== false);
    const liveKnown = channelLiveState !== null || Boolean(livestream);
    setPlayerStatus(liveKnown ? (isLive ? "live" : "offline") : "unavailable");
    const status = byId("live-status");
    status.classList.toggle("is-live", isLive);
    status.classList.toggle("is-offline", liveKnown && !isLive);
    setText("live-status-text", liveKnown
      ? (isLive ? "القناة مباشرة الآن" : "القناة غير مباشرة حالياً")
      : "تعذّر التحقق من البث — افتح قناة Kick");
    const followers = firstDefined(channel.followers_count, channel.followers, channel.followersCount, config.channel.followersFallback);
    const viewers = firstDefined(livestream && livestream.viewer_count, livestream && livestream.viewers, channel.viewer_count, config.channel.viewersFallback);
    setText("follower-count", followers === null ? "غير متاح" : formatNumber(followers) + "+");
    setText("viewer-count", viewers === null ? "غير متاح" : formatNumber(viewers));
    const description = firstDefined(channel.user && channel.user.bio, channel.user && channel.user.description, channel.description, config.channel.description);
    if (description) setText("channel-description", description);
  }

  function renderLeaderboard() {
    const query = byId("leaderboard-search").value.trim().toLowerCase();
    const sortKey = byId("leaderboard-sort").value;
    const ranked = sortedLeaderboard(leaderboard, sortKey);
    const sorted = ranked.filter(function (entry) {
      return String(entry.name || "").toLowerCase().includes(query);
    });
    setText("leaderboard-count", formatNumber(sorted.length) + " عضو");
    const body = byId("leaderboard-body");
    if (!sorted.length) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = 6;
      cell.className = "empty-state";
      cell.textContent = "لا توجد نتائج مطابقة.";
      row.appendChild(cell);
      body.replaceChildren(row);
      return;
    }
    const fragment = document.createDocumentFragment();
    sorted.forEach(function (entry) {
      const nameKey = String(entry.name || "").trim().toLowerCase();
      const currentRank = ranked.indexOf(entry) + 1;
      const movement = rankMovements[sortKey] && rankMovements[sortKey][nameKey];
      const row = document.createElement("tr");
      row.style.animationDelay = Math.min(currentRank - 1, 12) * 30 + "ms";
      if (movement) row.classList.add("rank-moved-" + movement.direction);
      const values = [
        { className: "rank-cell", value: String(currentRank), rank: true },
        { className: "user-cell", value: entry.name || "مشاهد" },
        { className: "", value: formatNumber(entry.level) },
        { className: "", value: formatNumber(entry.points) },
        { className: "", value: formatNumber(entry.xp) },
        { className: "", value: formatNumber(entry.watchtime) + " د" }
      ];
      values.forEach(function (item, cellIndex) {
        const cell = document.createElement("td");
        cell.className = item.className;
        if (item.rank) {
          const rankContent = document.createElement("span");
          rankContent.className = "rank-cell-content";
          const rank = document.createElement("span");
          rank.className = "rank" + (currentRank <= 3 ? " top-" + ["one", "two", "three"][currentRank - 1] : "");
          rank.textContent = item.value;
          rankContent.appendChild(rank);
          if (movement) {
            const indicator = document.createElement("span");
            indicator.className = "rank-change rank-change-" + movement.direction;
            indicator.textContent = String(movement.distance) + (movement.direction === "up" ? "↑" : "↓");
            indicator.setAttribute("aria-label", (movement.direction === "up" ? "صعود" : "تراجع") + " من المركز " + movement.previousRank + " إلى " + movement.currentRank);
            indicator.title = "المركز السابق: " + movement.previousRank + " — الحالي: " + movement.currentRank;
            rankContent.appendChild(indicator);
          }
          cell.appendChild(rankContent);
        } else if (cellIndex === 1) {
          const userContent = document.createElement("span");
          userContent.className = "user-cell-content";
          const avatar = document.createElement("span");
          avatar.className = "user-avatar";
          avatar.textContent = String(item.value).slice(0, 1).toUpperCase();
          const name = document.createElement("span");
          name.className = "leaderboard-username";
          name.textContent = item.value;
          userContent.append(avatar, name);
          cell.appendChild(userContent);
        } else if (cellIndex === 2) {
          const level = document.createElement("span");
          level.className = "level-chip";
          level.textContent = item.value;
          cell.appendChild(level);
        } else {
          cell.textContent = item.value;
        }
        row.appendChild(cell);
      });
      fragment.appendChild(row);
    });
    body.replaceChildren(fragment);
  }

  function normalizeChat(data) {
    let messages = asList(data);
    if (!messages.length && data && typeof data === "object" && !Array.isArray(data)) {
      messages = Object.keys(data).map(function (key) { return data[key]; });
    }
    return messages.filter(function (message) {
      return message && typeof message === "object";
    }).map(function (message) {
      const user = message.sender || message.user || message.user_info || {};
      const identity = user.identity || {};
      const content = firstDefined(message.content, message.message, message.text, "");
      return {
        id: firstDefined(message.id, message.message_id, ""),
        name: String(firstDefined(user.username, user.slug, user.name, message.username, message.sender_username, "مشاهد")),
        color: safeChatColor(identity.color),
        content: typeof content === "string" ? content : String(content),
        time: firstDefined(message.created_at, message.timestamp, message.time, "")
      };
    }).filter(function (message) { return message.content.trim(); });
  }

  function safeChatColor(value) {
    if (typeof value !== "string") return "";
    const color = value.trim();
    return /^#[\da-f]{3,8}$/i.test(color) ||
      /^rgba?\(\s*[\d.%\s,]+\)$/i.test(color) ||
      /^hsla?\(\s*[\d.%\s,deg]+\)$/i.test(color) ? color : "";
  }

  function appendChatContent(container, content) {
    const pattern = /\[emote:(\d+):([^\]]+)\]/g;
    let lastIndex = 0;
    let match;
    while ((match = pattern.exec(content))) {
      if (match.index > lastIndex) {
        container.appendChild(document.createTextNode(content.slice(lastIndex, match.index)));
      }
      const wrapper = document.createElement("span");
      wrapper.className = "chat-emote";
      const image = document.createElement("img");
      image.src = "https://files.kick.com/emotes/" + match[1] + "/fullsize";
      image.alt = match[2];
      image.loading = "lazy";
      const fallback = document.createElement("span");
      fallback.className = "chat-emote-fallback";
      fallback.textContent = match[2];
      fallback.hidden = true;
      image.onerror = function () {
        image.hidden = true;
        fallback.hidden = false;
      };
      wrapper.append(image, fallback);
      container.appendChild(wrapper);
      lastIndex = pattern.lastIndex;
    }
    if (lastIndex < content.length) {
      container.appendChild(document.createTextNode(content.slice(lastIndex)));
    }
  }

  function renderChat() {
    const query = byId("chat-search").value.trim().toLowerCase();
    const messages = chatMessages.filter(function (message) {
      return message.name.toLowerCase().includes(query) || message.content.toLowerCase().includes(query);
    });
    const feed = byId("chat-feed");
    if (!messages.length) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = chatMessages.length
        ? "لا توجد رسائل مطابقة."
        : "لا توجد رسائل حديثة للعرض حالياً — يتم تحديث الشات تلقائياً.";
      feed.replaceChildren(empty);
      return;
    }
    const fragment = document.createDocumentFragment();
    messages.slice(-60).forEach(function (message) {
      const item = document.createElement("div");
      item.className = "chat-message";
      if (message.id !== "") item.dataset.messageId = String(message.id);
      const avatar = document.createElement("span");
      avatar.className = "chat-avatar";
      avatar.textContent = message.name.slice(0, 1).toUpperCase();
      const body = document.createElement("div");
      body.className = "chat-message-body";
      const head = document.createElement("div");
      head.className = "chat-message-head";
      const name = document.createElement("span");
      name.className = "chat-username";
      name.textContent = message.name;
      if (message.color) name.style.color = message.color;
      const time = document.createElement("span");
      time.className = "chat-time";
      const parsed = new Date(message.time);
      time.textContent = message.time && !Number.isNaN(parsed.getTime()) ? parsed.toLocaleTimeString("ar", { hour: "2-digit", minute: "2-digit" }) : "";
      head.append(name, time);
      const text = document.createElement("p");
      text.className = "chat-text";
      appendChatContent(text, message.content);
      body.append(head, text);
      item.append(avatar, body);
      fragment.appendChild(item);
    });
    feed.replaceChildren(fragment);
  }

  function itemTitle(item) {
    if (typeof item === "string") return item;
    return firstDefined(item.title, item.name, item.category_name, item.game_name, item.slug, "محتوى من القناة");
  }

  function renderMedia(data, containerId, emptyMessage, kind) {
    const list = asList(data).slice(0, 4);
    const container = byId(containerId);
    if (!list.length) {
      container.replaceChildren();
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = emptyMessage;
      container.appendChild(empty);
      container.closest(".content-panel").hidden = false;
      updateContentGrid();
      return;
    }
    const fragment = document.createDocumentFragment();
    list.forEach(function (item) {
        const id = firstDefined(item.id, item.video_id, item.slug);
        const url = firstDefined(
          item.url,
          item.video_url,
          item.clip_url,
          kind === "clips" && id ? "https://kick.com/lilith_2ya?clip=" + encodeURIComponent(id) : null,
          kind === "videos" && id ? "https://kick.com/video/" + encodeURIComponent(id) : null,
          item.playback_url
        );
        const title = itemTitle(item);
        const card = document.createElement("div");
        card.className = "media-item";
        const thumb = document.createElement("span");
        thumb.className = "media-thumb";
        const imageUrl = firstDefined(
          item.thumbnail_url,
          item.thumbnail && item.thumbnail.src,
          item.thumbnail && item.thumbnail.url,
          item.thumbnail,
          item.preview,
          item.cover
        );
        if (typeof imageUrl === "string" && imageUrl.startsWith("https://")) {
          const image = document.createElement("img");
          image.src = imageUrl;
          image.alt = "";
          image.loading = "lazy";
          image.onerror = function () {
            if (image.dataset.fallback) image.remove();
            else {
              image.dataset.fallback = "true";
              image.src = "./logo.jpg";
            }
          };
          thumb.appendChild(image);
        } else thumb.textContent = "▶";
        const info = document.createElement("div");
        info.className = "media-info";
        if (typeof url === "string" && url.startsWith("https://")) {
          const link = document.createElement("a");
          link.href = url;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.textContent = title;
          info.appendChild(link);
        } else {
          const titleNode = document.createElement("span");
          titleNode.textContent = title;
          info.appendChild(titleNode);
        }
        const meta = document.createElement("span");
        const views = firstDefined(item.views, item.views_count, item.view_count, item.viewer_count);
        meta.textContent = views === null ? "من قناة Lilith_2ya" : formatNumber(views) + " مشاهدة";
        info.appendChild(meta);
        card.append(thumb, info);
        fragment.appendChild(card);
    });
    container.closest(".content-panel").hidden = false;
    container.replaceChildren(fragment);
    updateContentGrid();
  }

  function updateContentGrid() {
    const grid = document.querySelector(".content-grid");
    if (grid) grid.hidden = !Array.from(grid.children).some(function (child) { return !child.hidden; });
  }

  function renderLeaderboardList(data, id) {
    const list = asList(data).slice(0, 5);
    const container = byId(id);
    const board = container.closest(".mini-board");
    if (!list.length) {
      container.replaceChildren();
      const empty = document.createElement("span");
      empty.className = "muted";
      empty.textContent = "لا توجد بيانات متاحة حالياً.";
      container.appendChild(empty);
      board.hidden = false;
      updateCommunityLeaderboards();
      return;
    }
    const fragment = document.createDocumentFragment();
    list.forEach(function (item, index) {
      const row = document.createElement("div");
      row.className = "mini-row";
      const person = document.createElement("div");
      person.className = "mini-row-person";
      const username = String(firstDefined(item.username, item.name, item.user && item.user.username, "مشاهد"));
      const rank = document.createElement("span");
      rank.className = "mini-row-rank";
      rank.textContent = String(index + 1);
      const avatar = document.createElement("span");
      avatar.className = "mini-avatar";
      const initials = document.createElement("span");
      initials.textContent = username.slice(0, 1).toUpperCase();
      avatar.appendChild(initials);
      const imageValue = firstDefined(
        item.profile_picture,
        item.profile_pic,
        item.avatar_url,
        item.avatar,
        item.user && item.user.profile_picture,
        item.user && item.user.profile_pic,
        item.user && item.user.avatar
      );
      const imageUrl = typeof imageValue === "string"
        ? imageValue
        : firstDefined(imageValue && imageValue.src, imageValue && imageValue.url);
      if (typeof imageUrl === "string" && imageUrl.startsWith("https://")) {
        const image = document.createElement("img");
        image.src = imageUrl;
        image.alt = "";
        image.loading = "lazy";
        image.decoding = "async";
        image.onload = function () { initials.hidden = true; };
        image.onerror = function () { image.remove(); };
        avatar.appendChild(image);
      }
      const name = document.createElement("span");
      name.className = "mini-row-name";
      name.textContent = username;
      person.append(rank, avatar, name);
      const value = document.createElement("span");
      value.className = "mini-row-value";
      value.textContent = formatNumber(firstDefined(item.amount, item.quantity, item.total, item.count, item.kicks, item.value));
      row.append(person, value);
      fragment.appendChild(row);
    });
    board.hidden = false;
    updateCommunityLeaderboards();
    container.replaceChildren(fragment);
  }

  function updateCommunityLeaderboards() {
    const section = document.querySelector(".community-leaderboards");
    if (section) section.hidden = !Array.from(section.children).some(function (child) { return !child.hidden; });
  }

  function updateCompactPanel() {
    const panel = byId("prediction-block").closest(".compact-panel");
    const categories = byId("category-list").closest(".category-block");
    panel.hidden = byId("prediction-block").hidden && categories.hidden;
  }

  function renderPrediction(data) {
    let prediction = data;
    for (let depth = 0; depth < 4 && prediction && typeof prediction === "object" && !prediction.title; depth += 1) {
      prediction = firstDefined(prediction.prediction, prediction.data, prediction.result);
    }
    const container = byId("prediction-content");
    if (!prediction || typeof prediction !== "object" || !prediction.title) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "لا توجد تحديات متاحة حالياً.";
      container.replaceChildren(empty);
      byId("prediction-block").hidden = false;
      updateCompactPanel();
      return;
    }
      const title = document.createElement("p");
      title.className = "prediction-title";
      title.textContent = prediction.title;
      const options = asList(prediction.options || prediction.answers || prediction.outcomes);
      const fragment = document.createDocumentFragment();
      fragment.appendChild(title);
      options.forEach(function (option) {
        const votes = Number(firstDefined(option.votes, option.vote_count, option.amount, option.total_vote_amount, 0)) || 0;
        const total = options.reduce(function (sum, current) {
          return sum + (Number(firstDefined(current.votes, current.vote_count, current.amount, current.total_vote_amount, 0)) || 0);
        }, 0);
        const row = document.createElement("div");
        row.className = "prediction-option";
        const label = document.createElement("span");
        label.textContent = firstDefined(option.label, option.title, option.name, "خيار");
        const count = document.createElement("span");
        count.textContent = formatNumber(votes);
        const wrap = document.createElement("div");
        const bar = document.createElement("div");
        bar.className = "prediction-bar";
        const fill = document.createElement("span");
        fill.style.width = (total ? Math.min(100, votes / total * 100) : 0) + "%";
        bar.appendChild(fill);
        wrap.append(row, bar);
        row.append(label, count);
        fragment.appendChild(wrap);
      });
      const state = document.createElement("span");
      state.className = "prediction-state";
      state.textContent = firstDefined(prediction.status, prediction.state, "آخر توقع");
      fragment.appendChild(state);
    byId("prediction-block").hidden = false;
    updateCompactPanel();
    container.replaceChildren(fragment);
  }

  function renderCategories(data) {
    const categories = asList(data).slice(0, 6);
    const container = byId("category-list");
    if (!categories.length) {
      container.textContent = "لا توجد تصنيفات متاحة حالياً.";
      container.classList.add("muted");
      container.closest(".category-block").hidden = false;
      updateCompactPanel();
      return;
    }
      const fragment = document.createDocumentFragment();
      categories.forEach(function (category) {
        const chip = document.createElement("span");
        chip.className = "category-chip";
        chip.textContent = itemTitle(category);
        fragment.appendChild(chip);
      });
    container.classList.remove("muted");
    container.closest(".category-block").hidden = false;
    updateCompactPanel();
    container.replaceChildren(fragment);
  }

  async function loadLeaderboard() {
    await loadInfoBaseline();
    const savedEntries = leaderboardEntries(infoBaseline.leaderboard);
    if (savedEntries.length) {
      setLeaderboard(savedEntries);
      setText("leaderboard-source", "بيانات المجتمع");
      renderLeaderboard();
    } else {
      setText("leaderboard-source", "بيانات المجتمع");
    }
    if (database) {
      try {
        onValue(ref("leaderboard"), function (snapshot) {
          const entries = leaderboardEntries(snapshot.val());
          if (!entries.length) return;
          firebaseLeaderboardLoaded = true;
          setLeaderboard(entries);
          setText("leaderboard-source", "مباشر من Firebase");
          renderLeaderboard();
        }, function (error) {
          databaseError("leaderboard", error);
        });
      } catch (error) {
        databaseError("leaderboard", error);
      }
      subscribeMembers();
    }

    try {
      const payload = await fetchResource("botrix");
      const entries = leaderboardEntries(payload.data);
      if (entries.length && !firebaseLeaderboardLoaded) {
        botrixLeaderboardLoaded = true;
        setLeaderboard(entries);
        setText("leaderboard-source", "مباشر من BotRix");
        renderLeaderboard();
      }
    } catch (error) {
      console.warn("Live leaderboard is unavailable; keeping Firebase or info.txt data.", error);
    }
  }

  function renderResolvedContent() {
    contentData = Object.assign({}, infoBaseline.content || {}, publicContentData, firebaseContentData);
    renderMedia(contentData.videos, "videos-list", "لا توجد فيديوهات متاحة حالياً.", "videos");
    renderMedia(contentData.clips, "clips-list", "لا توجد لقطات متاحة حالياً.", "clips");
    renderPrediction(contentData.prediction);
    renderCategories(contentData.categories);
    renderLeaderboardList(contentData.subscriptions, "subs-list");
    renderLeaderboardList(contentData.kicks, "kicks-list");
    if (!firebaseChatLoaded) {
      chatMessages = normalizeChat(contentData.chat);
      renderChat();
    }
  }

  function applyContent(data, source) {
    if (!data || typeof data !== "object") return;
    const target = source === "firebase" ? firebaseContentData : publicContentData;
    Object.keys(data).forEach(function (key) {
      const value = data[key];
      if (value === null || value === undefined) return;
      if (Array.isArray(value) && !value.length) return;
      if (typeof value === "object" && !Array.isArray(value) && !Object.keys(value).length) return;
      target[key] = value;
    });
    renderResolvedContent();
  }

  async function loadPublicContent() {
    const resources = [
      ["videos", "videos"],
      ["clips", "clips"],
      ["prediction", "prediction"],
      ["categories", "categories"],
      ["subscriptions", "subscriptions"],
      ["kicks", "kicks"]
    ];
    await Promise.all(resources.map(async function (resource) {
      try {
        const payload = await fetchResource(resource[0]);
        applyContent({ [resource[1]]: payload.data }, "public");
      } catch (error) {
        console.warn("Public " + resource[0] + " data is unavailable; keeping saved data.", error);
      }
    }));
  }

  async function loadContent() {
    await loadInfoBaseline();
    renderResolvedContent();
    if (database) {
      try {
        onValue(ref("content"), function (snapshot) {
          applyContent(snapshot.val(), "firebase");
        }, function (error) {
          databaseError("content", error);
        });
      } catch (error) {
        databaseError("content", error);
      }
    }
    loadPublicContent();
  }

  async function loadChannel() {
    try {
      const payload = await fetchResource("channel");
      renderChannel(payload.data);
    } catch (error) {
      console.warn("Live channel data is unavailable; keeping the saved status and artwork.", error);
    }
  }

  async function loadDiscord() {
    try {
      const payload = await fetchResource("discord");
      renderDiscord(payload.data);
    } catch (error) {
      console.warn("Live Discord data is unavailable; keeping configured community details.", error);
    }
  }

  async function loadChat() {
    if (firebaseChatLoaded) return;
    try {
      const payload = await fetchResource("chat");
      const messages = normalizeChat(payload.data);
      const now = new Date();
      setText("chat-updated", "آخر تحديث " + now.toLocaleTimeString("ar", { hour: "2-digit", minute: "2-digit" }) + " · كل 30 ثانية");
      if (!messages.length) return;
      applyContent({ chat: payload.data }, "public");
    } catch (error) {
      console.warn("Live chat history is unavailable; keeping saved messages.", error);
      setText("chat-updated", "تعذّر تحديث الرسائل · إعادة المحاولة بعد 30 ثانية");
    }
  }

  async function applyInfoStats() {
    await loadInfoBaseline();
    if (firebaseStatsLoaded) applyStats(firebaseStatsData);
    else if (infoBaseline.stats && typeof infoBaseline.stats === "object") applyStats(infoBaseline.stats);
    else renderChannel({});
  }

  renderSocials();
  initSakuraCanvas();
  updateMoroccoSchedule();
  window.setInterval(updateMoroccoSchedule, 1000);
  renderDiscord(config.fallbacks.discord);
  renderLeaderboard();
  renderMedia([], "videos-list", "لا توجد فيديوهات متاحة حالياً.");
  renderMedia([], "clips-list", "لا توجد لقطات متاحة حالياً.");
  renderPrediction(null);
  renderCategories([]);
  renderLeaderboardList([], "subs-list");
  renderLeaderboardList([], "kicks-list");
  setText("follower-count", formatNumber(config.channel.followersFallback));
  setText("viewer-count", formatNumber(config.channel.viewersFallback));
  setText("live-status-text", "جارٍ التحقق من حالة القناة");
  setPlayerStatus("checking");
  renderChat();
  byId("leaderboard-search").addEventListener("input", renderLeaderboard);
  byId("leaderboard-sort").addEventListener("change", renderLeaderboard);
  byId("chat-search").addEventListener("input", renderChat);
  subscribeCommunityStats();
  subscribeChat();
  loadLeaderboard();
  loadContent();
  applyInfoStats();
  loadChannel();
  loadDiscord();
  loadChat();
  window.setInterval(loadChannel, 120000);
  window.setInterval(loadChat, 30000);
  window.setInterval(loadDiscord, 300000);
  window.setInterval(loadPublicContent, 300000);
}());
