(function () {
  "use strict";

  const config = window.LILITH_CONFIG;
  const firebaseConfig = window.LILITH_FIREBASE_CONFIG;
  const numberFormat = new Intl.NumberFormat("ar");
  let leaderboard = config.fallbacks.botrix.slice();
  let chatMessages = [];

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
  let activeMemberReference = null;
  let activeMemberListener = null;

  function ref(path) {
    if (!database) throw new Error("Realtime Database is not initialized.");
    return database.ref(DATABASE_ROOT + path);
  }

  function get(reference) {
    return reference.get();
  }

  function onValue(reference, callback, onError) {
    return reference.on("value", callback, onError);
  }

  function byId(id) {
    return document.getElementById(id);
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

  function asList(data, depth) {
    const level = depth || 0;
    if (level > 4) return [];
    if (Array.isArray(data)) return data;
    if (!data || typeof data !== "object") return [];
    if (typeof data.content === "string" && data.sender && typeof data.sender === "object") return [data];
    for (const key of ["data", "items", "results", "videos", "clips", "categories", "messages", "leaderboard"]) {
      if (Array.isArray(data[key])) return data[key];
      if (data[key] && typeof data[key] === "object") {
        const nested = asList(data[key], level + 1);
        if (nested.length) return nested;
      }
    }
    return [];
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

  function unavailableResource(resource) {
    return Promise.reject(new Error("Dynamic " + resource + " data is unavailable on static hosting."));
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
    const members = firstDefined(data && data.approximate_member_count, profile && profile.member_count, fallback.members);
    const online = firstDefined(data && data.approximate_presence_count, profile && profile.online_count, fallback.online);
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
    const memberCount = firstDefined(
      discord.members,
      discord.memberCount,
      discord.member_count,
      discord.approximate_member_count,
      data.discordMembers,
      data.memberCount,
      data.members
    );
    const onlineCount = firstDefined(
      discord.online,
      discord.onlineCount,
      discord.online_count,
      discord.approximate_presence_count,
      data.discordOnline,
      data.onlineCount,
      data.online
    );
    const games = Array.isArray(discord.games) ? discord.games : config.fallbacks.discord.games;
    renderDiscord({
      name: firstDefined(discord.name, data.discordName, config.fallbacks.discord.name),
      approximate_member_count: memberCount,
      approximate_presence_count: onlineCount,
      profile: { member_count: memberCount, online_count: onlineCount, games: games }
    });

    const channel = data.kick || data.channel || {};
    const followers = firstDefined(channel.followers, channel.followers_count, data.followers, data.followersCount);
    const viewers = firstDefined(channel.viewers, channel.viewer_count, data.viewers, data.viewerCount);
    if (followers !== null) setText("follower-count", formatNumber(followers));
    if (viewers !== null) setText("viewer-count", formatNumber(viewers));
  }

  function subscribeCommunityStats() {
    if (!database) return;
    try {
      onValue(ref("stats"), function (snapshot) {
        const data = snapshot.val();
        if (data && typeof data === "object") renderCommunityStats(data);
      }, function (error) {
        databaseError("stats", error);
      });
    } catch (error) {
      databaseError("stats", error);
    }
  }

  function subscribeMemberProfile(reference, username) {
    if (activeMemberReference && activeMemberListener) {
      activeMemberReference.off("value", activeMemberListener);
    }
    activeMemberReference = reference;
    activeMemberListener = function (snapshot) {
      const saved = snapshot.val();
      const entry = savedMemberEntry(saved);
      if (entry) renderMemberProfile(saved.username || username, entry);
    };
    try {
      onValue(reference, activeMemberListener, function (error) {
        databaseError("members/" + username.toLowerCase(), error);
      });
    } catch (error) {
      databaseError("members/" + username.toLowerCase(), error);
    }
  }

  function setBannerImage(channel) {
    const candidates = [
      channel && channel.banner_image && channel.banner_image.src,
      channel && channel.offline_banner_image && channel.offline_banner_image.src,
      channel && channel.user && channel.user.banner_image && channel.user.banner_image.src
    ].filter(function (value) { return typeof value === "string" && value.startsWith("https://"); });
    if (!candidates.length) return;
    const banner = byId("hero-banner");
    const image = new Image();
    let candidateIndex = 0;
    image.onload = function () {
      banner.style.backgroundImage = "url('" + image.src.replace(/['"\\]/g, "") + "')";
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
      live: "Live now",
      offline: "Offline",
      unavailable: "Status unavailable"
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
    const isLive = Boolean(livestream && (livestream.is_live !== false));
    setPlayerStatus(isLive ? "live" : "offline");
    const status = byId("live-status");
    status.classList.toggle("is-live", isLive);
    status.classList.toggle("is-offline", !isLive);
    setText("live-status-text", isLive ? "القناة مباشرة الآن" : "القناة غير مباشرة حالياً");
    const followers = firstDefined(channel.followers_count, channel.followers, channel.followersCount);
    const viewers = firstDefined(livestream && livestream.viewer_count, livestream && livestream.viewers, channel.viewer_count);
    setText("follower-count", followers === null ? "—" : formatNumber(followers));
    setText("viewer-count", viewers === null ? "—" : formatNumber(viewers));
    const description = firstDefined(channel.user && channel.user.bio, channel.user && channel.user.description, channel.description);
    if (description) setText("channel-description", description);
  }

  function renderLeaderboard() {
    const query = byId("leaderboard-search").value.trim().toLowerCase();
    const sortKey = byId("leaderboard-sort").value;
    const sorted = leaderboard.filter(function (entry) {
      return String(entry.name || "").toLowerCase().includes(query);
    }).sort(function (left, right) { return (Number(right[sortKey]) || 0) - (Number(left[sortKey]) || 0); });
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
    sorted.forEach(function (entry, index) {
      const row = document.createElement("tr");
      row.style.animationDelay = Math.min(index, 12) * 30 + "ms";
      const values = [
        { className: "", value: String(index + 1), rank: true },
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
          const rank = document.createElement("span");
          rank.className = "rank" + (index < 3 ? " top-" + ["one", "two", "three"][index] : "");
          rank.textContent = item.value;
          cell.appendChild(rank);
        } else if (cellIndex === 1) {
          const avatar = document.createElement("span");
          avatar.className = "user-avatar";
          avatar.textContent = String(item.value).slice(0, 1).toUpperCase();
          const name = document.createElement("span");
          name.textContent = item.value;
          cell.append(avatar, name);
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
    return asList(data).filter(function (message) {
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
      empty.textContent = chatMessages.length ? "لا توجد رسائل مطابقة." : "سجل الشات غير متاح حالياً. يمكنك فتح الشات المباشر على Kick.";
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
    return firstDefined(item.title, item.name, item.category_name, item.game_name, item.slug, "محتوى من القناة");
  }

  function renderMedia(resource, containerId, emptyMessage) {
    unavailableResource(resource).then(function (payload) {
      const list = asList(payload.data).slice(0, 4);
      const container = byId(containerId);
      if (!list.length) {
        if (resource === "clips") {
          container.closest(".content-panel").hidden = true;
          updateContentGrid();
          return;
        }
        const empty = document.createElement("div");
        empty.className = "empty-state";
        empty.textContent = emptyMessage;
        container.appendChild(empty);
        return;
      }
      const fragment = document.createDocumentFragment();
      list.forEach(function (item) {
        const url = firstDefined(item.url, item.video_url, item.clip_url, item.playback_url);
        const title = itemTitle(item);
        const card = document.createElement("div");
        card.className = "media-item";
        const thumb = document.createElement("span");
        thumb.className = "media-thumb";
        const imageUrl = firstDefined(item.thumbnail, item.thumbnail_url, item.preview, item.cover);
        if (typeof imageUrl === "string" && imageUrl.startsWith("https://")) {
          const image = document.createElement("img");
          image.src = imageUrl;
          image.alt = "";
          image.loading = "lazy";
          image.onerror = function () { image.remove(); };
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
        const views = firstDefined(item.views, item.view_count);
        meta.textContent = views === null ? "من قناة Lilith_2ya" : formatNumber(views) + " مشاهدة";
        info.appendChild(meta);
        card.append(thumb, info);
        fragment.appendChild(card);
      });
      container.closest(".content-panel").hidden = false;
      updateContentGrid();
      container.replaceChildren(fragment);
    }).catch(function () {
      const container = byId(containerId);
      if (resource === "clips") {
        container.closest(".content-panel").hidden = true;
        updateContentGrid();
        return;
      }
      container.textContent = emptyMessage;
      container.classList.add("empty-state");
    });
  }

  function updateContentGrid() {
    const grid = document.querySelector(".content-grid");
    if (grid) grid.hidden = !Array.from(grid.children).some(function (child) { return !child.hidden; });
  }

  function renderLeaderboardList(resource, id) {
    unavailableResource(resource).then(function (payload) {
      const list = asList(payload.data).slice(0, 5);
      const container = byId(id);
      const board = container.closest(".mini-board");
      if (!list.length) {
        board.hidden = true;
        updateCommunityLeaderboards();
        return;
      }
      const fragment = document.createDocumentFragment();
      list.forEach(function (item, index) {
        const row = document.createElement("div");
        row.className = "mini-row";
        const name = document.createElement("span");
        name.className = "mini-row-name";
        name.textContent = (index + 1) + ". " + firstDefined(item.username, item.name, item.user && item.user.username, "مشاهد");
        const value = document.createElement("span");
        value.className = "mini-row-value";
        value.textContent = formatNumber(firstDefined(item.amount, item.total, item.count, item.kicks, item.value));
        row.append(name, value);
        fragment.appendChild(row);
      });
      board.hidden = false;
      updateCommunityLeaderboards();
      container.replaceChildren(fragment);
    }).catch(function () {
      byId(id).closest(".mini-board").hidden = true;
      updateCommunityLeaderboards();
    });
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

  function renderPrediction() {
    unavailableResource("prediction").then(function (payload) {
      const prediction = payload.data && (payload.data.data || payload.data);
      const container = byId("prediction-content");
      if (!prediction || typeof prediction !== "object" || !prediction.title) {
        byId("prediction-block").hidden = true;
        updateCompactPanel();
        return;
      }
      const title = document.createElement("p");
      title.className = "prediction-title";
      title.textContent = prediction.title;
      const options = asList(prediction.options || prediction.answers);
      const fragment = document.createDocumentFragment();
      fragment.appendChild(title);
      options.forEach(function (option) {
        const votes = Number(firstDefined(option.votes, option.vote_count, option.amount, 0)) || 0;
        const total = options.reduce(function (sum, current) { return sum + (Number(firstDefined(current.votes, current.vote_count, current.amount, 0)) || 0); }, 0);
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
    }).catch(function () {
      byId("prediction-block").hidden = true;
      updateCompactPanel();
    });
  }

  function renderCategories() {
    unavailableResource("categories").then(function (payload) {
      const categories = asList(payload.data).slice(0, 6);
      const container = byId("category-list");
      if (!categories.length) {
        container.closest(".category-block").hidden = true;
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
      container.closest(".category-block").hidden = false;
      updateCompactPanel();
      container.replaceChildren(fragment);
    }).catch(function () {
      byId("category-list").closest(".category-block").hidden = true;
      updateCompactPanel();
    });
  }

  function findLeaderboardMember(entries, username) {
    const target = username.toLowerCase();
    return entries.find(function (entry) {
      const name = entry && (entry.name || entry.username);
      return typeof name === "string" && name.toLowerCase() === target;
    }) || null;
  }

  function metricValue(value) {
    const numeric = Number(value);
    return value !== null && value !== undefined && value !== "" && Number.isFinite(numeric)
      ? numeric
      : null;
  }

  function memberMetric(value) {
    return value === null || value === undefined ? "—" : formatNumber(value);
  }

  function renderMemberProfile(username, entry) {
    const result = byId("member-profile-result");
    const metrics = [
      ["اسم المستخدم", username],
      ["النقاط", memberMetric(metricValue(entry.points))],
      ["المستوى", memberMetric(metricValue(entry.level))],
      ["الخبرة XP", memberMetric(metricValue(entry.xp))],
      ["الترتيب", memberMetric(metricValue(entry.rank))]
    ];
    const fragment = document.createDocumentFragment();
    metrics.forEach(function (metric) {
      const item = document.createElement("div");
      item.className = "member-result-value";
      const label = document.createElement("span");
      label.textContent = metric[0];
      const value = document.createElement("strong");
      value.textContent = String(metric[1]);
      item.append(label, value);
      fragment.appendChild(item);
    });
    result.replaceChildren(fragment);
    result.hidden = false;
  }

  function setMemberStatus(message, state) {
    const status = byId("member-lookup-status");
    status.textContent = message;
    status.dataset.state = state || "info";
  }

  async function fetchBotrixLeaderboard() {
    if (!config.botrixEndpoint) throw new Error("BotRix lookup endpoint is disabled.");
    const response = await fetch(config.botrixEndpoint, {
      headers: { Accept: "application/json" },
      cache: "no-store"
    });
    if (!response.ok) throw new Error("BotRix lookup failed (" + response.status + ").");
    const payload = await response.json();
    if (payload && payload.ok === false) throw new Error(payload.error || "BotRix lookup failed.");
    return leaderboardEntries(payload && payload.data !== undefined ? payload.data : payload);
  }

  function savedMemberEntry(saved) {
    if (!saved || typeof saved !== "object" || !saved.botrix || typeof saved.botrix !== "object") return null;
    return Object.assign({ name: saved.username }, saved.botrix);
  }

  async function lookupMember(event) {
    event.preventDefault();
    const input = byId("member-username");
    const button = byId("member-lookup-button");
    const username = input.value.trim();
    const key = username.toLowerCase();
    const result = byId("member-profile-result");
    if (!/^[a-zA-Z0-9_]{1,25}$/.test(username)) {
      result.hidden = true;
      setMemberStatus("أدخل اسم Kick صالحاً باستخدام الحروف والأرقام والشرطة السفلية فقط.", "error");
      return;
    }

    button.disabled = true;
    result.hidden = true;
    setMemberStatus("جارٍ البحث في قائمة BotRix العامة…");
    let memberReference = null;
    let savedSnapshot = null;
    let saved = null;
    if (database) {
      try {
        memberReference = ref("members/" + key);
        savedSnapshot = await get(memberReference);
        saved = savedSnapshot.val();
      } catch (error) {
        databaseError("members/" + key, error);
      }
      if (memberReference) subscribeMemberProfile(memberReference, key);
    }

    let entry = null;
    let source = "BotRix";
    try {
      entry = findLeaderboardMember(await fetchBotrixLeaderboard(), username);
      if (!entry) {
        setMemberStatus("لم يظهر هذا الاسم في قائمة BotRix العامة.", "error");
        button.disabled = false;
        return;
      }
    } catch (error) {
      console.warn("Live BotRix lookup failed; trying saved fallback data.", error);
      source = "fallback";
      entry = findLeaderboardMember(leaderboard, username) ||
        findLeaderboardMember(config.fallbacks.botrix, username) ||
        findLeaderboardMember(saved ? [savedMemberEntry(saved)] : [], username);
      if (!entry) {
        setMemberStatus("تعذر الاتصال بـ BotRix ولم تتوفر بيانات محفوظة لهذا الاسم.", "error");
        button.disabled = false;
        return;
      }
    }

    const normalizedName = String(entry.name || entry.username || username);
    const profile = {
      points: metricValue(entry.points),
      level: metricValue(entry.level),
      xp: metricValue(entry.xp),
      rank: metricValue(entry.rank)
    };
    renderMemberProfile(normalizedName, profile);

    if (source === "fallback") {
      setMemberStatus("تُعرض بيانات محفوظة أو احتياطية؛ لم يتم تحديث Firebase.", "info");
      button.disabled = false;
      return;
    }
    setMemberStatus("تم العثور على الرصيد. حفظ ملفات الأعضاء متوقف حتى تفعيل تحقق آمن للهوية.", "info");
    button.disabled = false;
  }

  async function loadLeaderboard() {
    if (!database) {
      setText("leaderboard-source", "نسخة محفوظة من info.txt");
      return;
    }
    let reference;
    try {
      reference = ref("leaderboard");
    } catch (error) {
      databaseError("leaderboard", error);
      return;
    }
    try {
      const snapshot = await get(reference);
      const entries = leaderboardEntries(snapshot.val());
      if (entries.length) {
        leaderboard = entries;
        setText("leaderboard-source", "مباشر من Firebase");
        renderLeaderboard();
      }
    } catch (error) {
      databaseError("leaderboard", error);
    }
    try {
      onValue(reference, function (snapshot) {
        const entries = leaderboardEntries(snapshot.val());
        if (!entries.length) return;
        leaderboard = entries;
        setText("leaderboard-source", "مباشر من Firebase");
        renderLeaderboard();
      }, function (error) {
        databaseError("leaderboard", error);
      });
    } catch (error) {
      databaseError("leaderboard", error);
    }
  }

  async function loadChannel() {
    try {
      const payload = await unavailableResource("channel");
      renderChannel(payload.data);
    } catch (error) {
      const status = byId("live-status");
      status.classList.remove("is-live");
      status.classList.add("is-offline");
      setText("live-status-text", "تابع حالة البث على قناة Kick");
      setPlayerStatus("unavailable");
    }
  }

  async function loadDiscord() {
    try {
      const payload = await unavailableResource("discord");
      renderDiscord(payload.data);
    } catch (error) {
      renderDiscord(config.fallbacks.discord);
    }
  }

  async function loadChat() {
    try {
      const payload = await unavailableResource("chat");
      chatMessages = normalizeChat(payload.data);
      renderChat();
      const now = new Date();
      setText("chat-updated", "آخر تحديث " + now.toLocaleTimeString("ar", { hour: "2-digit", minute: "2-digit" }) + " · كل 30 ثانية");
    } catch (error) {
      if (!chatMessages.length) renderChat();
    }
  }

  renderSocials();
  renderDiscord(config.fallbacks.discord);
  renderLeaderboard();
  byId("leaderboard-search").addEventListener("input", renderLeaderboard);
  byId("leaderboard-sort").addEventListener("change", renderLeaderboard);
  byId("chat-search").addEventListener("input", renderChat);
  byId("member-lookup-form").addEventListener("submit", lookupMember);
  subscribeCommunityStats();
  loadLeaderboard();
  loadChannel();
  loadDiscord();
  loadChat();
  renderMedia("videos", "videos-list", "لا توجد فيديوهات متاحة حالياً.");
  renderMedia("clips", "clips-list", "لا توجد لقطات متاحة حالياً.");
  renderPrediction();
  renderCategories();
  renderLeaderboardList("subscriptions", "subs-list");
  renderLeaderboardList("kicks", "kicks-list");
}());
