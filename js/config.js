window.LILITH_FIREBASE_CONFIG = {
  apiKey: "AIzaSyAVoP7bX_Baejw7mIg9R07H7AFUYPeEW0A",
  authDomain: "patchisi-online-game.firebaseapp.com",
  databaseURL: "https://patchisi-online-game-default-rtdb.firebaseio.com",
  projectId: "patchisi-online-game",
  storageBucket: "patchisi-online-game.firebasestorage.app",
  messagingSenderId: "505649893262",
  appId: "1:505649893262:web:616a91f0359b7ddd099edf",
  measurementId: "G-V4CEPP768E"
};

window.validateFirebaseConfig = function (config) {
  const requiredFields = ["apiKey", "authDomain", "databaseURL", "projectId", "appId"];
  return Boolean(config && requiredFields.every(function (field) {
    return typeof config[field] === "string" && config[field].trim() !== "";
  }));
};

window.LILITH_CONFIG = {
  channelDataEndpoint: "https://lilith-2ya.netlify.app/.netlify/functions/channel-data",
  publicDataEndpoints: {
    channel: "https://kick.com/api/v2/channels/lilith_2ya/info",
    discord: "https://discord.com/api/v9/invites/a4mNMBC2PA?with_counts=true&with_expiration=true&with_permissions=true&with_games=true"
  },
  channel: {
    name: "Lilith_2ya",
    kickUrl: "https://kick.com/lilith_2ya",
    channelId: "63886995",
    description: "مجتمعنا، لحظاتنا، وبثوثنا — مكانك بيننا 💗",
    followersFallback: 3234,
    viewersFallback: 145,
    bannerImage: "https://files.kick.com/images/channel/63886995/banner_image/conversion/9bd49207-1b43-4e84-84cf-0afa6d609f24-fullsize.jpg"
  },
  socials: [
    { name: "Kick", label: "@Lilith_2ya", url: "https://kick.com/lilith_2ya", image: "./officiel kick.png", imageAlt: "Lilith_2ya على منصة Kick", icon: "K", style: "kick" },
    { name: "Discord", label: "انضم إلى العائلة", url: "https://discord.gg/a4mNMBC2PA", image: "./officiel server discord.jpg", imageAlt: "سيرفر Lilith_2ya الرسمي على Discord", icon: "D", style: "discord" },
    { name: "Instagram", label: "@lilith_2ya", url: "https://www.instagram.com/lilith_2ya/", image: "./officiel instagram.jpg", imageAlt: "حساب Lilith_2ya الرسمي على Instagram", icon: "◎", style: "instagram" },
    { name: "TikTok", label: "@lilith_2ya", url: "https://www.tiktok.com/@lilith_2ya", image: "./officiel tiktok.jpg", imageAlt: "حساب Lilith_2ya الرسمي على TikTok", icon: "♪", style: "tiktok" }
  ],
  fallbacks: {
    botrix: [
      { level: 22, watchtime: 7730, xp: 49990, points: 7730, name: "BG_Mehdiiix" },
      { level: 21, watchtime: 7290, xp: 45130, points: 7290, name: "walid_el_05" },
      { level: 19, watchtime: 2740, xp: 36100, points: 2740, name: "Wa_malak18" },
      { level: 17, watchtime: 6670, xp: 31070, points: 6670, name: "red02" },
      { level: 14, watchtime: 4845, xp: 19770, points: 4845, name: "HSRAYAN99" },
      { level: 13, watchtime: 2590, xp: 17020, points: 2590, name: "hamzaxchliha" },
      { level: 11, watchtime: 1570, xp: 13310, points: 1570, name: "Salby_12" },
      { level: 10, watchtime: 3935, xp: 11440, points: 3935, name: "YOUNESSDD" },
      { level: 8, watchtime: 2590, xp: 7190, points: 2590, name: "rivox00" },
      { level: 8, watchtime: 1665, xp: 6790, points: 1665, name: "EGMomow" },
      { level: 7, watchtime: 1610, xp: 5450, points: 1610, name: "M4JIID" },
      { level: 7, watchtime: 1035, xp: 5310, points: 1035, name: "INOX99" },
      { level: 6, watchtime: 1010, xp: 4420, points: 1010, name: "C4_Sa4vd" },
      { level: 6, watchtime: 715, xp: 3730, points: 3730, name: "GAS3OS" },
      { level: 5, watchtime: 680, xp: 3300, points: 3300, name: "Apollo_lm" },
      { level: 5, watchtime: 9280, xp: 3170, points: 9280, name: "Frank_De_Santa" },
      { level: 5, watchtime: 825, xp: 3060, points: 3060, name: "Tajeddinee07" },
      { level: 5, watchtime: 330, xp: 3040, points: 3040, name: "adnane1478" },
      { level: 4, watchtime: 540, xp: 1910, points: 1910, name: "Ayoubhamham" },
      { level: 4, watchtime: 375, xp: 1880, points: 1880, name: "wissamxtn" }
    ],
    discord: {
      name: "Lilith_2ya",
      members: 453,
      online: 24,
      games: ["Among Us", "VALORANT", "ARC Raiders"]
    }
  }
};
