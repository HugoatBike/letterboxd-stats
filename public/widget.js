// Widget PC : petite fenêtre avec le mois en cours, le dernier film et une idée pour ce soir.
const $ = s => document.querySelector(s);
const MONTHS_L = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const stars = r => r == null ? '' : '★'.repeat(Math.floor(r)) + (r % 1 ? '½' : '');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let data = null, ideaIdx = -1;

// thème choisi dans l'appli (menu ⚙ → Couleurs)
async function theme() {
  const p = await fetch('/api/prefs').then(r => r.json()).catch(() => ({}));
  let t = p.theme || 'auto';
  if (t === 'auto') t = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  document.documentElement.dataset.theme = t;
}

async function load() {
  theme();
  try {
    const s = await (await fetch('/api/state')).json();
    const top = await fetch('/api/top500').then(r => r.ok ? r.json() : null).catch(() => null);
    data = widgetData(s.lib, s.meta, top);
    render();
  } catch { $('#upd').textContent = 'hors ligne'; }
}

function render() {
  const now = new Date(), mk = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`, yk = String(now.getFullYear());
  const nm = data.months[mk] || 0, ny = data.years[yk] || 0;
  $('#nMonth').textContent = nm; $('#lMonth').textContent = `film${nm > 1 ? 's' : ''} en ${MONTHS_L[now.getMonth()]}`;
  $('#nYear').textContent = ny; $('#lYear').textContent = `en ${yk}`;
  $('#nTop').textContent = data.top500 ?? '–';
  const l = data.last;
  $('#last').innerHTML = l ? `Dernier : <b>${esc(l.title)}</b> ${l.rating ? `<span class="st">${stars(l.rating)}</span>` : ''} · ${new Date(l.date + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}` : 'Aucun film au journal pour l’instant.';
  $('#ideaLab').textContent = data.ideasFrom === 'watchlist' ? 'Idée pour ce soir · ta watchlist' : 'Idée pour ce soir · Top 500';
  if (ideaIdx < 0 || ideaIdx >= data.ideas.length) reroll(false); else showIdea();
  $('#upd').textContent = 'à jour ' + now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

function reroll(next = true) {
  const n = data?.ideas.length || 0;
  if (!n) { $('#idea').textContent = 'Ta watchlist est vide.'; $('#reroll').hidden = true; return; }
  let i = Math.floor(Math.random() * n);
  if (next && n > 1 && i === ideaIdx) i = (i + 1) % n;
  ideaIdx = i; showIdea();
}
function showIdea() {
  const f = data.ideas[ideaIdx];
  const rt = f.runtime ? ` · ${Math.floor(f.runtime / 60)} h ${String(f.runtime % 60).padStart(2, '0')}` : '';
  $('#idea').innerHTML = `${esc(f.title)} <small>${f.year || ''}${rt}</small>`;
  $('#idea').href = f.slug ? `https://letterboxd.com/film/${f.slug}/` : 'https://letterboxd.com/';
}

$('#reroll').onclick = () => reroll(true);
$('#openApp').onclick = () => fetch('/api/open', { method: 'POST' });
load();
setInterval(load, 5 * 60 * 1000);
setInterval(() => fetch('/api/ping').catch(() => { }), 15000); // garde le serveur en vie
