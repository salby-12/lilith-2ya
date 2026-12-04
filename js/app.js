(function () {
  "use strict";

  const config = window.LILITH_CONFIG;
  const API = "/.netlify/functions/channel-data";
  const KICK_AUTH_API = "/.netlify/functions/kick-auth";
  const numberFormat = new Intl.NumberFormat("ar");
  let leaderboard = config.fallbacks.botrix.slice();
  let chatMessages = [];
  let authFeedbackActive = false;
  let authFeedbackResult = "";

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

  function showAuthNotice(message, state) {
    const notice = byId("auth-notice");
    notice.textContent = message;
    notice.dataset.state = state || "info";
    notice.hidden = false;
  }

  function handleAuthFeedback() {
    const query = new URLSearchParams(window.location.search);
    const result = query.get("auth");
    if (!result) return;
    authFeedbackActive = true;
    authFeedbackResult = result;
    if (result === "success") {
      showAuthNotice("تم تسجيل الدخول إلى Kick بنجاح.", "success");
    } else if (result === "cancelled") {
      showAuthNotice("تم إلغاء تسجيل الدخول. يمكنك المحاولة مرة أخرى متى شئت.", "info");
    } else {
      const messages = {
        config: "تسجيل الدخول غير مهيأ حالياً. يرجى المحاولة لاحقاً.",
        state: "تعذر التحقق من طلب تسجيل الدخول. حاول مرة أخرى.",
        code: "لم يكتمل رد Kick. حاول تسجيل الدخول مرة أخرى.",
        token: "تعذر إكمال المصادقة مع Kick.",
        profile: "تمت المصادقة، لكن تعذر قراءة ملف Kick الشخصي.",
        kick: "تعذر إكمال تسجيل الدخول مع Kick. حاول مرة أخرى."
      };
      showAuthNotice(messages[query.get("reason")] || messages.kick, "error");
    }
    window.history.replaceState({}, document.title, window.location.pathname + window.location.hash);
  }

  function memberNumber(value) {
    return value === null || value === undefined ? "—" : formatNumber(value);
  }

  function renderKickAccount(payload) {
    const user = payload.user;
    const botrix = payload.botrix || {};
    const login = byId("kick-login");
    const summary = byId("kick-user-summary");
    const avatar = byId("kick-user-avatar");
    login.hidden = true;
    summary.hidden = false;
    setText("kick-user-name", user.username);
    avatar.onerror = function () {
      avatar.onerror = null;
      avatar.src = "./logo.jpg";
    };
    avatar.src = typeof user.profile_picture === "string" && user.profile_picture.startsWith("https://")
      ? user.profile_picture
      : "./logo.jpg";
    byId("member-area").hidden = false;
    const balanceStatus = byId("member-balance-status");
    const balanceMain = byId("member-balance-main");
    const botrixLink = byId("botrix-profile-link");

    if (botrix.available && botrix.found) {
      balanceStatus.textContent = "تم العثور على حسابك في قائمة BotRix العامة.";
      balanceStatus.dataset.state = "available";
      balanceMain.hidden = false;
      botrixLink.hidden = true;
      setText("member-points", memberNumber(botrix.points));
      setText("member-level", memberNumber(botrix.level));
      setText("member-xp", memberNumber(botrix.xp));
      setText("member-rank", memberNumber(botrix.rank));
      return;
    }

    balanceMain.hidden = true;
    botrixLink.hidden = false;
    if (botrix.available) {
      balanceStatus.textContent = "Not in Top Leaderboard yet — ملفك متصل، لكن BotRix يعرض أعلى القائمة فقط.";
      balanceStatus.dataset.state = "unavailable";
    } else {
      balanceStatus.textContent = "تعذر تحميل رصيد BotRix حالياً. يمكنك مراجعة رصيدك الكامل مباشرة.";
      balanceStatus.dataset.state = "unavailable";
    }
  }

  async function loadKickAccount() {
    try {
      const response = await fetch(KICK_AUTH_API + "?action=me", {
        headers: { Accept: "application/json" },
        credentials: "same-origin",
        cache: "no-store"
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload.error || "Account lookup failed");
      if (payload.loggedIn && payload.user) {
        renderKickAccount(payload);
      } else {
        byId("kick-login").hidden = false;
        byId("kick-user-summary").hidden = true;
        byId("member-area").hidden = true;
        if (authFeedbackResult === "success") {
          showAuthNotice("تعذر استعادة جلسة Kick بعد تسجيل الدخول. حاول مرة أخرى.", "error");
        }
      }
    } catch (error) {
      if (authFeedbackResult === "success") {
        showAuthNotice("تعذر التحقق من جلسة Kick بعد تسجيل الدخول. حاول مرة أخرى.", "error");
      } else if (!authFeedbackActive) {
        showAuthNotice("تعذر التحقق من جلسة Kick حالياً. أعد المحاولة بعد قليل.", "error");
      }
    }
  }

  async function logoutKickAccount() {
    const button = byId("kick-logout");
    button.disabled = true;
    try {
      const response = await fetch(KICK_AUTH_API + "?action=logout", {
        method: "POST",
        headers: { Accept: "application/json" },
        credentials: "same-origin"
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload.error || "Logout failed");
      byId("kick-login").hidden = false;
      byId("kick-user-summary").hidden = true;
      byId("member-area").hidden = true;
      showAuthNotice("تم تسجيل الخروج من Kick.", "success");
    } catch (error) {
      showAuthNotice("تعذر تسجيل الخروج حالياً. حاول مرة أخرى.", "error");
    } finally {
      button.disabled = false;
    }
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

  async function fetchResource(resource) {
    const response = await fetch(API + "?resource=" + encodeURIComponent(resource), {
      headers: { Accept: "application/json" },
      cache: resource === "chat" ? "no-store" : "default"
    });
    const payload = await response.json();
    if (!response.ok || !payload.ok) throw new Error(payload.error || "تعذر تحميل " + resource);
    return payload;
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
    fetchResource(resource).then(function (payload) {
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
    fetchResource(resource).then(function (payload) {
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
    fetchResource("prediction").then(function (payload) {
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
    fetchResource("categories").then(function (payload) {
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

  async function loadLeaderboard() {
    try {
      const payload = await fetchResource("botrix");
      const list = asList(payload.data);
      if (list.length) {
        leaderboard = list;
        setText("leaderboard-source", payload.source === "upstream" ? "مباشر من BotRix" : "نسخة محفوظة من info.txt");
      }
    } catch (error) {
      setText("leaderboard-source", "نسخة محفوظة من info.txt");
    }
    renderLeaderboard();
  }

  async function loadChannel() {
    try {
      const payload = await fetchResource("channel");
      renderChannel(payload.data);
    } catch (error) {
      const status = byId("live-status");
      status.classList.remove("is-live");
      status.classList.add("is-offline");
      setText("live-status-text", "تعذر تحديث حالة القناة");
      setPlayerStatus("unavailable");
    }
  }

  async function loadDiscord() {
    try {
      const payload = await fetchResource("discord");
      renderDiscord(payload.data);
    } catch (error) {
      renderDiscord(config.fallbacks.discord);
    }
  }

  async function loadChat() {
    try {
      const payload = await fetchResource("chat");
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
  byId("kick-logout").addEventListener("click", logoutKickAccount);
  handleAuthFeedback();
  loadKickAccount();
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
  window.setInterval(loadChat, 30000);
  window.setInterval(loadChannel, 120000);
}());
