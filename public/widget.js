// Widget PC : petite fenêtre avec le mois en cours, le dernier film et une idée pour ce soir.
const $ = s => document.querySelector(s);
const MONTHS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// langue choisie dans l'appli (menu ⚙ → Langue), lue dans les préférences comme le thème
let EN = false;
const L = (fr, en) => EN ? en : fr;
const stars = r => r == null ? '' : '★'.repeat(Math.floor(r)) + (r % 1 ? '½' : '');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let data = null, ideaIdx = -1;

// thème choisi dans l'appli (menu ⚙ → Couleurs)
async function theme() {
  const p = await fetch('/api/prefs').then(r => r.json()).catch(() => ({}));
  if (EN !== (p.lang === 'en')) {
    EN = p.lang === 'en';
    document.documentElement.lang = EN ? 'en' : 'fr';
    $('#openApp').title = L('Ouvrir Letterboxd Stats', 'Open Letterboxd Stats');
    $('#nTop').nextElementSibling.textContent = L('du Top 500', 'of the Top 500');
    $('#reroll').title = L('Autre idée', 'Another idea'); $('#reroll').textContent = L('↻ Autre idée', '↻ Another idea');
  }
  let t = p.theme || 'auto';
  if (t === 'auto') t = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  document.documentElement.dataset.theme = t;
}

async function load() {
  await theme();
  try {
    const s = await (await fetch('/api/state')).json();
    const top = await fetch('/api/top500').then(r => r.ok ? r.json() : null).catch(() => null);
    data = widgetData(s.lib, s.meta, top);
    render();
  } catch { $('#upd').textContent = L('hors ligne', 'offline'); }
}

function render() {
  const now = new Date(), mk = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`, yk = String(now.getFullYear());
  const nm = data.months[mk] || 0, ny = data.years[yk] || 0;
  $('#nMonth').textContent = nm; $('#lMonth').textContent = `film${nm > 1 ? 's' : ''} ${L('en', 'in')} ${(EN ? MONTHS_EN : MONTHS_FR)[now.getMonth()]}`;
  $('#nYear').textContent = ny; $('#lYear').textContent = `${L('en', 'in')} ${yk}`;
  $('#nTop').textContent = data.top500 ?? '–';
  const l = data.last;
  $('#last').innerHTML = l ? `${L('Dernier : ', 'Latest: ')}<b>${esc(l.title)}</b> ${l.rating ? `<span class="st">${stars(l.rating)}</span>` : ''} · ${new Date(l.date + 'T12:00').toLocaleDateString(EN ? 'en-US' : 'fr-FR', { day: 'numeric', month: 'short' })}` : L('Aucun film au journal pour l’instant.', 'No films in the diary yet.');
  $('#ideaLab').textContent = `${L('Idée pour ce soir', 'Idea for tonight')} · ${data.ideasFrom === 'watchlist' ? L('ta watchlist', 'your watchlist') : 'Top 500'}`;
  if (ideaIdx < 0 || ideaIdx >= data.ideas.length) reroll(false); else showIdea();
  $('#upd').textContent = L('à jour ', 'updated ') + now.toLocaleTimeString(EN ? 'en-US' : 'fr-FR', { hour: '2-digit', minute: '2-digit' });
}

function reroll(next = true) {
  const n = data?.ideas.length || 0;
  if (!n) { $('#idea').textContent = L('Ta watchlist est vide.', 'Your watchlist is empty.'); $('#reroll').hidden = true; return; }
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
// garde l'appli ouverte tant que le widget l'est, et la laisse s'arrêter quand on le ferme
const PAGE_ID = crypto.randomUUID(), ping = () => fetch('/api/ping?c=' + PAGE_ID).catch(() => { });
ping(); setInterval(ping, 15000);
addEventListener('pagehide', () => navigator.sendBeacon('/api/bye?c=' + PAGE_ID));
addEventListener('pageshow', e => { if (e.persisted) ping(); });
