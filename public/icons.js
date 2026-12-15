// Images et icônes à la place des emojis du système, dont l'aspect change d'un appareil à l'autre.
//   - objets (trophée, flamme, badges…) : images 3D « Fluent Emoji » de Microsoft, licence MIT (emoji/LICENSE.txt)
//   - boutons (réglages, actualiser…) : icônes dessinées ici, à la couleur du texte
// Le code de l'appli continue d'écrire les emojis : ils sont remplacés juste avant l'affichage,
// et sur les images à partager grâce à emojiCanvas().
const EMOJI = Object.fromEntries(['🎉', '🎲', '❤', '🖤', '🔥', '🏆', '🥇', '🥈', '🥉', '🎬', '🃏', '⏱', '⭐', '💎', '✍', '🔁', '🌍', '💬', '🎭', '🕰', '📼', '🎥', '🏔', '🍿', '📅', '🏅', '🎯', '🧠', '⚔', '🎁', '🎈', '💛', '🧐', '🎼', '⚡', '📱', '🌴', '🦋', '🤝', '⚠', '💡', '😂', '👻', '💥', '😢', '🚀', '🧩']
  .map(e => [e, `emoji/${e.codePointAt(0).toString(16)}.webp`]));
const GEAR = Array.from({ length: 32 }, (_, i) => { // huit dents
  const a = (i - 1.5) / 32 * 2 * Math.PI, r = i % 4 === 1 || i % 4 === 2 ? 10 : 7.4;
  return (i ? 'L' : 'M') + (12 + r * Math.sin(a)).toFixed(2) + ' ' + (12 - r * Math.cos(a)).toFixed(2);
}).join('') + 'Z';
const GLYPHS = {
  '⚙': `<path d="${GEAR}"/><circle cx="12" cy="12" r="3"/>`,
  '↻': '<path d="M19.7 14.2A8 8 0 1 1 18.6 7.5L21 10"/><path d="M21 4.5V10h-5.5"/>',
  '⬇': '<path d="M12 3.5v11.5M7 10.5l5 5 5-5M4.5 20h15"/>',
  '↗': '<path d="M14 4h6v6M20 4l-9.5 9.5M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  '✕': '<path d="M6 6l12 12M18 6L6 18"/>',
  '▶': '<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>',
  '⏸': '<path d="M8 5v14M16 5v14" stroke-width="4"/>',
};
const ICON_RX = new RegExp(`(${[...Object.keys(EMOJI), ...Object.keys(GLYPHS)].join('|')})\\uFE0F?`, 'u');

function iconNode(ch) {
  if (EMOJI[ch]) return Object.assign(new Image(), { src: EMOJI[ch], alt: ch, className: 'em', draggable: false });
  const t = document.createElement('template');
  t.innerHTML = `<svg class="gi" viewBox="0 0 24 24" aria-hidden="true">${GLYPHS[ch]}</svg>`;
  return t.content.firstChild;
}
function iconText(node) {
  if (!ICON_RX.test(node.data) || node.parentElement?.closest('script, style, textarea, select, svg')) return;
  // découpage avec un groupe : un morceau sur deux est une icône
  node.replaceWith(...node.data.split(ICON_RX).map((s, i) => i % 2 ? iconNode(s) : s).filter(Boolean));
}
function iconTree(root) {
  if (root.nodeType === 3) return iconText(root);
  if (root.nodeType !== 1) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), list = [];
  while (w.nextNode()) list.push(w.currentNode);
  list.forEach(iconText);
}
// l'observateur passe avant l'affichage : l'emoji d'origine n'apparaît jamais
new MutationObserver(ms => { for (const m of ms) if (m.type === 'characterData') iconText(m.target); else m.addedNodes.forEach(iconTree); })
  .observe(document.documentElement, { childList: true, characterData: true, subtree: true });
iconTree(document.documentElement);

/* ---------- Images à partager (canvas) ---------- */
const EMOJI_IMG = new Map();
let emojiLoad = null;
const emojiReady = () => emojiLoad ||= Promise.all(Object.entries(EMOJI).map(async ([e, src]) => {
  const i = new Image(); i.src = src;
  try { await i.decode(); EMOJI_IMG.set(e, i); } catch { } // sans image, l'emoji du système sert de secours
}));
// texte et mesures du canvas : chaque emoji connu devient une image, à la taille de la police
function emojiCanvas(g) {
  if (g.emoji) return g;
  g.emoji = true;
  const fill = g.fillText.bind(g), measure = g.measureText.bind(g);
  const size = () => parseFloat(g.font.match(/([\d.]+)px/)?.[1] || 16) * 1.16;
  const cut = s => String(s).split(ICON_RX).map((t, i) => i % 2 && EMOJI_IMG.has(t) ? EMOJI_IMG.get(t) : t).filter(Boolean);
  const width = x => typeof x === 'string' ? measure(x).width : size();
  g.measureText = s => ICON_RX.test(s) ? { width: cut(s).reduce((n, x) => n + width(x), 0) } : measure(s);
  g.fillText = (s, x, y) => {
    if (!ICON_RX.test(s)) return fill(s, x, y);
    const parts = cut(s), align = g.textAlign, all = parts.reduce((n, p) => n + width(p), 0), d = size();
    x -= align === 'center' ? all / 2 : align === 'right' ? all : 0;
    g.textAlign = 'left';
    for (const p of parts) { if (typeof p === 'string') fill(p, x, y); else g.drawImage(p, x, y - d * .82, d, d); x += width(p); }
    g.textAlign = align;
  };
  return g;
}
