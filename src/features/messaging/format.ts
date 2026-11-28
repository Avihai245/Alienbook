// Time labels from the design (S:5087-5088).
const dayStart = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
const daysAgo = (iso: string) => Math.round((dayStart(new Date()) - dayStart(new Date(iso))) / 86400000);

export function chatTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  const diff = daysAgo(iso);
  if (diff === 0) return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  if (diff === 1) return "Yesterday";
  if (diff < 7) return d.toLocaleDateString("en-US", { weekday: "short" });
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function dayLabel(iso: string): string {
  const diff = daysAgo(iso);
  return diff === 0 ? "Today" : diff === 1 ? "Yesterday" : new Date(iso).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
}

export const clockTime = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

/** 1–3 emoji and nothing else render large without a bubble (design BIGRE). */
export const BIG_EMOJI = /^(\p{Extended_Pictographic}(️|\p{Emoji_Modifier})?(‍\p{Extended_Pictographic}️?)*){1,3}$/u;

export const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏", "🔥"];

// Emoji categories for the composer picker (EMO, S:3000).
export const EMOJI_CATEGORIES: [string, string, string][] = [
  ["smile", "Smileys", "😀 😃 😄 😁 😆 😅 😂 🤣 🥲 ☺️ 😊 😇 🙂 🙃 😉 😌 😍 🥰 😘 😗 😙 😚 😋 😛 😝 😜 🤪 🤨 🧐 🤓 😎 🥸 🤩 🥳 😏 😒 😞 😔 😟 😕 🙁 ☹️ 😣 😖 😫 😩 🥺 😢 😭 😤 😠 😡 🤬 🤯 😳 🥵 🥶 😱 😨 😰 😥 😓 🤗 🤔 🫡 🤭 🫢 🤫 🤥 😶 😐 😑 😬 🙄 😯 😦 😧 😮 😲 🥱 😴 🤤 😪 😵 🤐 🥴 🤢 🤮 🤧 😷 🤒 🤕"],
  ["hand", "Gestures", "👍 👎 👊 ✊ 🤛 🤜 👏 🙌 🫶 👐 🤲 🤝 🙏 ✌️ 🤞 🫰 🤟 🤘 👌 🤌 🤏 👈 👉 👆 👇 ☝️ ✋ 🤚 🖐️ 🖖 👋 🤙 💪 🦾 🖕 ✍️ 🤳 💅 🙋 💁 🤷 🤦 🙆 🙅 🙇 🧘 🏃 💃 🕺"],
  ["heart", "Hearts", "❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💟 ♥️ 😻 💑 💏 💋 🫀"],
  ["space", "Cosmos", "🛸 👽 👾 🤖 🌌 🌠 🌟 ⭐ ✨ 💫 ☄️ 🪐 🌍 🌎 🌏 🌕 🌖 🌗 🌘 🌑 🌒 🌓 🌔 🌙 ☀️ 🌞 🌝 🌛 🌜 🚀 🛰️ 🔭 🧬 ⚛️ 🕉️ ☮️ ☯️ 🔮 🧿 🪬 🌈 ⚡ 🔥 💧 🌊 🌀"],
  ["nature", "Nature", "🌱 🌿 ☘️ 🍀 🍃 🍂 🍁 🌴 🌳 🌲 🌵 🌾 🌺 🌸 🌼 🌻 🌹 🪷 🍄 🐢 🦋 🐝 🐞 🦉 🦅 🕊️ 🐬 🐋 🦁 🐯 🐺 🦊 🐉 🦄 🐘 🐙"],
  ["food", "Food", "🍎 🍊 🍋 🍌 🍉 🍇 🍓 🫐 🍒 🥭 🍍 🥥 🥑 🥦 🥕 🌽 🍞 🧀 🍳 🥗 🍕 🍔 🌮 🍣 🍜 🍰 🍫 ☕ 🍵 🥤 🍷"],
];
