"use client";
// Alienbook sticker packs — port of the design's ab-stickers.js. Every sticker is a generated SVG
// (no remote assets), exposed as a data URL that can be drawn onto a canvas.
/* eslint-disable */
type SpDef = { n: string; a: string; b: string; back?: string; top?: string; eye?: string };
type MoodCtx = { ec?: string; slit: boolean };
export type Sticker = { id: string; name: string; svg: string; url: string };
export type StickerPack = { id: string; name: string; items: Sticker[] };
const SP: Record<string, SpDef> = {
    default: { n: "Alienbook", a: "#e6ff6a", b: "#b8e01c" },
    pleiadian: { n: "Pleiadian", a: "#c6eaff", b: "#6fb7e8", back: '<path d="M22 62 Q4 46 14 28 Q28 42 32 56Z" fill="#6fb7e8"/><path d="M106 62 Q124 46 114 28 Q100 42 96 56Z" fill="#6fb7e8"/>' },
    sirian: { n: "Sirian", a: "#9af3ea", b: "#26c6da", back: '<path d="M64 0 L48 26 L80 26Z" fill="#26c6da"/>' },
    arcturian: { n: "Arcturian", a: "#dccaff", b: "#8c6cf0", top: '<path d="M64 26 L71 38 L64 50 L57 38Z" fill="#fff" opacity=".92"/>' },
    lyran: { n: "Lyran", a: "#ffe9a0", b: "#f0b030", back: (() => { let s = '<g stroke="#f0b030" stroke-width="7" stroke-linecap="round">'; for (let i = 0; i < 14; i++) { const t = (i / 14) * 6.283; s += '<line x1="' + (64 + Math.cos(t) * 56).toFixed(1) + '" y1="' + (66 + Math.sin(t) * 58).toFixed(1) + '" x2="' + (64 + Math.cos(t) * 72).toFixed(1) + '" y2="' + (66 + Math.sin(t) * 74).toFixed(1) + '"/>'; } return s + "</g>"; })() },
    orion: { n: "Orion", a: "#ffc29a", b: "#ee6a2c", back: '<path d="M34 28 Q22 8 38 2 Q36 16 46 24Z" fill="#7a2a0a"/><path d="M94 28 Q106 8 90 2 Q92 16 82 24Z" fill="#7a2a0a"/>' },
    andromedan: { n: "Andromedan", a: "#b9c2ff", b: "#4c5cd6", top: '<g fill="#fff" opacity=".9"><circle cx="40" cy="44" r="2"/><circle cx="52" cy="34" r="1.6"/><circle cx="82" cy="36" r="2"/><circle cx="94" cy="48" r="1.6"/><circle cx="64" cy="26" r="1.8"/></g>' },
    reptilian: { n: "Reptilian", a: "#a9f09a", b: "#3a9d3a", top: '<g fill="#2a7a2a" opacity=".55"><circle cx="30" cy="84" r="3"/><circle cx="38" cy="96" r="3"/><circle cx="98" cy="84" r="3"/><circle cx="90" cy="96" r="3"/><circle cx="64" cy="22" r="3"/><circle cx="50" cy="26" r="2.4"/><circle cx="78" cy="26" r="2.4"/></g>', eye: "#ffe03a" },
    hybrid: { n: "Hybrid", a: "#ffc2e2", b: "#e0489c" },
    human: { n: "Human", a: "#f7d9bf", b: "#d9a27a", back: '<path d="M12 64 Q6 8 64 6 Q122 8 116 64 Q106 28 64 26 Q22 28 12 64Z" fill="#3a2418"/>' },
    aurora: { n: "Aurora", a: "#b5ffe0", b: "#8a7cff" },
  };
const HEAD = "M64 10 C100 10 118 40 112 74 C108 100 86 118 64 118 C42 118 20 100 16 74 C10 40 28 10 64 10Z";
const heart = (cx: number, cy: number, s: number) => '<path transform="translate(' + cx + ' ' + cy + ') scale(' + s + ')" d="M0 8 C-14 -2 -12 -14 -4 -13 C-1 -12.5 0 -9 0 -9 C0 -9 1 -12.5 4 -13 C12 -14 14 -2 0 8Z" fill="#ff3b6b"/>';
const alm = (cx: number, rot: number, ec?: string, slit?: boolean) => '<g transform="translate(' + cx + ' 66) rotate(' + rot + ')"><ellipse rx="11" ry="18" fill="' + (ec || "#0a0a0a") + '"/>' + (slit ? '<ellipse rx="3" ry="16" fill="#0a0a0a"/>' : '<circle cx="-3" cy="-6" r="3" fill="#fff" opacity=".85"/>') + "</g>";
const arc = (cx: number, up: 0 | 1) => '<path d="M' + (cx - 10) + " 66 Q" + cx + " " + (up ? 52 : 78) + " " + (cx + 10) + ' 66" fill="none" stroke="#0a0a0a" stroke-width="6" stroke-linecap="round"/>';
const smile = '<path d="M50 94 Q64 106 78 94" fill="none" stroke="#0a0a0a" stroke-width="5" stroke-linecap="round"/>';
const MOODS: Record<string, { n: string; f: (c: MoodCtx) => string; ex?: string }> = {
    happy: { n: "Happy", f: (c) => arc(44, 1) + arc(84, 1) + smile },
    love: { n: "In love", f: (c) => heart(44, 66, 1.3) + heart(84, 66, 1.3) + smile, ex: '<g fill="#ff3b6b" opacity=".9"><path transform="translate(104 18) scale(.9)" d="M0 8 C-14 -2 -12 -14 -4 -13 C-1 -12.5 0 -9 0 -9 C0 -9 1 -12.5 4 -13 C12 -14 14 -2 0 8Z"/></g>' },
    laugh: { n: "Laughing", f: (c) => arc(44, 1) + arc(84, 1) + '<path d="M44 90 Q64 120 84 90Z" fill="#0a0a0a"/><path d="M52 104 Q64 112 76 104 Q64 100 52 104Z" fill="#ff6b8a"/>', ex: '<path d="M18 74 q-8 6 -4 14 q8 -2 4 -14Z" fill="#7cc7ff"/><path d="M110 74 q8 6 4 14 q-8 -2 -4 -14Z" fill="#7cc7ff"/>' },
    shock: { n: "Shocked", f: (c) => '<circle cx="44" cy="66" r="14" fill="#fff"/><circle cx="84" cy="66" r="14" fill="#fff"/><circle cx="44" cy="66" r="6" fill="#0a0a0a"/><circle cx="84" cy="66" r="6" fill="#0a0a0a"/><ellipse cx="64" cy="100" rx="8" ry="11" fill="#0a0a0a"/>' },
    sleep: { n: "Sleepy", f: (c) => arc(44, 0) + arc(84, 0) + '<path d="M56 98 Q64 102 72 98" fill="none" stroke="#0a0a0a" stroke-width="4" stroke-linecap="round"/>', ex: '<text x="98" y="30" font-family="Saira,Arial" font-weight="800" font-size="20" fill="#7ec8e3">Z</text><text x="108" y="16" font-family="Saira,Arial" font-weight="800" font-size="14" fill="#7ec8e3">z</text>' },
    cool: { n: "Cool", f: (c) => '<rect x="26" y="54" width="34" height="24" rx="8" fill="#0a0a0a"/><rect x="68" y="54" width="34" height="24" rx="8" fill="#0a0a0a"/><rect x="58" y="60" width="12" height="5" fill="#0a0a0a"/><path d="M32 60 L44 60" stroke="#fff" stroke-width="3" opacity=".5"/><path d="M74 60 L86 60" stroke="#fff" stroke-width="3" opacity=".5"/><path d="M50 94 Q64 102 80 92" fill="none" stroke="#0a0a0a" stroke-width="5" stroke-linecap="round"/>' },
    wink: { n: "Wink", f: (c) => alm(44, -22, c.ec, c.slit) + arc(84, 1) + '<path d="M48 94 Q64 108 82 92" fill="none" stroke="#0a0a0a" stroke-width="5" stroke-linecap="round"/>' },
    zen: { n: "Zen", f: (c) => arc(44, 0) + arc(84, 0) + '<path d="M54 96 Q64 102 74 96" fill="none" stroke="#0a0a0a" stroke-width="4" stroke-linecap="round"/>', ex: '<ellipse cx="64" cy="4" rx="26" ry="6" fill="none" stroke="#ffd24a" stroke-width="4"/>' },
    mind: { n: "Mind blown", f: (c) => '<circle cx="44" cy="68" r="13" fill="#fff"/><circle cx="84" cy="68" r="13" fill="#fff"/><circle cx="44" cy="68" r="5" fill="#0a0a0a"/><circle cx="84" cy="68" r="5" fill="#0a0a0a"/><path d="M52 98 Q64 92 76 98" fill="none" stroke="#0a0a0a" stroke-width="5" stroke-linecap="round"/>', ex: '<g stroke="#ffb14a" stroke-width="5" stroke-linecap="round"><line x1="64" y1="0" x2="64" y2="-8"/><line x1="36" y1="6" x2="30" y2="-2"/><line x1="92" y1="6" x2="98" y2="-2"/><line x1="14" y1="24" x2="6" y2="18"/><line x1="114" y1="24" x2="122" y2="18"/></g>' },
    cry: { n: "Crying", f: (c) => alm(44, -22, c.ec, c.slit) + alm(84, 22, c.ec, c.slit) + '<path d="M50 102 Q64 90 78 102" fill="none" stroke="#0a0a0a" stroke-width="5" stroke-linecap="round"/>', ex: '<path d="M40 84 q-7 10 0 16 q7 -6 0 -16Z" fill="#5ab4ff"/><path d="M88 84 q-7 10 0 16 q7 -6 0 -16Z" fill="#5ab4ff"/>' },
    grumpy: { n: "Grumpy", f: (c) => alm(44, -22, c.ec, c.slit) + alm(84, 22, c.ec, c.slit) + '<path d="M30 48 L56 56" stroke="#0a0a0a" stroke-width="6" stroke-linecap="round"/><path d="M98 48 L72 56" stroke="#0a0a0a" stroke-width="6" stroke-linecap="round"/><path d="M52 100 Q64 92 76 100" fill="none" stroke="#0a0a0a" stroke-width="5" stroke-linecap="round"/>' },
    think: { n: "Thinking", f: (c) => '<g transform="translate(44 62) rotate(-22)"><ellipse rx="11" ry="18" fill="#0a0a0a"/><circle cx="2" cy="-8" r="3" fill="#fff"/></g><g transform="translate(84 62) rotate(22)"><ellipse rx="11" ry="18" fill="#0a0a0a"/><circle cx="2" cy="-8" r="3" fill="#fff"/></g><path d="M54 98 L76 98" stroke="#0a0a0a" stroke-width="5" stroke-linecap="round"/>', ex: '<circle cx="104" cy="22" r="3" fill="#fff"/><circle cx="112" cy="12" r="5" fill="#fff"/><circle cx="120" cy="-2" r="8" fill="#fff"/>' },
  };
const A: Record<string, string> = { bounce: '<animateTransform attributeName="transform" type="translate" values="0 0;0 -9;0 0" dur=".8s" repeatCount="indefinite"/>', float: '<animateTransform attributeName="transform" type="translate" values="0 0;0 -6;0 0" dur="3s" repeatCount="indefinite"/>', wobble: '<animateTransform attributeName="transform" type="rotate" values="-7 64 64;7 64 64;-7 64 64" dur="1.4s" repeatCount="indefinite"/>', shake: '<animateTransform attributeName="transform" type="rotate" values="-4 64 64;4 64 64;-4 64 64" dur=".28s" repeatCount="indefinite"/>', spin: '<animateTransform attributeName="transform" type="rotate" values="0 64 64;360 64 64" dur="9s" repeatCount="indefinite"/>' };
const MA: Record<string, string> = { happy: "bounce", love: "pulse", laugh: "shake", shock: "pulse", sleep: "float", cool: "float", wink: "wobble", zen: "float", mind: "shake", cry: "float", grumpy: "shake", think: "wobble" };
const SA: Record<string, string> = { wave: "pulse", eye: "pulse", orb: "float", ufo: "wobble", portal: "spin", dna: "float", crystal: "float", lotus: "pulse", moon: "float", karma: "bounce", star: "spin", heartwave: "pulse" };
const anim = (inner: string, a: string) => a === "pulse" ? '<g transform="translate(64 64)"><g><animateTransform attributeName="transform" type="scale" values="1;1.1;1" dur="1s" repeatCount="indefinite"/><g transform="translate(-64 -64)">' + inner + "</g></g></g>" : A[a] ? "<g>" + A[a] + inner + "</g>" : inner;
const wrap = (inner: string, a: string) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 -14 140 146" width="256" height="256"><defs><filter id="s" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#000" flood-opacity=".35"/></filter></defs><g filter="url(#s)">' + anim(inner, a) + "</g></svg>";
const url = (svg: string) => "data:image/svg+xml;utf8," + encodeURIComponent(svg).replace(/\(/g, "%28").replace(/\)/g, "%29").replace(/'/g, "%27");
const head = (sp: string) => { const S = SP[sp] || SP.default; return (S.back || "") + '<defs><radialGradient id="h" cx="40%" cy="30%" r="80%"><stop offset="0" stop-color="' + S.a + '"/><stop offset="1" stop-color="' + S.b + '"/></radialGradient></defs><path d="' + HEAD + '" fill="url(#h)" stroke="rgba(0,0,0,.18)" stroke-width="2"/>' + (S.top || ""); };
const face = (sp: string, mood: string) => { const S = SP[sp] || SP.default; const M = MOODS[mood]; return head(sp) + M.f({ ec: S.eye, slit: !!S.eye }) + (M.ex || ""); };
const neutral = (sp: string) => { const S = SP[sp] || SP.default; return head(sp) + alm(44, -22, S.eye, !!S.eye) + alm(84, 22, S.eye, !!S.eye) + smile; };
const SYM: Record<string, [string, string]> = {
    wave: ["Frequency", '<circle cx="64" cy="64" r="52" fill="#0b1220"/><circle cx="64" cy="64" r="52" fill="none" stroke="#d3f82b" stroke-width="4"/><path d="M14 64 Q26 30 38 64 T64 64 T90 64 T114 64" fill="none" stroke="#d3f82b" stroke-width="6" stroke-linecap="round"/>'],
    eye: ["Third eye", '<circle cx="64" cy="64" r="52" fill="#150a2a"/><path d="M14 64 Q64 14 114 64 Q64 114 14 64Z" fill="#f4eaff"/><circle cx="64" cy="64" r="20" fill="#8c6cf0"/><circle cx="64" cy="64" r="9" fill="#0a0a0a"/><circle cx="58" cy="58" r="4" fill="#fff"/><g stroke="#b58cff" stroke-width="4" stroke-linecap="round"><line x1="64" y1="2" x2="64" y2="12"/><line x1="26" y1="14" x2="32" y2="22"/><line x1="102" y1="14" x2="96" y2="22"/></g>'],
    orb: ["Energy orb", '<defs><radialGradient id="o" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#fff"/><stop offset=".3" stop-color="#d3f82b"/><stop offset="1" stop-color="#1e6b00"/></radialGradient></defs><circle cx="64" cy="64" r="52" fill="url(#o)"/><ellipse cx="46" cy="40" rx="14" ry="8" fill="#fff" opacity=".6" transform="rotate(-30 46 40)"/>'],
    ufo: ["UFO", '<path d="M44 80 L26 126 L102 126 L84 80Z" fill="#d3f82b" opacity=".35"/><ellipse cx="64" cy="70" rx="56" ry="16" fill="#9aa7b4"/><ellipse cx="64" cy="64" rx="44" ry="10" fill="#c9d3dc"/><path d="M36 62 Q64 6 92 62Z" fill="#7ec8e3" opacity=".9"/><g fill="#d3f82b"><circle cx="28" cy="72" r="4"/><circle cx="64" cy="78" r="4"/><circle cx="100" cy="72" r="4"/></g>'],
    portal: ["Portal", '<circle cx="64" cy="64" r="54" fill="#0b0f19"/><g fill="none" stroke-width="5"><ellipse cx="64" cy="64" rx="48" ry="48" stroke="#b58cff"/><ellipse cx="64" cy="64" rx="36" ry="38" stroke="#7ec8e3" transform="rotate(30 64 64)"/><ellipse cx="64" cy="64" rx="24" ry="28" stroke="#d3f82b" transform="rotate(60 64 64)"/><ellipse cx="64" cy="64" rx="12" ry="16" stroke="#ff6bd6" transform="rotate(90 64 64)"/></g>'],
    dna: ["DNA", '<g fill="none" stroke-width="7" stroke-linecap="round"><path d="M40 6 C100 30 28 50 88 70 S40 110 88 126" stroke="#d3f82b"/><path d="M88 6 C28 30 100 50 40 70 S88 110 40 126" stroke="#7ec8e3"/></g><g stroke="#fff" stroke-width="4" opacity=".8"><line x1="52" y1="20" x2="76" y2="20"/><line x1="46" y1="44" x2="82" y2="44"/><line x1="64" y1="70" x2="64" y2="70"/><line x1="46" y1="96" x2="82" y2="96"/><line x1="52" y1="118" x2="76" y2="118"/></g>'],
    crystal: ["Crystal", '<path d="M64 6 L98 40 L84 122 L44 122 L30 40Z" fill="#b58cff"/><path d="M64 6 L98 40 L64 52Z" fill="#e6d6ff"/><path d="M64 6 L30 40 L64 52Z" fill="#cdb2ff"/><path d="M64 52 L98 40 L84 122Z" fill="#8c6cf0"/><path d="M64 52 L30 40 L44 122Z" fill="#a98bf5"/><path d="M64 52 L84 122 L44 122Z" fill="#7a5ce0"/>'],
    lotus: ["Lotus", '<g><path d="M64 20 C48 40 48 80 64 104 C80 80 80 40 64 20Z" fill="#ff9bd6"/><path d="M64 104 C34 96 18 70 20 44 C46 50 58 72 64 104Z" fill="#ff6bd6"/><path d="M64 104 C94 96 110 70 108 44 C82 50 70 72 64 104Z" fill="#ff6bd6"/><path d="M64 110 C26 108 8 84 6 70 C30 72 52 88 64 110Z" fill="#e0489c"/><path d="M64 110 C102 108 120 84 122 70 C98 72 76 88 64 110Z" fill="#e0489c"/></g>'],
    moon: ["Moon", '<circle cx="64" cy="64" r="52" fill="#0b0f19"/><path d="M80 18 A46 46 0 1 0 108 82 A38 38 0 1 1 80 18Z" fill="#ffe9a0"/><g fill="#fff"><circle cx="30" cy="30" r="2"/><circle cx="104" cy="40" r="2.4"/><circle cx="96" cy="100" r="1.8"/></g>'],
    karma: ["Karma coin", '<circle cx="64" cy="64" r="54" fill="#d9a21a"/><circle cx="64" cy="64" r="54" fill="none" stroke="#ffe28a" stroke-width="6"/><circle cx="64" cy="64" r="42" fill="#f5c542"/><path d="M64 28 L72 56 L100 64 L72 72 L64 100 L56 72 L28 64 L56 56Z" fill="#fff6d0"/>'],
    star: ["Sparkle", '<path d="M64 4 L76 52 L124 64 L76 76 L64 124 L52 76 L4 64 L52 52Z" fill="#fff6a0"/><path d="M64 24 L71 57 L104 64 L71 71 L64 104 L57 71 L24 64 L57 57Z" fill="#d3f82b"/>'],
    heartwave: ["Love frequency", '<path d="M64 112 C14 80 12 36 38 30 C52 27 62 36 64 44 C66 36 76 27 90 30 C116 36 114 80 64 112Z" fill="#ff3b6b"/><path d="M26 64 L48 64 L56 44 L68 88 L78 64 L102 64" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>'],
  };
const packs: { id: string; name: string; items: { id: string; name: string; svg: string; url?: string }[] }[] = [];
const add = (id: string, name: string, items: { id: string; name: string; svg: string }[]) => packs.push({ id, name, items });
const SPK = ["pleiadian", "sirian", "arcturian", "lyran", "orion", "andromedan", "reptilian", "hybrid", "human", "aurora", "default", "pleiadian"];
  add("alienmoji", "Alien emoji", Object.keys(MOODS).map((k, i) => ({ id: "ab_e_" + k, name: MOODS[k].n, svg: wrap(face(SPK[i % SPK.length], k), MA[k]) })).concat(Object.keys(SYM).map((k) => ({ id: "ab_e_" + k, name: SYM[k][0], svg: wrap(SYM[k][1], SA[k]) }))));
  add("moods", "Alien moods", Object.keys(MOODS).map((k) => ({ id: "ab_" + k, name: MOODS[k].n, svg: wrap(face("default", k), MA[k]) })));
add("lineages", "Lineages", Object.keys(SP).filter((k) => k !== "default").map((k) => ({ id: "ab_l_" + k, name: SP[k].n, svg: wrap(neutral(k), "float") })));
add("symbols", "Symbols", Object.keys(SYM).map((k) => ({ id: "ab_s_" + k, name: SYM[k][0], svg: wrap(SYM[k][1], SA[k]) })));
const all: Record<string, Sticker> = {};
packs.forEach((p) => p.items.forEach((i) => { i.url = url(i.svg); all[i.id] = i as Sticker; }));

export const STICKER_PACKS = packs as StickerPack[];

/** "My alien": the 12 moods drawn in the being's own lineage palette. */
export function mineFor(spKey?: string | null): StickerPack {
  const k = Object.keys(SP).find((x) => x !== "default" && String(spKey || "").toLowerCase().includes(x)) || "default";
  const name = SP[k].n;
  return {
    id: "mine", name: "My " + (k === "default" ? "alien" : name),
    items: Object.keys(MOODS).map((m) => {
      const id = "ab_m_" + k + "_" + m;
      if (!all[id]) { const svg = wrap(face(k, m), MA[m]); all[id] = { id, name: MOODS[m].n, svg, url: url(svg) }; }
      return all[id];
    }),
  };
}
export const getSticker = (id: string): Sticker | undefined => all[id];
