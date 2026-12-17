/* Letterboxd Stats — interface */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
// couleur #rrggbb avec transparence
const alpha = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => n.toLocaleString('fr-FR');
const avg = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const MONTHS_L = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const DAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const stars = r => r == null ? '' : '★'.repeat(Math.floor(r)) + (r % 1 ? '½' : '');
const dFR = iso => { const d = new Date(iso + 'T12:00:00'); return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
const poster = (m, cls = '') => m?.poster ? `<img loading="lazy" src="${esc(m.poster)}" alt="" class="${cls}">` : `<div class="ph ${cls}"></div>`;

const S = { lib: null, meta: {}, status: {}, year: 'all', tab: 'overview', charts: {}, polling: null, rendered: {} };

/* ---------- API ---------- */
async function api(path, opts = {}) {
  if (window.lbxReady) await window.lbxReady; // appli Android : attend le cœur local (native.mjs)
  if (window.LBX_BOOT_ERROR) throw new Error("Démarrage impossible : " + window.LBX_BOOT_ERROR.message);
  if (window.LOCAL_API) {
    try { return await window.LOCAL_API(path, opts); }
    catch (e) { throw new Error(e.message || 'Erreur'); }
  }
  const r = await fetch('/api/' + path, opts);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Erreur ' + r.status);
  return j;
}
function toast(msg, err = false, ms = 4500) {
  const t = $('#toast'); t.textContent = msg; t.className = 'toast' + (err ? ' err' : ''); t.hidden = false;
  clearTimeout(t._h); t._h = setTimeout(() => t.hidden = true, ms);
}

async function refresh() {
  const s = await api('state');
  S.lib = s.lib; S.meta = s.meta; S.status = s.status; S.reco = s.reco; S.recoStatus = s.recoStatus;
  if (s.recoStatus?.running) pollReco();
  const has = Object.keys(S.lib.films).length > 0;
  $('#onboard').hidden = has; $('#dash').hidden = !has; $('#controls').hidden = !has; if (!has) BK.list().then(b => { $('#obBackup').hidden = !b.files.length; }).catch(() => { });
  if (has) { buildYearSel(); renderAll(); }
  if (has) pushWidget();
  if (has) { checkBadges(); checkGoals(); }
  updateProgress(s.status);
  if (s.status.running) startPolling();
}

// envoie les données du widget à Android (le widget PC les calcule lui-même)
async function pushWidget() {
  if (!window.LBX_WIDGET_UPDATE) return;
  try {
    const top = W.top || await api('top500').catch(() => null);
    if (top) W.top = top;
    await window.LBX_WIDGET_UPDATE({ ...widgetData(S.lib, S.meta, top), streak: streakSummary() });
  } catch (e) { console.warn('widget', e); }
}

function startPolling() {
  if (S.polling) return;
  let tick = 0;
  S.polling = setInterval(async () => {
    const st = await api('status').catch(() => null);
    if (!st) return;
    updateProgress(st);
    if (!st.running) { clearInterval(S.polling); S.polling = null; await refresh(); if (st.failed) toast(`${st.failed} film(s) n'ont pas pu être enrichis. Menu ⚙ → Relancer.`); }
    else if (++tick % 15 === 0) refresh(); // affiche les données au fur et à mesure
  }, 1000);
}
function updateProgress(st) {
  const p = $('#progress');
  if (!st.running) { p.hidden = true; return; }
  p.hidden = false;
  $('#progFill').style.width = (st.total ? 100 * st.done / st.total : 0) + '%';
  $('#progText').textContent = `Récupération des fiches film : ${st.done} / ${st.total}${st.current ? ' · ' + st.current : ''}`;
}

/* ---------- Données dérivées ---------- */
function dataset() {
  const L = S.lib, y = S.year;
  const film = k => { const f = L.films[k]; return f ? { ...f, m: f.slug ? S.meta[f.slug] : null } : null; };
  const entries = L.diary.filter(e => y === 'all' || e.watchedDate.startsWith(y)).map(e => ({ ...e, f: film(e.key) })).filter(e => e.f);
  let films;
  if (y === 'all') films = Object.values(L.films).filter(f => f.watched).map(f => film(f.key));
  else films = [...new Set(entries.map(e => e.key))].map(film);
  // note du film : note actuelle, sinon dernière note du journal
  const lastRating = {};
  for (const e of L.diary) if (e.rating) lastRating[e.key] = e.rating;
  films.forEach(f => f.r = f.rating ?? lastRating[f.key] ?? null);
  // visionnages : entrées du journal (+ films vus hors journal en mode "tout")
  const inDiary = new Set(L.diary.map(e => e.key));
  const views = entries.map(e => e.f);
  if (y === 'all') films.forEach(f => { if (!inDiary.has(f.key)) views.push(f); });
  const enriched = films.filter(f => f.m).length;
  return { entries, films, views, enriched };
}

function countBy(list, getter) {
  const m = new Map();
  for (const it of list) for (const k of [].concat(getter(it) ?? [])) if (k != null && k !== '') m.set(k, (m.get(k) || 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

/* ---------- Graphiques ---------- */
function chartDefaults() {
  Chart.defaults.color = css('--text-secondary');
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  Chart.defaults.font.size = 12;
  Chart.defaults.borderColor = css('--line');
  Chart.defaults.animation.duration = 450;
  Chart.defaults.maintainAspectRatio = false;
  const tt = Chart.defaults.plugins.tooltip;
  Object.assign(tt, { backgroundColor: css('--tip-bg'), borderColor: css('--line'), borderWidth: 1, titleColor: css('--text-primary'), bodyColor: css('--text-primary'), padding: 10, cornerRadius: 8, displayColors: false, titleFont: { weight: '600' } });
  Chart.defaults.plugins.legend.labels.boxWidth = 10;
  Chart.defaults.plugins.legend.labels.boxHeight = 10;
  Chart.defaults.plugins.legend.labels.useBorderRadius = true;
  Chart.defaults.plugins.legend.labels.borderRadius = 3;
  Chart.defaults.plugins.legend.labels.color = css('--text-primary');
}
const SER = i => css(`--series-${i}`);

function mount(id, cfg, emptyMsg) {
  S.charts[id]?.destroy(); delete S.charts[id];
  const cv = document.getElementById(id), box = cv.parentElement;
  box.querySelector('.empty')?.remove();
  if (!cfg) { cv.hidden = true; box.insertAdjacentHTML('beforeend', `<div class="empty">${emptyMsg || 'Pas encore de données.'}</div>`); return; }
  cv.hidden = false;
  S.charts[id] = new Chart(cv, cfg);
}
const NEEDS_META = 'Ces infos arrivent pendant la récupération des fiches film…';

const axis = (extra = {}) => ({ grid: { color: css('--line'), drawTicks: false }, border: { display: false }, ticks: { padding: 8 }, ...extra });
const noGrid = (extra = {}) => ({ grid: { display: false }, border: { display: false }, ticks: { padding: 6 }, ...extra });

function barCfg(labels, data, { color = SER(1), horizontal = false, label = 'Films', tip, max } = {}) {
  return {
    type: 'bar',
    data: { labels, datasets: [{ label, data, backgroundColor: color, hoverBackgroundColor: color, borderRadius: 4, borderSkipped: 'start', maxBarThickness: horizontal ? 18 : 34, categoryPercentage: .86, barPercentage: .92 }] },
    options: {
      indexAxis: horizontal ? 'y' : 'x',
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: tip || (c => `${fmt(c.raw)} ${label.toLowerCase()}`) } } },
      scales: horizontal
        ? { x: axis({ beginAtZero: true, max, ticks: { precision: 0, padding: 6 } }), y: noGrid({ ticks: { color: css('--text-primary'), autoSkip: false } }) }
        : { x: noGrid(), y: axis({ beginAtZero: true, max, ticks: { precision: 0, padding: 8 } }) },
    },
  };
}

/* ---------- Rendu ---------- */
function renderAll() { S.rendered = {}; renderHeader(); renderTab(S.tab); }
function renderTab(t) {
  if (S.rendered[t]) return;
  S.rendered[t] = true;
  const D = dataset();
  ({ overview, goals: goalsTab, tonight, watchlist, reco, wheel, quiz, wrapped, awards, challenge, duel, hilo, link, persona, badges: badgesTab, friends, habits, ratings, genres, people, world, diary })[t](D);
}

function renderHeader() {
  const L = S.lib;
  const name = L.profile?.['Given Name'] ? `${L.profile['Given Name']} · @${L.username}` : L.username ? '@' + L.username : '';
  $('#who').innerHTML = name ? `<span class="whoname">${esc(name)} · </span><a href="https://letterboxd.com/${esc(L.username)}/" target="_blank" rel="noopener">profil</a>` : '';
  const parts = [];
  if (L.importedAt) parts.push(`Export importé le ${new Date(L.importedAt).toLocaleDateString('fr-FR')}`);
  if (L.rssSyncedAt) parts.push(`dernière synchro ${new Date(L.rssSyncedAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}`);
  if (!L.importedAt) parts.push('Mode RSS : seulement tes 50 dernières entrées. Importe ton export (⚙) pour tout ton historique');
  $('#foot').textContent = parts.join(' · ');
}

function buildYearSel() {
  const years = [...new Set(S.lib.diary.map(e => e.watchedDate.slice(0, 4)))].sort().reverse();
  const sel = $('#yearSel'), cur = S.year;
  sel.innerHTML = `<option value="all">${innerWidth < 720 ? 'Tout' : 'Tout mon historique'}</option>` + years.map(y => `<option value="${y}">${y}</option>`).join('');
  sel.value = years.includes(cur) || cur === 'all' ? cur : 'all';
  S.year = sel.value;
}

/* ===== Vue d'ensemble ===== */
function overview(D) {
  const { entries, films, views } = D;
  const mins = views.reduce((s, f) => s + (f.m?.runtime || 0), 0);
  const rated = films.filter(f => f.r);
  const dirs = new Set(films.flatMap(f => f.m?.directors || []));
  const ctry = new Set(films.flatMap(f => f.m?.countries || []));
  const rew = entries.filter(e => e.rewatch).length;
  const reviews = entries.filter(e => e.review).length;
  const likedInDiary = new Set(entries.filter(e => e.liked).map(e => e.key));
  const k = (v, l, s = '') => `<div class="kpi"><div class="v">${v}</div><div class="l">${l}</div>${s ? `<div class="s">${s}</div>` : ''}</div>`;
  const days = mins / 60 / 24;
  $('#kpis').innerHTML = [
    k(fmt(films.length), 'films vus', S.year === 'all' && S.lib.watchlist.length ? `${fmt(S.lib.watchlist.length)} dans la watchlist` : ''),
    k(fmt(Math.round(mins / 60)), 'heures de film', days >= 1 ? `soit ${days.toFixed(1).replace('.', ',')} jours` : ''),
    k(fmt(entries.length), 'entrées au journal', rew ? `dont ${fmt(rew)} revisionnages` : ''),
    k(rated.length ? avg(rated.map(f => f.r)).toFixed(2).replace('.', ',') : '–', 'note moyenne', `${fmt(rated.length)} films notés`),
    k(fmt(films.filter(f => f.liked || likedInDiary.has(f.key)).length), 'coups de cœur ♥'),
    k(fmt(reviews), 'critiques écrites'),
    k(fmt(dirs.size), 'réalisateurs'),
    k(fmt(ctry.size), 'pays'),
  ].join('');

  // activité
  const byMonth = new Map();
  for (const e of entries) byMonth.set(e.watchedDate.slice(0, 7), (byMonth.get(e.watchedDate.slice(0, 7)) || 0) + 1);
  let keys = [];
  if (S.year !== 'all') keys = MONTHS.map((_, i) => `${S.year}-${String(i + 1).padStart(2, '0')}`);
  else if (byMonth.size) {
    const all = [...byMonth.keys()].sort(); let [y, m] = all[0].split('-').map(Number); const end = all.at(-1);
    while (true) { const kk = `${y}-${String(m).padStart(2, '0')}`; keys.push(kk); if (kk >= end) break; if (++m > 12) { m = 1; y++; } }
  }
  $('#actSub').textContent = S.year === 'all' ? 'Visionnages par mois' : `Visionnages par mois en ${S.year}`;
  mount('cActivity', keys.length ? barCfg(keys.map(k => { const [y, m] = k.split('-'); return S.year === 'all' ? `${MONTHS[m - 1]} ${y}` : MONTHS[m - 1]; }), keys.map(k => byMonth.get(k) || 0), { label: 'Visionnages', tip: c => `${c.raw} visionnage${c.raw > 1 ? 's' : ''}` }) : null, 'Aucune entrée de journal sur cette période.');
  if (S.charts.cActivity && S.year === 'all') S.charts.cActivity.options.scales.x.ticks = { maxRotation: 0, autoSkip: true, maxTicksLimit: 12, padding: 6 }, S.charts.cActivity.update();

  // distribution des notes
  const steps = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];
  mount('cRatingDist', rated.length ? barCfg(steps.map(s => String(s).replace('.', ',') + '★'), steps.map(s => rated.filter(f => f.r === s).length), { color: SER(6), tip: c => `${c.raw} film${c.raw > 1 ? 's' : ''} à ${String(steps[c.dataIndex]).replace('.', ',')} ★` }) : null, 'Aucune note.');

  calendar(entries);
  highlights(D);
  renderToday();
  goalsHome();
}

function calendar(entries) {
  const counts = new Map();
  for (const e of entries) counts.set(e.watchedDate, (counts.get(e.watchedDate) || 0) + 1);
  let start, end;
  if (S.year === 'all') { end = new Date(); start = new Date(end); start.setDate(start.getDate() - 364); $('#calSub').textContent = '12 derniers mois — chaque case est un jour'; }
  else { start = new Date(+S.year, 0, 1); end = new Date(+S.year, 11, 31); $('#calSub').textContent = `${S.year} — chaque case est un jour`; }
  const ramp = [1, 2, 3, 4].map(i => css('--seq-' + i)); // séquentiel bleu, selon le thème
  const col = n => n === 0 ? '' : `background:${ramp[Math.min(n, 4) - 1]}`;
  const d = new Date(start); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // lundi
  let html = '<div class="cal">', lastMonth = -1, total = 0, active = 0;
  while (d <= end) {
    const m = d.getMonth();
    html += `<div class="m">${m !== lastMonth && d.getDate() <= 7 ? MONTHS[m] : ''}</div>`;
    if (m !== lastMonth && d.getDate() <= 7) lastMonth = m;
    for (let i = 0; i < 7; i++) {
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const n = counts.get(iso) || 0;
      if (d < start || d > end) html += '<div class="c out"></div>';
      else { html += `<div class="c" style="${col(n)}" data-tip="${dFR(iso)} · ${n ? n + ' film' + (n > 1 ? 's' : '') : 'aucun film'}"></div>`; total += n; if (n) active++; }
      d.setDate(d.getDate() + 1);
    }
  }
  html += '</div>';
  html += `<div class="legend">Moins <span class="c" style="background:var(--surface-2)"></span>${ramp.map(c => `<span class="c" style="background:${c}"></span>`).join('')} Plus (4+) <span style="margin-left:auto">${fmt(total)} visionnages · ${fmt(active)} jours actifs</span></div>`;
  $('#calendar').innerHTML = html;
  $('#calendar').scrollLeft = $('#calendar').scrollWidth; // petit écran : affiche les mois les plus récents
}

function longestStreak(dates) {
  const ds = [...new Set(dates)].sort(); let best = 0, cur = 0, prev = null, bestEnd = null;
  for (const x of ds) {
    const t = new Date(x + 'T12:00:00').getTime();
    cur = prev && Math.round((t - prev) / 864e5) === 1 ? cur + 1 : 1;
    if (cur > best) { best = cur; bestEnd = x; }
    prev = t;
  }
  return { best, bestEnd };
}

function hl(title, f, detail, big) {
  return `<div class="hl ${big ? 'big' : ''}">${f === null ? '' : poster(f?.m)}<div style="min-width:0"><div class="t">${title}</div><div class="n">${big ?? esc(f?.name)}</div><div class="d">${detail}</div></div></div>`;
}

function highlights({ entries, films }) {
  const out = [];
  const rewatchCount = countBy(S.year === 'all' ? S.lib.diary : S.lib.diary.filter(e => e.watchedDate.startsWith(S.year)), e => e.key);
  const fav = films.filter(f => f.r).sort((a, b) => b.r - a.r || (b.m?.avgRating || 0) - (a.m?.avgRating || 0))[0];
  if (fav) out.push(hl('Mieux noté', fav, `${stars(fav.r)} · ${fav.year || ''}`));
  if (rewatchCount[0]?.[1] > 1) { const f = films.find(x => x.key === rewatchCount[0][0]); if (f) out.push(hl('Le plus revu', f, `${rewatchCount[0][1]} visionnages`)); }
  const st = longestStreak(entries.map(e => e.watchedDate));
  if (st.best > 1) out.push(hl('Plus longue série', null, `jours d'affilée, jusqu'au ${dFR(st.bestEnd)}`, `${st.best} jours`));
  const perDay = countBy(entries, e => e.watchedDate)[0];
  if (perDay?.[1] > 1) out.push(hl('Journée marathon', null, dFR(perDay[0]), `${perDay[1]} films`));
  const perMonth = countBy(entries, e => e.watchedDate.slice(0, 7))[0];
  if (perMonth) { const [y, m] = perMonth[0].split('-'); out.push(hl('Mois le plus chargé', null, `${perMonth[1]} visionnages`, `${MONTHS_L[m - 1]} ${y}`)); }
  if (entries.length) { const e = entries[0]; out.push(hl(S.year === 'all' ? 'Première entrée' : `Premier film de ${S.year}`, e.f, dFR(e.watchedDate))); }
  if (entries.length) { const e = entries.at(-1); out.push(hl('Dernière entrée', e.f, `${dFR(e.watchedDate)}${e.rating ? ' · ' + stars(e.rating) : ''}`)); }
  const old = films.filter(f => f.year).sort((a, b) => a.year - b.year)[0];
  if (old) out.push(hl('Le plus ancien', old, String(old.year)));
  $('#highlights').innerHTML = out.join('') || '<div class="empty">Pas encore de temps forts.</div>';
}

/* ===== Habitudes ===== */
function habits({ entries, films }) {
  const byYear = S.year === 'all';
  $('#perTitle').textContent = byYear ? 'Films par année' : `Films par mois en ${S.year}`;
  const key = e => byYear ? e.watchedDate.slice(0, 4) : e.watchedDate.slice(5, 7);
  const periods = byYear ? [...new Set(entries.map(key))].sort() : MONTHS.map((_, i) => String(i + 1).padStart(2, '0'));
  const first = periods.map(p => entries.filter(e => key(e) === p && !e.rewatch).length);
  const re = periods.map(p => entries.filter(e => key(e) === p && e.rewatch).length);
  const labels = byYear ? periods : MONTHS;
  mount('cPerPeriod', entries.length ? {
    type: 'bar',
    data: { labels, datasets: [
      { label: 'Première vue', data: first, backgroundColor: SER(1), borderRadius: 4, borderSkipped: 'start', maxBarThickness: 40, borderColor: css('--surface-1'), borderWidth: { top: 2 } },
      { label: 'Revisionnage', data: re, backgroundColor: SER(2), borderRadius: 4, borderSkipped: 'start', maxBarThickness: 40 },
    ] },
    options: { plugins: { legend: { position: 'top', align: 'end' }, tooltip: { displayColors: true, mode: 'index', callbacks: { footer: it => `Total : ${it.reduce((s, x) => s + x.raw, 0)}` } } },
      scales: { x: noGrid({ stacked: true }), y: axis({ stacked: true, beginAtZero: true, ticks: { precision: 0, padding: 8 } }) } },
  } : null, 'Aucune entrée de journal.');

  const wd = [0, 0, 0, 0, 0, 0, 0];
  for (const e of entries) wd[(new Date(e.watchedDate + 'T12:00:00').getDay() + 6) % 7]++;
  mount('cWeekday', entries.length ? barCfg(DAYS, wd, { label: 'Visionnages', tip: c => `${c.raw} visionnages le ${['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'][c.dataIndex]}` }) : null);

  const mo = Array(12).fill(0);
  for (const e of entries) mo[+e.watchedDate.slice(5, 7) - 1]++;
  mount('cMonth', entries.length ? barCfg(MONTHS, mo, { label: 'Visionnages', tip: c => `${c.raw} visionnages en ${MONTHS_L[c.dataIndex]}` }) : null);

  // cumul
  const pts = []; let n = 0;
  const ts = iso => new Date(iso + 'T12:00:00').getTime();
  for (const e of entries) { n++; const x = ts(e.watchedDate); if (pts.length && pts.at(-1).x === x) pts.at(-1).y = n; else pts.push({ x, y: n, d: e.watchedDate }); }
  const perYear = byYear && pts.length && (pts.at(-1).x - pts[0].x) > 2 * 365 * 864e5;
  // sur plusieurs années : un repère au 1er janvier, une seule fois par année
  const yearTicks = ax => { const a = new Date(ax.min).getFullYear() + 1, b = new Date(ax.max).getFullYear(), step = Math.ceil((b - a + 1) / 8); ax.ticks = []; for (let y = a; y <= b; y += step) ax.ticks.push({ value: ts(`${y}-01-01`) }); };
  const tickDate = v => { const d = new Date(v); return perYear ? String(d.getFullYear()) : `${MONTHS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`; };
  mount('cCumul', pts.length > 1 ? {
    type: 'line',
    data: { datasets: [{ data: pts, borderColor: SER(1), borderWidth: 2, pointRadius: 0, pointHoverRadius: 5, pointHoverBackgroundColor: SER(1), pointHoverBorderColor: css('--surface-1'), pointHoverBorderWidth: 2, fill: true, backgroundColor: alpha(SER(1), .1), stepped: 'after' }] },
    options: { interaction: { mode: 'nearest', axis: 'x', intersect: false }, plugins: { legend: { display: false }, tooltip: { callbacks: { title: it => dFR(it[0].raw.d), label: c => `${fmt(c.raw.y)} visionnages au total` } } },
      scales: { x: noGrid({ type: 'linear', min: pts[0].x, max: pts.at(-1).x, ...(perYear ? { afterBuildTicks: yearTicks } : {}), ticks: { maxTicksLimit: 8, maxRotation: 0, callback: tickDate } }), y: axis({ beginAtZero: true }) } },
  } : null, 'Pas assez d’entrées.');

  // âge du film au visionnage
  const ages = entries.filter(e => e.f.year).map(e => Math.max(0, +e.watchedDate.slice(0, 4) - e.f.year));
  const bins = [['Année même', 0, 0], ['1–2 ans', 1, 2], ['3–5', 3, 5], ['6–10', 6, 10], ['11–20', 11, 20], ['21–30', 21, 30], ['31–50', 31, 50], ['50+', 51, 999]];
  mount('cAge', ages.length ? barCfg(bins.map(b => b[0]), bins.map(([, a, b]) => ages.filter(x => x >= a && x <= b).length), { color: SER(3), label: 'Visionnages', tip: c => `${c.raw} visionnages` }) : null);

  const tags = countBy(entries, e => e.tags);
  $('#tags').innerHTML = tags.length ? tags.slice(0, 40).map(([t, n]) => `<span class="tag">${esc(t)}<b>${n}</b></span>`).join('') : '<span class="muted">Tu n’utilises pas de tags dans ton journal (ou ils ne sont que dans l’export).</span>';
}

/* ===== Notes ===== */
function ratings({ entries, films }) {
  const both = films.filter(f => f.r && f.m?.avgRating);
  mount('cScatter', both.length ? {
    type: 'scatter',
    data: { datasets: [
      { label: 'Films', data: both.map(f => ({ x: f.m.avgRating, y: f.r, f })), backgroundColor: alpha(SER(1), .55), borderColor: css('--surface-1'), borderWidth: 1, pointRadius: 5, pointHoverRadius: 8, pointHoverBackgroundColor: SER(1) },
      { type: 'line', label: 'Même note que le public', data: [{ x: .5, y: .5 }, { x: 5, y: 5 }], borderColor: css('--text-tertiary'), borderDash: [4, 4], borderWidth: 1, pointRadius: 0, pointHitRadius: 0 },
    ] },
    options: {
      interaction: { mode: 'nearest', intersect: true }, // le mode par défaut des nuages de points prend tous les points superposés
      plugins: { legend: { position: 'top', align: 'end' }, tooltip: {
        // uniquement le point le plus proche ; plusieurs titres seulement si les films ont exactement les mêmes notes
        filter: (i, _, all) => i.datasetIndex === 0 && i.raw.x === all[0].raw.x && i.raw.y === all[0].raw.y,
        callbacks: {
          title: it => it.map(i => `${i.raw.f.name} (${i.raw.f.year || '?'})`),
          beforeBody: ([i]) => [`Toi : ${String(i.raw.y).replace('.', ',')} ★`, `Public : ${i.raw.x.toFixed(2).replace('.', ',')} ★`],
          label: () => [],
        },
      } },
      scales: { x: axis({ min: .5, max: 5, title: { display: true, text: 'Note moyenne Letterboxd' } }), y: axis({ min: 0, max: 5.3, afterBuildTicks: a => { a.ticks = [0, 1, 2, 3, 4, 5].map(value => ({ value })); }, title: { display: true, text: 'Ta note' } }) },
    },
  } : null, both.length ? '' : NEEDS_META);

  const diff = both.map(f => ({ f, d: f.r - f.m.avgRating })).sort((a, b) => b.d - a.d);
  const row = ({ f, d }) => `<div class="fl">${poster(f.m)}<div style="min-width:0"><div class="n">${esc(f.name)}</div><div class="d">Toi ${stars(f.r)} · public ${f.m.avgRating.toFixed(2).replace('.', ',')}</div></div><span class="delta">${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(1).replace('.', ',')}</span></div>`;
  $('#overList').innerHTML = diff.filter(x => x.d > 0).slice(0, 6).map(row).join('') || `<div class="empty">${both.length ? 'Aucun' : NEEDS_META}</div>`;
  $('#underList').innerHTML = diff.filter(x => x.d < 0).reverse().slice(0, 6).map(row).join('') || `<div class="empty">${both.length ? 'Aucun' : NEEDS_META}</div>`;

  const rated = films.filter(f => f.r).map(f => f.r);
  const md = avg(diff.map(x => x.d));
  const sd = rated.length > 1 ? Math.sqrt(avg(rated.map(r => (r - avg(rated)) ** 2))) : null;
  const st = (a, b) => `<div class="st"><span>${a}</span><span>${b}</span></div>`;
  const comma = (n, d = 2) => n.toFixed(d).replace('.', ',');
  $('#raterProfile').innerHTML = [
    st('Note moyenne', rated.length ? comma(avg(rated)) + ' ★' : '–'),
    st('Note la plus fréquente', rated.length ? stars(countBy(rated, r => r)[0][0]) : '–'),
    st('Écart avec le public', md == null ? '–' : `${md > 0 ? '+' : '−'}${comma(Math.abs(md))} ★ ${md > .15 ? '(généreux)' : md < -.15 ? '(exigeant)' : '(aligné)'}`),
    st('Dispersion de tes notes', sd == null ? '–' : comma(sd) + ' ★'),
    st('Films notés', `${fmt(rated.length)} / ${fmt(films.length)}`),
    st('Notes ≥ 4 ★', rated.length ? Math.round(100 * rated.filter(r => r >= 4).length / rated.length) + ' %' : '–'),
  ].join('');

  const five = films.filter(f => f.r === 5);
  $('#fiveSub').textContent = five.length ? `${five.length} film${five.length > 1 ? 's' : ''}` : 'Aucun 5 étoiles sur cette période';
  $('#fiveList').innerHTML = five.slice(0, 24).map(f => `<a href="https://letterboxd.com/film/${esc(f.slug || '')}/" target="_blank" rel="noopener" data-tip="${esc(f.name)} (${f.year || ''})">${poster(f.m)}</a>`).join('');

  // moyenne dans le temps
  const byYear = S.year === 'all';
  const g = new Map();
  for (const e of entries) if (e.rating) { const k = byYear ? e.watchedDate.slice(0, 4) : e.watchedDate.slice(5, 7); (g.get(k) || g.set(k, []).get(k)).push(e.rating); }
  const ks = [...g.keys()].sort();
  mount('cAvgTime', ks.length > 1 ? {
    type: 'line',
    data: { labels: ks.map(k => byYear ? k : MONTHS[+k - 1]), datasets: [{ data: ks.map(k => +avg(g.get(k)).toFixed(2)), borderColor: SER(6), borderWidth: 2, pointRadius: 4, pointBackgroundColor: SER(6), pointBorderColor: css('--surface-1'), pointBorderWidth: 2, pointHoverRadius: 7, tension: .25 }] },
    options: { interaction: { mode: 'index', intersect: false }, plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => `${String(c.raw).replace('.', ',')} ★ de moyenne (${g.get(ks[c.dataIndex]).length} notes)` } } }, scales: { x: noGrid(), y: axis({ min: 0, max: 5, ticks: { stepSize: 1, padding: 8 } }) } },
  } : null, 'Pas assez de notes datées.');

  const dec = new Map();
  for (const f of films) if (f.r && f.year) { const d = Math.floor(f.year / 10) * 10; (dec.get(d) || dec.set(d, []).get(d)).push(f.r); }
  const dk = [...dec.keys()].sort();
  mount('cAvgDecade', dk.length ? barCfg(dk.map(d => d + 's'), dk.map(d => +avg(dec.get(d)).toFixed(2)), { color: SER(6), max: 5, tip: c => `${String(c.raw).replace('.', ',')} ★ (${dec.get(dk[c.dataIndex]).length} films)` }) : null);
}

/* ===== Genres ===== */
function genres({ films, entries }) {
  const withMeta = films.filter(f => f.m);
  const top = (list, n) => list.slice(0, n);
  const g = countBy(withMeta, f => f.m.genres);
  mount('cGenres', g.length ? barCfg(g.map(x => x[0]), g.map(x => x[1]), { horizontal: true, tip: c => `${c.raw} films` }) : null, NEEDS_META);

  const ga = g.map(([name]) => { const rs = withMeta.filter(f => f.r && f.m.genres.includes(name)).map(f => f.r); return [name, rs.length >= 3 ? avg(rs) : null, rs.length]; }).filter(x => x[1] != null).sort((a, b) => b[1] - a[1]);
  mount('cGenreAvg', ga.length ? barCfg(ga.map(x => x[0]), ga.map(x => +x[1].toFixed(2)), { horizontal: true, color: SER(6), max: 5, tip: c => `${String(c.raw).replace('.', ',')} ★ sur ${ga[c.dataIndex][2]} films` }) : null, withMeta.length ? 'Pas assez de films notés.' : NEEDS_META);

  const th = top(countBy(withMeta, f => f.m.themes), 18);
  mount('cThemes', th.length ? barCfg(th.map(x => x[0].length > 34 ? x[0].slice(0, 32) + '…' : x[0]), th.map(x => x[1]), { horizontal: true, color: SER(3), tip: c => [th[c.dataIndex][0], `${c.raw} films`] }) : null, NEEDS_META);

  // évolution (100 %)
  const byYear = S.year === 'all';
  const ents = entries.filter(e => e.f.m);
  const pk = e => byYear ? e.watchedDate.slice(0, 4) : e.watchedDate.slice(5, 7);
  const periods = [...new Set(ents.map(pk))].sort();
  const top6 = g.slice(0, 6).map(x => x[0]);
  if (periods.length < 2 || !top6.length) return mount('cGenreEvo', null, withMeta.length ? 'Il faut au moins deux périodes avec des entrées de journal.' : NEEDS_META);
  const series = [...top6, 'Autres'].map((name, i) => {
    const data = periods.map(p => {
      const pe = ents.filter(e => pk(e) === p);
      const tot = pe.reduce((s, e) => s + Math.max(1, e.f.m.genres.length), 0);
      const n = name === 'Autres'
        ? pe.reduce((s, e) => s + (e.f.m.genres.length ? e.f.m.genres.filter(x => !top6.includes(x)).length : 1), 0)
        : pe.filter(e => e.f.m.genres.includes(name)).length;
      return tot ? +(100 * n / tot).toFixed(1) : 0;
    });
    return { label: name, data, backgroundColor: name === 'Autres' ? css('--other') : SER(i + 1), borderColor: css('--surface-1'), borderWidth: { top: 2 }, borderSkipped: false, maxBarThickness: 56 };
  });
  mount('cGenreEvo', {
    type: 'bar',
    data: { labels: periods.map(p => byYear ? p : MONTHS[+p - 1]), datasets: series },
    options: { plugins: { legend: { position: 'right' }, tooltip: { displayColors: true, mode: 'index', callbacks: { label: c => `${c.dataset.label} : ${String(c.raw).replace('.', ',')} %` } } },
      scales: { x: noGrid({ stacked: true }), y: axis({ stacked: true, max: 100, ticks: { callback: v => v + ' %', padding: 8 } }) } },
  });
}

/* ===== Personnes ===== */
function people({ films }) {
  const withMeta = films.filter(f => f.m);
  const d = countBy(withMeta, f => f.m.directors).slice(0, 15);
  const avgFor = (name, field) => { const rs = withMeta.filter(f => f.r && f.m[field].includes(name)).map(f => f.r); return rs.length ? ` · ${avg(rs).toFixed(1).replace('.', ',')} ★ en moyenne` : ''; };
  mount('cDirectors', d.length ? barCfg(d.map(x => x[0]), d.map(x => x[1]), { horizontal: true, color: SER(2), tip: c => `${c.raw} films${avgFor(d[c.dataIndex][0], 'directors')}` }) : null, NEEDS_META);
  const a = countBy(withMeta, f => f.m.actors).slice(0, 15);
  mount('cActors', a.length ? barCfg(a.map(x => x[0]), a.map(x => x[1]), { horizontal: true, color: SER(7), tip: c => `${c.raw} films${avgFor(a[c.dataIndex][0], 'actors')}` }) : null, NEEDS_META);
  const s = countBy(withMeta, f => f.m.studios).slice(0, 12);
  mount('cStudios', s.length ? barCfg(s.map(x => x[0].length > 22 ? x[0].slice(0, 20) + '…' : x[0]), s.map(x => x[1]), { color: SER(3), tip: c => [s[c.dataIndex][0], `${c.raw} films`] }) : null, NEEDS_META);
  if (S.charts.cStudios) { S.charts.cStudios.options.scales.x.ticks = { autoSkip: false, maxRotation: 40, minRotation: 30, padding: 4 }; S.charts.cStudios.update(); }

  const best = countBy(withMeta, f => f.m.directors).map(([n]) => { const fs = withMeta.filter(f => f.r && f.m.directors.includes(n)); return { n, c: fs.length, a: avg(fs.map(f => f.r)) }; }).filter(x => x.c >= 3).sort((x, y) => y.a - x.a || y.c - x.c).slice(0, 10);
  $('#topDirectors').innerHTML = best.length ? best.map((x, i) => `<div class="rk"><span class="i">${i + 1}</span><div><div>${esc(x.n)}</div><div class="d">${x.c} films notés</div></div><span class="v">${x.a.toFixed(2).replace('.', ',')} ★</span></div>`).join('') : `<div class="empty">${withMeta.length ? 'Aucun réalisateur avec 3 films notés.' : NEEDS_META}</div>`;

  const dirs = countBy(withMeta, f => f.m.directors), acts = countBy(withMeta, f => f.m.actors);
  const st = (a, b) => `<div class="st"><span>${a}</span><span>${b}</span></div>`;
  $('#peopleStats').innerHTML = withMeta.length ? [
    st('Réalisateurs différents', fmt(dirs.length)),
    st('Vus une seule fois', `${Math.round(100 * dirs.filter(x => x[1] === 1).length / (dirs.length || 1))} %`),
    st('Réalisateur fétiche', dirs[0] ? `${esc(dirs[0][0])} (${dirs[0][1]})` : '–'),
    st('Acteurs différents (têtes d’affiche)', fmt(acts.length)),
    st('Acteur le plus croisé', acts[0] ? `${esc(acts[0][0])} (${acts[0][1]})` : '–'),
  ].join('') : `<div class="empty">${NEEDS_META}</div>`;

  // fiche : un clic sur une barre ou un nom ouvre la filmographie
  const clickable = (id, list, type) => {
    const c = S.charts[id]; if (!c) return;
    c.options.onClick = (e, els) => { if (els[0]) openPerson(type, list[els[0].index][0]); };
    c.options.onHover = (e, els) => { e.native.target.style.cursor = els.length ? 'pointer' : ''; };
    c.update('none');
  };
  clickable('cDirectors', d, 'director'); clickable('cActors', a, 'actor');
  document.querySelectorAll('#topDirectors .rk').forEach((el, i) => { el.dataset.person = 'director'; el.dataset.name = best[i].n; el.style.cursor = 'pointer'; });
  PS.index = peopleIndex();
  $('#personList').innerHTML = [...PS.index.values()].sort((x, y) => y.n - x.n).slice(0, 600)
    .map(o => `<option value="${esc(personLabel(o))}"></option>`).join('');
}

/* ===== Fiche cinéaste / acteur ===== */
const PS = { index: new Map(), data: null, all: false };
const ROLE = { director: 'réalisateur', actor: 'acteur' };
const personLabel = o => `${o.name} · ${ROLE[o.type]}`;
const slugify = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// toutes les personnes de tes films vus, avec leur adresse Letterboxd quand la fiche du film la donne
function peopleIndex() {
  const idx = new Map();
  for (const f of Object.values(S.lib.films)) {
    const m = f.watched && f.slug && S.meta[f.slug]; if (!m) continue;
    const add = (type, name, links) => {
      const k = type + '|' + name;
      const o = idx.get(k) || idx.set(k, { type, name, slug: null, n: 0 }).get(k);
      o.n++; o.slug ||= links?.find(x => x.name === name)?.slug || null;
    };
    for (const n of m.directors || []) add('director', n, m.directorLinks);
    for (const n of m.actors || []) add('actor', n, m.actorLinks);
  }
  return idx;
}

async function openPerson(type, name) {
  const o = PS.index.get(type + '|' + name);
  const slug = o?.slug || slugify(name);
  const out = $('#personOut');
  $('#personInput').value = type === 'auto' ? name : personLabel({ type, name });
  $('#personCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
  out.innerHTML = `<div class="empty">Recherche des films de ${esc(name)}… (jusqu'à une minute la première fois)</div>`;
  try { PS.data = { ...(await api(`person?type=${type}&slug=${encodeURIComponent(slug)}&name=${encodeURIComponent(name)}`)), fallbackName: name }; }
  catch (e) { out.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
  PS.all = false;
  renderPerson();
}

function renderPerson() {
  const P = PS.data, { seen, wl } = wheelLibrary();
  RS.model ||= fitModel();
  const films = P.films.map(f => ({ ...f, m: P.meta[f.slug] }));
  const seenL = films.filter(f => seen.has(f.slug)).sort((a, b) => (seen.get(b.slug) ?? -1) - (seen.get(a.slug) ?? -1));
  const todo = films.filter(f => !seen.has(f.slug)).map(f => {
    const rated = f.m?.avgRating != null;
    return { ...f, rated, p: rated && RS.model ? predict(RS.model, f.m).p : null, wl: wl.has(f.slug) };
  }).sort((a, b) => (b.rated - a.rated) || ((b.p ?? b.m?.avgRating ?? 0) - (a.p ?? a.m?.avgRating ?? 0)) || ((b.year || 0) - (a.year || 0)));
  const rs = seenL.map(f => seen.get(f.slug)).filter(r => r != null);
  const year = new Date().getFullYear();
  const tile = (f, sub) => `<a class="pf" href="https://letterboxd.com/film/${esc(f.slug)}/" target="_blank" rel="noopener">${poster(f.m)}<div class="t">${esc(f.m?.title || f.name)}<span>${f.year || ''}</span></div><div class="s">${sub}</div></a>`;
  const wlTag = f => f.wl ? ' · <i class="wl">watchlist</i>' : '';
  const todoSub = f => f.p != null ? `<b data-tip="Prédiction d'après tes notes (onglet Pour toi)">≈ ${comma(f.p, 1)} ★ pour toi</b>${wlTag(f)}`
    : f.rated ? `public ${comma(f.m.avgRating, 1)} ★${wlTag(f)}`
    : !f.m ? 'fiche non chargée' : !f.year || f.year >= year ? 'à venir' : 'pas encore noté';
  const shown = PS.all ? todo : todo.slice(0, 18);
  const name = P.name || P.fallbackName;
  const pl = n => n > 1 ? 's' : '';
  $('#personOut').innerHTML = `
    <div class="ph-head">
      <h2>${esc(name)}</h2>
      <div class="sub">${ROLE[P.type]} · <b>${seenL.length}</b> film${pl(seenL.length)} vu${pl(seenL.length)} sur ${films.length}${rs.length ? ` · ta moyenne ${comma(avg(rs), 1)} ★` : ''} · <a href="https://letterboxd.com/${P.type}/${esc(P.slug)}/" target="_blank" rel="noopener">Voir sur Letterboxd</a></div>
      <div class="pbar"><i style="width:${films.length ? Math.round(100 * seenL.length / films.length) : 0}%"></i></div>
    </div>
    ${todo.length ? `<h4>Il te reste ${todo.length} film${pl(todo.length)} à voir${RS.model ? ', du plus prometteur au moins prometteur' : ''}</h4>
      <div class="pgrid">${shown.map(f => tile(f, todoSub(f))).join('')}</div>
      ${todo.length > shown.length ? `<button class="btn ghost" data-person-all>Afficher tout (${todo.length - shown.length} de plus)</button>` : ''}`
      : `<h4>Tu as tout vu 🎉</h4>`}
    ${seenL.length ? `<h4>Déjà vus</h4><div class="pgrid">${seenL.map(f => tile(f, seen.get(f.slug) != null ? `<span class="mine">${stars(seen.get(f.slug))}</span>` : 'vu')).join('')}</div>` : ''}`;
}

/* ===== Monde & époques ===== */
function world({ films }) {
  worldMap(films);
  const withMeta = films.filter(f => f.m);
  const c = countBy(withMeta, f => f.m.countries).slice(0, 18);
  mount('cCountries', c.length ? barCfg(c.map(x => x[0]), c.map(x => x[1]), { horizontal: true, color: SER(3), tip: x => `${x.raw} films` }) : null, NEEDS_META);
  const l = countBy(withMeta, f => f.m.language).slice(0, 18);
  mount('cLanguages', l.length ? barCfg(l.map(x => x[0]), l.map(x => x[1]), { horizontal: true, color: SER(7), tip: x => `${x.raw} films` }) : null, NEEDS_META);

  const dec = countBy(films.filter(f => f.year), f => Math.floor(f.year / 10) * 10).sort((a, b) => a[0] - b[0]);
  mount('cDecades', dec.length ? barCfg(dec.map(x => x[0] + 's'), dec.map(x => x[1]), { tip: x => `${x.raw} films` }) : null);

  const rts = withMeta.map(f => f.m.runtime).filter(Boolean);
  const bins = [['< 80', 0, 79], ['80–89', 80, 89], ['90–99', 90, 99], ['100–109', 100, 109], ['110–119', 110, 119], ['120–139', 120, 139], ['140–159', 140, 159], ['160–179', 160, 179], ['180+', 180, 9999]];
  mount('cRuntime', rts.length ? barCfg(bins.map(b => b[0] + ' min'), bins.map(([, a, b]) => rts.filter(r => r >= a && r <= b).length), { color: SER(4), tip: x => `${x.raw} films` }) : null, NEEDS_META);

  const fr = withMeta.filter(f => f.m.countries.includes('France')).length;
  const en = withMeta.filter(f => f.m.language === 'English').length;
  const st = (a, b) => `<div class="st"><span>${a}</span><span>${b}</span></div>`;
  const pct = n => withMeta.length ? Math.round(100 * n / withMeta.length) + ' %' : '–';
  $('#worldStats').innerHTML = withMeta.length ? [
    st('Pays différents', fmt(countBy(withMeta, f => f.m.countries).length)),
    st('Langues différentes', fmt(countBy(withMeta, f => f.m.language).length)),
    st('Films français', pct(fr)),
    st('Films en anglais', pct(en)),
    st('Hors anglais', pct(withMeta.filter(f => f.m.language && f.m.language !== 'English').length)),
    st('Durée moyenne', rts.length ? `${Math.round(avg(rts))} min` : '–'),
    st('Année de sortie moyenne', films.some(f => f.year) ? String(Math.round(avg(films.filter(f => f.year).map(f => f.year)))) : '–'),
  ].join('') : `<div class="empty">${NEEDS_META}</div>`;

  const out = [];
  const byRt = withMeta.filter(f => f.m.runtime).sort((a, b) => b.m.runtime - a.m.runtime);
  if (byRt[0]) out.push(hl('Le plus long', byRt[0], `${byRt[0].m.runtime} min`));
  if (byRt.at(-1)) out.push(hl('Le plus court', byRt.at(-1), `${byRt.at(-1).m.runtime} min`));
  const byPop = withMeta.filter(f => f.m.ratingCount).sort((a, b) => a.m.ratingCount - b.m.ratingCount);
  if (byPop[0]) out.push(hl('Le plus confidentiel', byPop[0], `${fmt(byPop[0].m.ratingCount)} notes sur Letterboxd`));
  if (byPop.at(-1)) out.push(hl('Le plus populaire', byPop.at(-1), `${fmt(byPop.at(-1).m.ratingCount)} notes sur Letterboxd`));
  const byAvg = withMeta.filter(f => f.m.avgRating).sort((a, b) => b.m.avgRating - a.m.avgRating);
  if (byAvg[0]) out.push(hl('Le mieux noté par le public', byAvg[0], `${byAvg[0].m.avgRating.toFixed(2).replace('.', ',')} ★`));
  if (byAvg.at(-1)) out.push(hl('Le moins bien noté par le public', byAvg.at(-1), `${byAvg.at(-1).m.avgRating.toFixed(2).replace('.', ',')} ★`));
  const newest = films.filter(f => f.year).sort((a, b) => b.year - a.year)[0];
  if (newest) out.push(hl('Le plus récent', newest, String(newest.year)));
  $('#extremes').innerHTML = out.join('') || `<div class="empty">${NEEDS_META}</div>`;
}

/* ===== Journal ===== */
function diary({ entries }) {
  const q = $('#diarySearch').value.trim().toLowerCase();
  const list = entries.slice().reverse().filter(e => !q || [e.f.name, e.f.year, ...(e.f.m?.directors || []), ...e.tags, ...(e.f.m?.genres || [])].join(' ').toLowerCase().includes(q));
  $('#diaryCount').textContent = `· ${fmt(list.length)} entrée${list.length > 1 ? 's' : ''}`;
  $('#diaryBody').innerHTML = list.slice(0, 500).map(e => {
    const m = e.f.m;
    return `<tr>
      <td>${poster(m)}</td>
      <td class="when">${dFR(e.watchedDate)}</td>
      <td><a href="https://letterboxd.com/film/${esc(e.f.slug || '')}/" target="_blank" rel="noopener" style="color:inherit;text-decoration:none"><b>${esc(e.f.name)}</b></a><span class="y">${e.f.year || ''}</span>${e.review ? `<div class="rev" title="${esc(e.review)}">“${esc(e.review)}”</div>` : ''}</td>
      <td class="muted">${esc((m?.directors || []).join(', '))}</td>
      <td class="stars">${stars(e.rating)}</td>
      <td class="muted">${m?.avgRating ? m.avgRating.toFixed(1).replace('.', ',') : ''}</td>
      <td class="flags">${e.rewatch ? '<span title="Revisionnage">↻</span> ' : ''}${e.liked || e.f.liked ? '<span title="Aimé" style="color:var(--lb-orange)">♥</span>' : ''}</td>
    </tr>`;
  }).join('') + (list.length > 500 ? `<tr><td colspan="7" class="muted" style="text-align:center;padding:14px">… ${fmt(list.length - 500)} entrées de plus, affine ta recherche.</td></tr>` : '');
}

/* ===== Pour toi : modèle de goût & recommandations ===== */
const GROUPS = {
  d: { w: 1, label: 'Réalisation' }, g: { w: .6, label: 'Genre' }, t: { w: .5, label: 'Thème' },
  a: { w: .4, label: 'Casting' }, c: { w: .35, label: 'Pays' }, l: { w: .3, label: 'Langue' }, e: { w: .3, label: 'Époque' },
};
const SHRINK = 3; // un trait vu sur peu de films pèse peu
const featsOf = m => ({
  d: m.directors || [], g: m.genres || [], t: m.themes || [], a: (m.actors || []).slice(0, 6),
  c: m.countries || [], l: m.language ? [m.language] : [], e: m.year ? [Math.floor(m.year / 10) * 10 + 's'] : [],
});
const comma = (n, d = 1) => n.toFixed(d).replace('.', ',');
const fmtK = n => n >= 1e6 ? comma(n / 1e6, 1) + ' M' : n >= 1e4 ? Math.round(n / 1e3) + ' k' : fmt(n);
const signed =(n, d = 1) => (n >= 0 ? '+' : '−') + comma(Math.abs(n), d);

function ratedRows() {
  const last = {};
  for (const e of S.lib.diary) if (e.rating) last[e.key] = e.rating;
  const adj = duelAdjust();
  return Object.values(S.lib.films)
    .filter(f => f.watched && f.slug && S.meta[f.slug])
    .map(f => ({ f, m: S.meta[f.slug], r: f.rating ?? last[f.key] ?? null }))
    .filter(x => x.r)
    .map(x => { const d = adj[x.f.key]; return d ? { ...x, r: x.r + d } : x; }); // affiné par les duels
}

function trainModel(rows) {
  const mean = avg(rows.map(x => x.r));
  const wp = rows.filter(x => x.m.avgRating);
  const pubMean = wp.length ? avg(wp.map(x => x.m.avgRating)) : 3.5;
  let beta = .6;
  if (wp.length >= 10) {
    const mr = avg(wp.map(x => x.r));
    const cov = avg(wp.map(x => (x.m.avgRating - pubMean) * (x.r - mr)));
    const v = avg(wp.map(x => (x.m.avgRating - pubMean) ** 2));
    if (v > 0) beta = Math.min(1.3, Math.max(0, cov / v));
  }
  const base = m => mean + beta * ((m.avgRating ?? pubMean) - pubMean);
  const stats = Object.fromEntries(Object.keys(GROUPS).map(g => [g, new Map()]));
  for (const x of rows) {
    const res = x.r - base(x.m), fs = featsOf(x.m);
    for (const g in GROUPS) for (const f of fs[g]) {
      const st = stats[g].get(f) || stats[g].set(f, { s: 0, n: 0, sr: 0 }).get(f);
      st.s += res; st.n++; st.sr += x.r;
    }
  }
  return { mean, pubMean, beta, base, stats, lambda: 1, n: rows.length };
}

function predict(model, m) {
  const b = model.base(m), fs = featsOf(m), contrib = [];
  let adj = 0;
  for (const g in GROUPS) {
    const vals = fs[g].map(f => { const st = model.stats[g].get(f); return st ? { f, v: st.s / (st.n + SHRINK), st } : null; }).filter(Boolean);
    if (!vals.length) continue;
    adj += GROUPS[g].w * avg(vals.map(x => x.v));
    for (const x of vals) contrib.push({ g, f: x.f, c: model.lambda * GROUPS[g].w * x.v / vals.length, st: x.st });
  }
  return { p: Math.min(5, Math.max(.5, b + model.lambda * adj)), base: b, contrib: contrib.sort((a, b) => b.c - a.c) };
}

// validation croisée en 5 blocs : choisit la force de personnalisation et mesure l'erreur réelle
function fitModel() {
  const rows = ratedRows();
  if (rows.length < 5) return null;
  const lambdas = [0, .5, 1, 1.5, 2, 2.5];
  const err = Object.fromEntries(lambdas.map(l => [l, 0]));
  let errMean = 0;
  const K = Math.min(5, rows.length);
  for (let k = 0; k < K; k++) {
    const train = rows.filter((_, i) => i % K !== k), test = rows.filter((_, i) => i % K === k);
    const mdl = trainModel(train);
    for (const l of lambdas) { mdl.lambda = l; for (const x of test) err[l] += Math.abs(predict(mdl, x.m).p - x.r); }
    for (const x of test) errMean += Math.abs(mdl.mean - x.r);
  }
  const best = lambdas.reduce((a, b) => err[b] < err[a] ? b : a);
  const model = trainModel(rows);
  model.lambda = best;
  model.mae = err[best] / rows.length;
  model.maePublic = err[0] / rows.length;
  model.maeMean = errMean / rows.length;
  return model;
}

const hiddenSet = () => new Set(JSON.parse(localStorage.getItem('lbx-hidden') || '[]'));
const RS = { src: 'all', limit: 48, model: null, list: [] };

function reco() {
  const R = S.reco || { candidates: [] };
  const st = S.recoStatus || {};
  $('#recoBtn').textContent = R.builtAt ? '↻ Actualiser les propositions' : 'Trouver des films pour moi';
  $('#recoBtn').disabled = !!st.running;
  $('#recoState').textContent = R.builtAt ? `Dernière recherche le ${new Date(R.builtAt).toLocaleDateString('fr-FR')} · ${fmt(R.candidates.length)} films analysés` : '';

  const model = RS.model = fitModel();
  const ms = (a, b) => `<div class="mini"><div class="v">${b}</div><div class="l">${a}</div></div>`;
  if (!model) {
    $('#modelStats').innerHTML = `<div class="empty">Il faut au moins 5 films notés (et leurs fiches récupérées).</div>`;
    $('#tasteProfile').innerHTML = ''; $('#recoGrid').innerHTML = ''; return;
  }
  const gain = model.maePublic - model.mae;
  $('#modelStats').innerHTML = [
    ms('films notés appris', fmt(model.n)),
    ms('erreur moyenne de prédiction*', `± ${comma(model.mae, 2)} ★`),
    ms('avec la seule note du public', `± ${comma(model.maePublic, 2)} ★`),
    ms('gain de la personnalisation', gain > 0.005 ? `${Math.round(100 * gain / model.maePublic)} %` : 'faible'),
    ms('tu suis l’avis du public à', `${Math.round(Math.min(1, model.beta) * 100)} %`),
  ].join('') + `<p class="sub" style="flex-basis:100%;margin:0">* Mesurée honnêtement : chaque note est prédite sans que le modèle l’ait vue.${model.n < 150 ? ' Plus tu notes de films, plus la personnalisation devient précise.' : ''}</p>`;

  // profil de goût
  const feats = [];
  for (const g in GROUPS) for (const [f, s] of model.stats[g]) if (s.n >= 3) feats.push({ g, f, v: s.s / (s.n + SHRINK), n: s.n, avg: s.sr / s.n });
  const pos = feats.filter(x => x.v > 0.03).sort((a, b) => b.v - a.v).slice(0, 10);
  const neg = feats.filter(x => x.v < -0.03).sort((a, b) => a.v - b.v).slice(0, 10);
  const mx = Math.max(.1, ...feats.map(x => Math.abs(x.v)));
  const tf = (x, col) => `<div class="tf" data-tip="${esc(GROUPS[x.g].label)} · ${x.n} films notés · ta moyenne ${comma(x.avg, 2)} ★"><span class="nm">${esc(x.f)}<small>${GROUPS[x.g].label}</small></span><span class="track"><span class="fill" style="width:${100 * Math.abs(x.v) / mx}%;background:${col}"></span></span><span class="v">${signed(x.v, 2)}</span></div>`;
  $('#tasteProfile').innerHTML = feats.length
    ? `<div><h4>Ce qui te plaît plus que prévu</h4>${pos.map(x => tf(x, SER(1))).join('') || '<span class="muted">Rien de marquant pour l’instant.</span>'}</div>
       <div><h4>Ce qui te plaît moins que prévu</h4>${neg.map(x => tf(x, SER(8))).join('') || '<span class="muted">Rien de marquant pour l’instant.</span>'}</div>`
    : '<div class="empty">Pas encore assez de films notés par trait.</div>';

  // candidats notés par le modèle
  const watchedSlugs = new Set(Object.values(S.lib.films).filter(f => f.watched).map(f => f.slug));
  const hidden = hiddenSet();
  RS.list = R.candidates
    .map(c => ({ ...c, m: S.meta[c.slug] }))
    .filter(c => c.m && c.m.avgRating && !watchedSlugs.has(c.slug) && !hidden.has(c.slug))
    .map(c => ({ ...c, pr: predict(model, c.m), wl: c.sources.some(s => s.type === 'watchlist') }));

  const gSel = $('#fGenre'), dSel = $('#fDecade'), gv = gSel.value, dv = dSel.value;
  gSel.innerHTML = '<option value="">Tous les genres</option>' + countBy(RS.list, c => c.m.genres).map(([g, n]) => `<option value="${esc(g)}">${esc(g)} (${n})</option>`).join('');
  dSel.innerHTML = '<option value="">Toutes les époques</option>' + countBy(RS.list.filter(c => c.m.year), c => Math.floor(c.m.year / 10) * 10).sort((a, b) => b[0] - a[0]).map(([d, n]) => `<option value="${d}">Années ${d} (${n})</option>`).join('');
  gSel.value = gv; dSel.value = dv;
  if (hidden.size) $('#recoState').innerHTML += ` · <a href="#" id="unhide">réafficher ${hidden.size} film${hidden.size > 1 ? 's' : ''} écarté${hidden.size > 1 ? 's' : ''}</a>`;
  RS.limit = 48;
  recoGrid();
}

function reasons(c) {
  const out = [], m = c.m;
  const sims = c.sources.filter(s => s.type === 'similar').sort((a, b) => b.rating - a.rating);
  if (sims.length) out.push(`Proche de ${sims.slice(0, 2).map(s => `<b>${esc(s.name)}</b> (${stars(s.rating)})`).join(' et ')}${sims.length > 2 ? ` et ${sims.length - 2} autre${sims.length > 3 ? 's' : ''}` : ''}`);
  const dir = c.sources.find(s => s.type === 'director');
  if (dir) out.push(`De <b>${esc(dir.name)}</b>, que tu notes ${comma(dir.avg, 1)} ★ en moyenne (${dir.n} films)`);
  for (const x of c.pr.contrib) {
    if (out.length >= 3 || x.c < 0.04) break;
    if (x.g === 'd' && dir) continue;
    const txt = {
      d: `Réalisé par <b>${esc(x.f)}</b>, que tu notes ${comma(x.st.sr / x.st.n, 1)} ★ en moyenne`,
      g: `Tu apprécies le genre <b>${esc(x.f)}</b>`,
      t: `Thème qui te réussit : <b>${esc(x.f)}</b>`,
      a: `Avec <b>${esc(x.f)}</b>, que tu notes bien`,
      c: `Le cinéma de ce pays te plaît : <b>${esc(x.f)}</b>`,
      l: `Tu notes bien les films en <b>${esc(x.f)}</b>`,
      e: `Tu aimes les films des <b>${esc(x.f)}</b>`,
    }[x.g];
    out.push(txt);
  }
  if (out.length < 3 && m.avgRating >= 4) out.push(`Très bien noté par le public (${comma(m.avgRating, 2)} ★)`);
  const worst = c.pr.contrib.at(-1);
  if (worst && worst.c < -0.08) {
    const what = { d: 'les films de', a: 'les films avec', g: 'le genre', t: 'le thème', c: 'les films du pays :', l: 'les films en', e: 'les films des' }[worst.g];
    out.push(`<span style="color:var(--series-8)">Bémol :</span> tu notes souvent moins bien ${what} <b>${esc(worst.f)}</b>`);
  }
  return out;
}

function recoGrid() {
  const g = $('#fGenre').value, d = $('#fDecade').value, rt = +$('#fRuntime').value, sort = $('#fSort').value;
  let L = RS.list.filter(c =>
    (RS.src === 'all' || (RS.src === 'watchlist' ? c.wl : !c.wl)) &&
    (!g || c.m.genres.includes(g)) &&
    (!d || (c.m.year && Math.floor(c.m.year / 10) * 10 === +d)) &&
    (!rt || (c.m.runtime && c.m.runtime <= rt)));
  if (sort === 'gem') L = L.filter(c => (c.m.ratingCount || 0) < 30000);
  const key = { pred: c => c.pr.p + c.m.avgRating / 100, gem: c => c.pr.p, public: c => c.m.avgRating, recent: c => (c.m.year || 0) * 10 + c.pr.p }[sort];
  L.sort((a, b) => key(b) - key(a));
  if (!S.reco?.builtAt) { $('#recoGrid').innerHTML = `<div class="empty" style="grid-column:1/-1;padding:40px">Clique sur « Trouver des films pour moi » : l’appli va explorer Letterboxd à partir de tes films préférés (1 à 3 minutes la première fois).</div>`; $('#recoMore').innerHTML = ''; return; }
  $('#recoGrid').innerHTML = L.slice(0, RS.limit).map(c => {
    const m = c.m;
    return `<div class="rc">
      <a href="https://letterboxd.com/film/${esc(c.slug)}/" target="_blank" rel="noopener">${poster(m)}</a>
      <div style="min-width:0">
        <div class="tt"><a href="https://letterboxd.com/film/${esc(c.slug)}/" target="_blank" rel="noopener">${esc(m.title)}</a><span>${m.year || ''}</span>${c.wl ? '<i class="wl">watchlist</i>' : ''}</div>
        <div class="meta">${esc((m.directors || []).slice(0, 2).join(', '))}${m.runtime ? ` · ${m.runtime} min` : ''}${m.genres?.length ? ' · ' + esc(m.genres.slice(0, 2).join(', ')) : ''}</div>
        <div class="scores"><span class="pred" data-tip="Note que tu mettrais probablement (± ${comma(RS.model.mae, 1)})">${comma(c.pr.p, 1)}<small>★ pour toi</small></span><span class="pub">public ${comma(m.avgRating, 2)} ★ · ${fmtK(m.ratingCount || 0)} notes</span></div>
        <ul>${reasons(c).map(r => `<li>${r}</li>`).join('')}</ul>
      </div>
      <button class="hide" data-hide="${esc(c.slug)}" data-tip="Pas pour moi : ne plus proposer">✕</button>
    </div>`;
  }).join('') || '<div class="empty" style="grid-column:1/-1">Aucun film ne correspond à ces filtres.</div>';
  $('#recoMore').innerHTML = L.length > RS.limit ? `<button class="btn ghost" id="moreBtn">Afficher plus (${fmt(L.length - RS.limit)} restants)</button>` : '';
}

let recoPoll = null;
function pollReco() {
  if (recoPoll) return;
  $('#recoProg').hidden = false; $('#recoBtn').disabled = true;
  recoPoll = setInterval(async () => {
    const st = await api('status').catch(() => null);
    if (!st) return;
    const r = st.reco;
    $('#recoFill').style.width = (r.total ? 100 * r.done / r.total : 5) + '%';
    $('#recoText').textContent = r.phase ? `${r.phase} : ${r.done} / ${r.total}` : 'Préparation…';
    if (!r.running) {
      clearInterval(recoPoll); recoPoll = null; $('#recoProg').hidden = true;
      if (r.error) toast(r.error, true, 7000);
      await refresh();
    }
  }, 1000);
}

/* ===== Roue du Top 500 ===== */
const W = { top: null, list: [], rot: 0, spinning: false, img: null, n: 500, audio: null, lastTick: 0, idx: -1 };
const WHEEL_COLORS = ['#ff8000', '#00e054', '#40bcf4'];
function gradColor(t, k = 1) {
  const st = [[255, 128, 0], [0, 224, 84], [64, 188, 244], [255, 128, 0]]; // boucle pour raccorder début et fin
  const x = t * (st.length - 1), j = Math.min(st.length - 2, Math.floor(x)), u = x - j;
  const c = st[j].map((v, q) => Math.round((v + (st[j + 1][q] - v) * u) * k));
  return `rgb(${c})`;
}
const rnd = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
const TAU = Math.PI * 2;

async function wheel() {
  if (W.spinning) return;
  if (!W.top) {
    try { W.top = await api('top500'); }
    catch (e) { $('#wheelSub').textContent = e.message; return; }
  }
  buildWheel();
  renderHistory();
}

function wheelLibrary() {
  const seen = new Map(), last = {};
  for (const e of S.lib.diary) if (e.rating) last[e.key] = e.rating;
  for (const f of Object.values(S.lib.films)) if (f.watched && f.slug) seen.set(f.slug, f.rating ?? last[f.key] ?? null);
  const wl = new Set(S.lib.watchlist.flatMap(w => [w.slug, w.key]).filter(Boolean));
  return { seen, wl };
}

function buildWheel() {
  const { seen } = wheelLibrary();
  const unseen = $('#wheelUnseen').checked;
  W.list = W.top.films.filter(f => f.rank <= W.n && !(unseen && seen.has(f.slug)));
  const seenIn = W.top.films.filter(f => f.rank <= W.n && seen.has(f.slug)).length;
  $('#wheelSub').textContent = `${fmt(W.list.length)} films dans la roue · tu en as vu ${seenIn} sur ${W.n}` + (W.list.length ? '' : ' : bravo, tu as tout vu !');
  $('#spinBtn').disabled = $('#spinHub').disabled = !W.list.length;

  // pré-rendu de la roue (une image qu'on fait ensuite tourner)
  const cv = $('#wheel'), dpr = Math.max(1, devicePixelRatio || 1), S0 = 600 * dpr;
  cv.width = cv.height = S0;
  const img = document.createElement('canvas'); img.width = img.height = S0;
  const g = img.getContext('2d'), c = S0 / 2, R = c - 8 * dpr, n = W.list.length || 1, a = TAU / n;
  g.translate(c, c);
  // anneau extérieur
  g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fillStyle = '#0b0e11'; g.fill();
  const r1 = R - 26 * dpr;
  W.list.forEach((f, i) => {
    const s = -Math.PI / 2 + i * a;
    g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r1, s, s + a + (n > 150 ? 0.002 : 0)); g.closePath();
    // peu de parts : couleurs alternées ; beaucoup : dégradé continu orange → vert → bleu selon le rang
    g.fillStyle = n <= 150 ? WHEEL_COLORS[i % 3] : gradColor(i / (n - 1), i % 2 ? 0.88 : 1);
    g.fill();
    if (n <= 150) { g.strokeStyle = '#14181c'; g.lineWidth = 1.5 * dpr; g.stroke(); }
  });
  // titres sur les parts quand il y a de la place
  if (n <= 150) {
    g.fillStyle = '#0b0e11'; g.textBaseline = 'middle'; g.textAlign = 'right';
    const fs = Math.max(7, Math.min(13, 900 / n)) * dpr;
    g.font = `600 ${fs}px "Segoe UI", system-ui, sans-serif`;
    W.list.forEach((f, i) => {
      g.save(); g.rotate(-Math.PI / 2 + (i + .5) * a);
      let t = f.name; const max = r1 * 0.62;
      while (g.measureText(t).width > max && t.length > 3) t = t.slice(0, -2);
      if (t !== f.name) t = t.trimEnd() + '…';
      g.fillText(t, r1 - 8 * dpr, 0); g.restore();
    });
  }
  // rangs sur l'anneau
  const step = Math.max(1, Math.round(n / (n <= 100 ? 20 : 25)));
  g.fillStyle = '#95a3b1'; g.font = `600 ${10 * dpr}px "Segoe UI", system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  W.list.forEach((f, i) => {
    if (i % step) return;
    const ang = -Math.PI / 2 + (i + .5) * a;
    g.save(); g.rotate(ang); g.translate(R - 13 * dpr, 0); g.rotate(Math.PI / 2); g.fillText('#' + f.rank, 0, 0); g.restore();
  });
  // centre
  g.beginPath(); g.arc(0, 0, R * 0.29, 0, TAU); g.fillStyle = '#14181c'; g.fill();
  W.img = img;
  drawWheel();
}

function drawWheel() {
  const cv = $('#wheel'), ctx = cv.getContext('2d'), c = cv.width / 2;
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.save(); ctx.translate(c, c); ctx.rotate(W.rot); ctx.drawImage(W.img, -c, -c); ctx.restore();
}

const underPointer = () => { const n = W.list.length; return Math.floor((((-W.rot) % TAU + TAU) % TAU) / (TAU / n)) % n; };

function tick() {
  if (!$('#wheelSound').checked || !W.audio) return;
  const now = performance.now(); if (now - W.lastTick < 28) return; W.lastTick = now;
  const o = W.audio.createOscillator(), gn = W.audio.createGain();
  o.type = 'square'; o.frequency.value = 1400 + rnd() * 300;
  gn.gain.setValueAtTime(0.05, W.audio.currentTime); gn.gain.exponentialRampToValueAtTime(0.0001, W.audio.currentTime + 0.03);
  o.connect(gn).connect(W.audio.destination); o.start(); o.stop(W.audio.currentTime + 0.035);
}

function setTicker(f, final) {
  $('#ticker').innerHTML = `<span class="tk">#${f.rank}</span>${esc(f.name)} <span class="muted">${f.year || ''}</span>`;
  $('#ticker').style.color = final ? 'var(--lb-green)' : '';
}

async function spin() {
  if (W.spinning || !W.list.length) return;
  W.spinning = true;
  $('#spinBtn').disabled = $('#spinHub').disabled = true;
  if ($('#wheelSound').checked && !W.audio) { try { W.audio = new AudioContext(); } catch { } }
  const n = W.list.length, a = TAU / n;
  const i = Math.floor(rnd() * n), film = W.list[i];
  const info = api('film?slug=' + encodeURIComponent(film.slug)).catch(() => null); // on charge la fiche pendant que ça tourne
  const target = (i + 0.15 + 0.7 * rnd()) * a;
  const start = W.rot, turns = 6 + Math.floor(rnd() * 3);
  let end = -target;
  end += TAU * Math.ceil((start + turns * TAU - end) / TAU);
  const dur = 5600 + rnd() * 1400, t0 = performance.now();
  const ease = t => 1 - Math.pow(1 - t, 4);
  await new Promise(done => {
    const frame = now => {
      const t = Math.min(1, (now - t0) / dur);
      W.rot = start + (end - start) * ease(t);
      drawWheel();
      const k = underPointer();
      if (k !== W.idx) { W.idx = k; setTicker(W.list[k]); tick(); }
      t < 1 ? requestAnimationFrame(frame) : done();
    };
    requestAnimationFrame(frame);
  });
  W.rot %= TAU;
  setTicker(film, true);
  showWheelResult(film, await info);
  const hist = JSON.parse(localStorage.getItem('lbx-wheel-hist') || '[]').filter(h => h.slug !== film.slug);
  hist.unshift({ slug: film.slug, rank: film.rank, name: film.name, year: film.year });
  localStorage.setItem('lbx-wheel-hist', JSON.stringify(hist.slice(0, 8)));
  renderHistory();
  W.spinning = false;
  $('#spinBtn').disabled = $('#spinHub').disabled = false;
}

function shortDesc(s) {
  if (!s) return 'Pas de résumé disponible pour ce film.';
  // coupe seulement entre deux phrases (ponctuation + espace + majuscule) : « U.S. prisons » reste entier
  const sents = s.split(/(?<=[.!?]["”’)]?)\s+(?=[A-Z0-9"“‘(À-Ý])/);
  let out = '';
  for (const x of sents) { if (out && (out + ' ' + x).length > 260) break; out += (out ? ' ' : '') + x; }
  if (out.length > 320) out = out.slice(0, 300).replace(/\s\S*$/, '') + '…';
  return out.trim();
}

function showWheelResult(f, m) {
  const { seen, wl } = wheelLibrary();
  const chips = [];
  if (seen.has(f.slug)) chips.push(`<span class="chip seen">✓ Déjà vu${seen.get(f.slug) ? ' · ' + stars(seen.get(f.slug)) : ''}</span>`);
  if (wl.has(f.slug) || wl.has(`${f.name.toLowerCase()}|${f.year || ''}`)) chips.push('<span class="chip wl">Dans ta watchlist</span>');
  if (m?.avgRating) chips.push(`<span class="chip">Public ${comma(m.avgRating, 2)} ★</span>`);
  if (m && !seen.has(f.slug)) {
    RS.model ||= fitModel();
    if (RS.model) chips.push(`<span class="chip" style="color:var(--lb-green)" data-tip="Prédiction d'après tes notes (onglet Pour toi)">Pour toi ≈ ${comma(predict(RS.model, m).p, 1)} ★</span>`);
  }
  const el = $('#wheelResult');
  el.hidden = false;
  el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  el.innerHTML = `
    <a href="https://letterboxd.com/film/${esc(f.slug)}/" target="_blank" rel="noopener">${poster(m)}</a>
    <div style="min-width:0">
      <div class="rank">N° ${f.rank} du Top 500</div>
      <h2>${esc(m?.title || f.name)}<span>${f.year || ''}</span></h2>
      <div class="meta">${m ? [m.directors?.length ? 'de ' + esc(m.directors.join(', ')) : '', m.runtime ? m.runtime + ' min' : '', esc((m.genres || []).slice(0, 3).join(', ')), esc((m.countries || [])[0] || '')].filter(Boolean).join(' · ') : 'Fiche indisponible pour le moment.'}</div>
      <p class="desc">${esc(shortDesc(m?.description))}</p>
      <div class="chips">${chips.join('')}</div>
      <div class="row"><a class="btn" href="https://letterboxd.com/film/${esc(f.slug)}/" target="_blank" rel="noopener">Voir sur Letterboxd</a><button class="btn ghost" data-respin>🎲 Relancer</button></div>
    </div>`;
}

function renderHistory() {
  const hist = JSON.parse(localStorage.getItem('lbx-wheel-hist') || '[]');
  $('#wheelHistCard').hidden = !hist.length;
  $('#wheelHist').innerHTML = hist.map(h => `<button data-hist="${esc(h.slug)}"><span class="r">#${h.rank}</span><span>${esc(h.name)}</span><span class="y">${h.year || ''}</span></button>`).join('');
}

/* ===== Quiz ===== */
// les 8 800 films connus livrés avec l'appli, et leurs acteurs (vendor/casts.json, tiré de Wikidata par tools/make-casts.mjs)
let catalogData = null;
const catalog = async () => catalogData ||= await fetch('vendor/casts.json').then(r => r.ok ? r.json() : null).catch(() => null);
const Q = { mode: 'poster', pool: 'all', level: '1', all: [], order: [], cursor: 0, qs: [], i: 0, run: 0, score: 0, streak: 0, results: [], t0: 0, raf: 0, answered: true, hint: false, cur: null, DUR: 20000, N: 10 };
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// « Image du film » se joue sans fin : une erreur permise, la deuxième termine la partie
const ERR_MAX = 1;
const endless = () => Q.mode === 'still';
const quizErrors = () => Q.results.filter(r => !r.ok).length;
const quizOver = () => endless() ? quizErrors() > ERR_MAX : Q.i >= Q.N - 1;
const quizKey = () => `${endless() ? 'still-inf' : Q.mode}-${Q.pool}${Q.pool === 'all' && Q.level !== '' ? '-' + Q.level : ''}`;
const QUIZ_LEVELS = { 0: 'parmi les 1 200 films les plus connus', 1: 'des films assez connus', 2: 'des films peu connus, pour les spécialistes', '': "des classiques aux plus rares" };
const quizBests = () => JSON.parse(localStorage.getItem('lbx-quiz-best') || '{}');

function quiz() {
  $('#quizRules').textContent = endless() ? "Partie sans fin, 4 propositions à chaque fois. Tu as droit à une seule erreur : à la deuxième, c'est perdu. Un temps écoulé compte comme une erreur." : `${Q.N} questions, 4 propositions à chaque fois.`;
  if (Q.mode === 'cast') $('#quizRules').textContent += ' Les acteurs apparaissent un par un, des seconds rôles à la tête d\'affiche.';
  $('#quizNote').textContent = Q.pool === 'pop' ? "Populaires : les films vus par plus d'un million de membres de Letterboxd, les bons comme les mauvais." : Q.pool === 'all' ? `Tous : tirés du grand catalogue de l'appli, ${QUIZ_LEVELS[Q.level]}.` : '';
  $('#quizLevelRow').hidden = Q.pool !== 'all';
  const b = quizBests()[quizKey()];
  $('#quizBest').textContent = b != null ? `Ton record dans ce mode : ${fmt(b)} points${endless() ? '' : ` sur ${Q.N * 100}`}.` : 'Pas encore de record dans ce mode.';
}

async function quizPool() {
  if (Q.pool === 'mine') {
    return Object.values(S.lib.films).filter(f => f.watched && f.slug).map(f => ({ slug: f.slug, name: f.name, year: f.year }));
  }
  if (Q.pool === 'all') {
    const cat = await catalog();
    if (!cat) throw new Error('Le catalogue de films ne se charge pas. Choisis un autre groupe de films.');
    Q.casts ||= new Map(cat.films.map(f => [f[0], f[4]]));
    Q.films ||= cat.films.map(([slug, name, year, , , level]) => ({ slug, name, year, level }));
    return Q.level === '' ? Q.films : Q.films.filter(f => f.level === +Q.level);
  }
  if (Q.pool === 'pop') return (Q.popular ||= await api('popular')).films;
  if (!W.top) W.top = await api('top500');
  return W.top.films.filter(f => f.rank <= +Q.pool);
}

const CAST_N = 6, CAST_EVERY = 3; // six noms, un toutes les trois secondes
const bigWords = s => new Set(String(s).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length >= 4 && !STOP.has(w)));
// avec les acteurs comme indice, un autre film de la même saga serait une réponse tout aussi juste
function sameCast(f, x, m) {
  const a = bigWords(f.name), b = bigWords(x.name);
  if ([...a].some(w => b.has(w))) return true;
  const shown = m.actors.slice(0, CAST_N), other = S.meta[x.slug]?.actors || (Q.casts?.get(x.slug) || []).map(i => catalogData.names[i]);
  return shown.filter(n => other.includes(n)).length >= 2;
}
function quizChoices(f, cast) {
  const others = shuffle(Q.all.filter(x => x.slug !== f.slug && x.name !== f.name && !(cast && sameCast(f, x, cast))));
  const near = others.filter(x => f.year && x.year && Math.abs(x.year - f.year) <= 8); // même époque : plus dur
  const pick = [];
  for (const x of [...near, ...others]) { if (pick.length === 3) break; if (!pick.some(p => p.name === x.name)) pick.push(x); }
  return shuffle([f, ...pick]);
}

// tire le prochain film exploitable (fiche avec affiche ou résumé) et précharge l'affiche
async function makeQ(k) {
  const kind = Q.mode === 'mix' ? ['poster', 'still', 'cast', 'desc'][Math.floor(rnd() * 4)] : Q.mode;
  for (let tries = 0; tries < 6; tries++) {
    if (endless() && Q.cursor >= Q.order.length) Q.order.push(...shuffle([...Q.all])); // tous les films sont passés : on remélange
    const film = Q.order[Q.cursor++];
    if (!film) return null;
    const m = await api('film?slug=' + encodeURIComponent(film.slug) + (kind === 'still' ? '&still=1' : '')).catch(() => null);
    if (!m || !m.poster || (kind === 'still' && !m.still) || (kind === 'cast' && !(m.actors?.length >= 4)) || (kind === 'desc' && !(m.description?.length > 40))) continue;
    const loaded = await new Promise(ok => { const im = new Image(); im.onload = () => ok(true); im.onerror = () => ok(false); im.src = kind === 'still' ? m.still : m.poster; setTimeout(ok, 6000, true); });
    if (kind === 'still' && !loaded) continue; // sans l'image, la question n'a pas de sens
    return { k, kind, film, m, choices: quizChoices(film, kind === 'cast' ? m : null) };
  }
  return null;
}
const ensureQ = k => { if ((endless() || k < Q.N) && !Q.qs[k]) Q.qs[k] = makeQ(k); };

const STOP = new Set(['the', 'and', 'for', 'with', 'from', 'les', 'des', 'une', 'aux', 'del', 'der', 'die', 'das', 'und', 'von', 'los', 'las']);
function maskTitle(text, q) {
  const words = new Set([q.m.title, q.film.name].filter(Boolean).join(' ').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length >= 3 && !STOP.has(w)));
  return text.split(/([\p{L}\p{N}]+)/u).map(t => words.has(t.toLowerCase()) ? `<span class="mask">${esc(t)}</span>` : esc(t)).join('');
}

async function startQuiz() {
  const btn = $('#quizStart'); btn.disabled = true; btn.textContent = 'Préparation…';
  try {
    Q.all = await quizPool();
    if (Q.all.length < 8) throw new Error('Pas assez de films pour un quiz (il en faut au moins 8).');
    Object.assign(Q, { order: shuffle([...Q.all]), cursor: 0, qs: [], i: 0, run: Q.run + 1, score: 0, streak: 0, results: [] });
    ensureQ(0); ensureQ(1);
    $('#quizSetup').hidden = true; $('#quizEnd').hidden = true; $('#quizGame').hidden = false;
    await showQ();
  } catch (e) { toast(e.message, true); }
  btn.disabled = false; btn.textContent = 'Commencer';
}

function quizScoreLine() {
  const err = quizErrors(), lives = endless() ? `<span class="lives" role="img" aria-label="${err ? 'Plus aucune erreur permise' : 'Une erreur permise'}">${'❤️'.repeat(Math.max(0, ERR_MAX + 1 - err))}${'🖤'.repeat(Math.min(ERR_MAX + 1, err))}</span>` : '';
  $('#qScore').innerHTML = `${lives}${fmt(Q.score)} pts${Q.streak >= 2 ? `<span class="streak">🔥 ${Q.streak} d'affilée</span>` : ''}`;
}

async function showQ() {
  cancelAnimationFrame(Q.raf);
  $('#qNum').textContent = endless() ? `Film n° ${Q.i + 1}` : `Question ${Q.i + 1} / ${Q.N}`;
  $('#qClue').innerHTML = '<div class="muted">Chargement du film…</div>';
  $('#qChoices').innerHTML = ''; $('#qNext').hidden = true; $('#qHint').hidden = true; $('#qHintText').textContent = '';
  $('#qTime').style.transform = 'scaleX(1)'; $('#qTime').style.background = '';
  quizScoreLine();
  ensureQ(Q.i);
  const run = Q.run, q = await Q.qs[Q.i];
  if (run !== Q.run) return; // partie quittée pendant le chargement
  ensureQ(Q.i + 1); ensureQ(Q.i + 2);
  if (!q) { if (endless()) toast('Plus aucune image disponible : vérifie ta connexion.', true); return endQuiz(); }
  Q.cur = q; Q.answered = false; Q.hint = false;
  $('#qClue').innerHTML = q.kind === 'poster'
    ? `<div class="qposter"><img id="qImg" src="${esc(q.m.poster)}" alt="" style="filter:blur(28px)"></div>`
    : q.kind === 'still' ? `<div class="qstill"><img src="${esc(q.m.still)}" alt="Image du film à deviner"></div>`
    : q.kind === 'cast' ? `<ol class="qcast">${q.m.actors.slice(0, CAST_N).reverse().map((n, i) => `<li class="${i ? '' : 'on'}">${esc(n)}</li>`).join('')}</ol>`
    : `<p class="qdesc">${maskTitle(shortDesc(q.m.description), q)}</p>`;
  $('#qChoices').innerHTML = q.choices.map((c, i) => `<button data-a="${i}"><kbd>${i + 1}</kbd><span>${esc(c.name)}</span><span class="y">${c.year || ''}</span></button>`).join('');
  $('#qHint').hidden = false; $('#qHint').disabled = !q.m.directors?.length;
  Q.t0 = performance.now();
  const img = $('#qImg'), bar = $('#qTime'), names = q.kind === 'cast' ? $$('.qcast li') : [];
  const frame = now => {
    if (Q.answered) return;
    const t = Math.min(1, (now - Q.t0) / Q.DUR);
    bar.style.transform = `scaleX(${1 - t})`;
    bar.style.background = t > .75 ? 'var(--lb-orange)' : '';
    if (img) img.style.filter = `blur(${(28 * Math.pow(1 - t, 1.6)).toFixed(1)}px)`; // l'affiche se précise avec le temps
    names.forEach((li, i) => li.classList.toggle('on', i * CAST_EVERY * 1000 <= now - Q.t0)); // du moins connu à la tête d'affiche
    if (t >= 1) return answer(-1);
    Q.raf = requestAnimationFrame(frame);
  };
  Q.raf = requestAnimationFrame(frame);
}

function answer(idx) {
  if (Q.answered || !Q.cur) return;
  Q.answered = true; cancelAnimationFrame(Q.raf);
  const q = Q.cur, t = Math.min(1, (performance.now() - Q.t0) / Q.DUR);
  const ok = idx >= 0 && q.choices[idx].slug === q.film.slug;
  const pts = ok ? Math.round((100 - 70 * t) * (Q.hint ? .5 : 1)) : 0;
  Q.score += pts; Q.streak = ok ? Q.streak + 1 : 0;
  Q.results.push({ film: q.film, m: q.m, ok, pts });
  $$('#qChoices button').forEach((b, i) => {
    b.disabled = true;
    const good = q.choices[i].slug === q.film.slug;
    b.classList.add(good ? 'ok' : i === idx ? 'ko' : 'dim');
  });
  const m = q.m, meta = [m.directors?.length ? 'de ' + m.directors.join(', ') : '', m.runtime ? m.runtime + ' min' : '', (m.genres || []).slice(0, 3).join(', ')].filter(Boolean).join(' · ');
  $('#qClue').innerHTML = `<div class="qreveal">${poster(m)}<div style="min-width:0">
    <div class="verdict ${ok ? 'ok' : 'ko'}">${ok ? `Bravo ! +${pts} points` : idx < 0 ? 'Temps écoulé !' : 'Raté !'}</div>
    <h2>${esc(m.title || q.film.name)}<span>${m.year || q.film.year || ''}</span></h2>
    <div class="muted">${esc(meta)}</div>
    ${!ok && endless() ? `<p class="qlife">${quizOver() ? "Deuxième erreur : c'est perdu." : 'Encore une erreur et c\'est perdu !'}</p>` : ''}
    ${q.kind !== 'desc' ? `<p>${esc(shortDesc(m.description))}</p>` : ''}
    <a href="https://letterboxd.com/film/${esc(q.film.slug)}/" target="_blank" rel="noopener">Voir sur Letterboxd ↗</a></div></div>`;
  $('#qHint').hidden = true; $('#qHintText').textContent = '';
  $('#qNext').hidden = false; $('#qNext').textContent = quizOver() ? 'Voir mon score →' : 'Question suivante →';
  quizScoreLine();
}

function nextQ() {
  if (!Q.answered) return;
  if (quizOver()) return endQuiz();
  Q.i++;
  showQ();
}

// « Quitter » : retour à l'écran de départ du jeu, sans finir la partie
function quitGame(game) {
  const record = (score, best, save) => { if (score > best) { save(); toast(`🏆 Nouveau record gardé : ${fmt(score)} !`); } }; // parties sans fin : le score obtenu compte
  if (game === 'quiz') {
    cancelAnimationFrame(Q.raf);
    const bests = quizBests(), key = quizKey();
    if (endless()) record(Q.score, bests[key] || 0, () => { bests[key] = Q.score; localStorage.setItem('lbx-quiz-best', JSON.stringify(bests)); });
    Object.assign(Q, { run: Q.run + 1, answered: true, cur: null });
    $('#quizGame').hidden = true; $('#quizSetup').hidden = false; quiz();
  }
  if (game === 'hilo') {
    record(HL.score, hiloBest(), () => localStorage.setItem('lbx-hilo-best', String(HL.score)));
    HL.on = false; HL.run++; hilo();
  }
  if (game === 'link') { LK.on = false; linkHome(); }
  if (game === 'duel') return showTab('overview'); // chaque duel est déjà enregistré
  const el = $(`[data-panel="${game}"]`); if (el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start' });
}

function endQuiz() {
  cancelAnimationFrame(Q.raf); Q.answered = true; Q.cur = null;
  const n = Q.results.length, good = Q.results.filter(r => r.ok).length, max = n * 100;
  const bests = quizBests(), key = quizKey(), prev = bests[key];
  const inf = endless(), record = (inf ? good > 0 : n === Q.N) && (prev == null || Q.score > prev);
  if (n) logActivity('quiz');
  if (record) { bests[key] = Q.score; localStorage.setItem('lbx-quiz-best', JSON.stringify(bests)); }
  const ratio = n ? good / n : 0;
  const verdict = inf ? (good >= 50 ? 'Légendaire.' : good >= 25 ? 'Impressionnant, rien ne t\'échappe.' : good >= 10 ? 'Très belle partie !' : good >= 4 ? 'Pas mal, tu peux aller plus loin.' : 'Ça pique… on la refait ?') : ratio === 1 ? 'Sans faute. Cinéphile confirmé·e.' : ratio >= .8 ? 'Très fort, tu connais tes classiques.' : ratio >= .5 ? 'Pas mal du tout !' : ratio >= .3 ? 'Il reste quelques classiques à découvrir…' : 'La roue du Top 500 a du boulot pour toi !';
  $('#quizGame').hidden = true;
  const el = $('#quizEnd'); el.hidden = false;
  el.innerHTML = `<div class="card qend">
    <h3>Partie terminée</h3>
    <div class="big">${inf ? `${fmt(good)}<small> film${good > 1 ? 's' : ''} trouvé${good > 1 ? 's' : ''}</small>` : `${Q.score}<small> / ${max}</small>`}</div>
    <p>${inf ? `${fmt(Q.score)} points` : `${good} bonne${good > 1 ? 's' : ''} réponse${good > 1 ? 's' : ''} sur ${n}`} · ${verdict}</p>
    ${record ? `<p class="rec">🏆 Nouveau record${prev != null ? ` (ancien : ${prev})` : ''} !</p>` : prev != null ? `<p class="muted">Ton record dans ce mode : ${Math.max(prev, Q.score)} points</p>` : ''}
    <div class="qlist">${Q.results.slice(-60).map(r => `<a class="${r.ok ? 'ok' : 'ko'}" href="https://letterboxd.com/film/${esc(r.film.slug)}/" target="_blank" rel="noopener">${poster(r.m)}<b>${r.ok ? '✓ +' + r.pts : '✗'}</b> ${esc(r.m?.title || r.film.name)}</a>`).join('')}</div>
    <div class="row" style="justify-content:center"><button class="btn" data-q="again">Rejouer</button><button class="btn ghost" data-q="setup">Changer de mode</button></div>
  </div>`;
}

/* ===== Mon année ===== */
const WR = { year: null, imgs: new Map(), token: null };

function wrapped() {
  const years = [...new Set(S.lib.diary.map(e => e.watchedDate.slice(0, 4)))].sort().reverse();
  const sel = $('#wrapYear');
  sel.innerHTML = years.map(y => `<option>${y}</option>`).join('');
  WR.year = years.includes(WR.year) ? WR.year : years.includes(S.year) ? S.year : years[0];
  sel.value = WR.year || '';
  $('#wrapDl').disabled = $('#wrapCopy').disabled = $('#storyBtn').disabled = !years.length;
  drawWrapped();
}

function wrapStats(y) {
  const L = S.lib, entries = L.diary.filter(e => e.watchedDate.startsWith(y)), byKey = new Map();
  for (const e of entries) {
    const f = L.films[e.key]; if (!f) continue;
    const o = byKey.get(e.key) || { f, m: f.slug ? S.meta[f.slug] : null, n: 0, r: null, liked: !!f.liked };
    o.n++; if (e.rating) o.r = e.rating; if (e.liked) o.liked = true;
    byKey.set(e.key, o);
  }
  const films = [...byKey.values()];
  films.forEach(o => { o.r ??= o.f.rating ?? null; });
  const rated = films.filter(o => o.r);
  const ranked = [...rated].sort((a, b) => b.r - a.r || b.liked - a.liked || b.n - a.n || (b.m?.avgRating || 0) - (a.m?.avgRating || 0));
  const months = Array(12).fill(0); entries.forEach(e => months[+e.watchedDate.slice(5, 7) - 1]++);
  let dir = countBy(films, o => o.m?.directors || [])[0];
  if (dir && dir[1] < 2 && ranked[0]?.m?.directors?.length) dir = [ranked[0].m.directors[0], 1];
  const gen = countBy(films, o => o.m?.genres || [])[0];
  const take = films.filter(o => o.r && o.m?.avgRating).map(o => ({ o, d: o.r - o.m.avgRating })).sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0];
  return {
    entries, films, rated, ranked, months, dir, gen, take,
    withMeta: films.filter(o => o.m).length,
    mins: entries.reduce((s, e) => s + (byKey.get(e.key)?.m?.runtime || 0), 0),
    days: new Set(entries.map(e => e.watchedDate)).size,
    avg: rated.length ? avg(rated.map(o => o.r)) : null,
  };
}

function loadImg(url) {
  if (!url) return Promise.resolve(null);
  if (!WR.imgs.has(url)) WR.imgs.set(url, new Promise(ok => {
    const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null);
    if (window.LBX_IMG) window.LBX_IMG(url).then(src => im.src = src, () => ok(null)); // appli Android
    else im.src = '/api/img?u=' + encodeURIComponent(url); // même origine : l'image reste exportable
  }));
  return WR.imgs.get(url);
}

async function drawWrapped() {
  const y = WR.year, cv = $('#wrapCv'), g = cv.getContext('2d'), token = WR.token = {};
  const st = y ? wrapStats(y) : null;
  const pick = lsGet('lbx-awards', {})[y]?.best; // le film de l'année choisi dans « Mon palmarès » passe devant
  const top = st?.ranked.find(o => o.f.key === pick) || st?.ranked[0], rest = st?.ranked.filter(o => o !== top).slice(0, 5) || [];
  const imgs = await Promise.all([top, ...rest].map(o => loadImg(o?.m?.poster)));
  if (WR.token !== token) return; // un autre dessin a été demandé entre-temps
  const FW = 1080, FH = 1350, P = 60, FF = '"Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif';
  const C = { bg: '#14181c', tile: '#20262d', text: '#e8ecef', sub: '#95a3b1', ter: '#6b7886', o: '#ff8000', g: '#00e054', b: '#40bcf4' };
  const font = (w, s) => g.font = `${w} ${s}px ${FF}`;
  const txt = (s, x, yy, color, align = 'left') => { g.fillStyle = color; g.textAlign = align; g.fillText(s, x, yy); };
  const fit = (s, w) => { s = String(s); if (g.measureText(s).width <= w) return s; while (s.length > 1 && g.measureText(s + '…').width > w) s = s.slice(0, -1); return s.trimEnd() + '…'; };
  const label = (s, x, yy, color = C.o) => { font(700, 20); g.letterSpacing = '3px'; txt(s, x, yy, color); g.letterSpacing = '0px'; };
  const cover = (im, x, yy, w, h, r) => {
    g.save(); g.beginPath(); g.roundRect(x, yy, w, h, r); g.clip();
    g.fillStyle = C.tile; g.fillRect(x, yy, w, h);
    if (im) { const s = Math.max(w / im.width, h / im.height); g.drawImage(im, x + (w - im.width * s) / 2, yy + (h - im.height * s) / 2, im.width * s, im.height * s); }
    g.restore();
  };
  g.textBaseline = 'alphabetic';
  // fond + halos aux couleurs Letterboxd
  g.fillStyle = C.bg; g.fillRect(0, 0, FW, FH);
  for (const [x, yy, c] of [[120, 60, '255,128,0'], [980, 220, '64,188,244'], [540, 1420, '0,224,84']]) {
    const gr = g.createRadialGradient(x, yy, 0, x, yy, 560); gr.addColorStop(0, `rgba(${c},.16)`); gr.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, FW, FH);
  }
  // en-tête
  [C.o, C.g, C.b].forEach((c, i) => { const h = 18 + i * 10; g.beginPath(); g.roundRect(P + i * 14, 90 - h, 15, h, [7, 7, 0, 0]); g.fillStyle = c; g.globalAlpha = i ? .92 : 1; g.fill(); g.globalAlpha = 1; }); // les barres du logo
  label('LETTERBOXD STATS', P + 60, 83, C.sub);
  font(800, 88); txt(`Mon année ${y || ''}`, P, 186, C.text);
  font(500, 30); txt(`en films${S.lib.username ? ' · @' + S.lib.username : ''}`, P, 230, C.sub);
  if (!st || !st.entries.length) { font(500, 32); txt('Aucune entrée de journal pour cette année.', P, 400, C.sub); return; }

  // chiffres clés
  const kp = [[fmt(st.films.length), 'films vus', C.o], [fmt(Math.round(st.mins / 60)), 'heures de film', C.g], [st.avg ? comma(st.avg, 2) + ' ★' : '–', 'note moyenne', C.b], [fmt(st.days), 'jours de ciné', '#9887ef']];
  const kw = (FW - 2 * P - 3 * 20) / 4;
  kp.forEach(([v, l, c], i) => {
    const x = P + i * (kw + 20);
    g.fillStyle = C.tile; g.beginPath(); g.roundRect(x, 270, kw, 122, 18); g.fill();
    g.fillStyle = c; g.beginPath(); g.roundRect(x + 24, 288, 34, 6, 3); g.fill();
    font(700, 48); txt(fit(v, kw - 48), x + 24, 348, C.text);
    font(500, 22); txt(l, x + 24, 377, C.sub);
  });

  // film de l'année
  label("MON FILM DE L'ANNÉE", P, 448);
  g.save(); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 30; g.shadowOffsetY = 12; g.fillStyle = C.tile; g.beginPath(); g.roundRect(P, 470, 220, 330, 14); g.fill(); g.restore();
  cover(imgs[0], P, 470, 220, 330, 14);
  const X = P + 220 + 44, TW = FW - P - X;
  if (top) {
    font(800, 50);
    const words = String(top.m?.title || top.f.name).split(' '), lines = [];
    for (const w of words) { const cand = lines.length ? lines.at(-1) + ' ' + w : w; if (lines.length && g.measureText(cand).width <= TW) lines[lines.length - 1] = cand; else lines.push(w); }
    if (lines.length > 2) { lines[1] = lines.slice(1).join(' '); lines.length = 2; }
    lines.forEach((l, i) => txt(fit(l, TW), X, 516 + i * 56, C.text));
    let yy = 516 + (lines.length - 1) * 56 + 42;
    font(500, 25); txt(fit([top.m?.year || top.f.year, top.m?.directors?.length ? 'de ' + top.m.directors.join(', ') : ''].filter(Boolean).join(' · '), TW), X, yy, C.sub);
    yy += 50; font(700, 40); txt(stars(top.r), X, yy, C.g);
    let sx = X + g.measureText(stars(top.r)).width + 16;
    if (top.liked) { txt('♥', sx, yy, C.o); sx += g.measureText('♥').width + 18; }
    if (top.m?.avgRating) { font(500, 22); txt(`public : ${comma(top.m.avgRating, 2)} ★`, sx, yy - 4, C.sub); }
  }
  // films par mois
  label('FILMS PAR MOIS', X, 706, C.sub);
  const mx = Math.max(...st.months, 1), bw = (TW - 11 * 10) / 12, by = 778, bh = 46, mi = st.months.indexOf(mx);
  st.months.forEach((n, i) => {
    const x = X + i * (bw + 10), h = n ? Math.max(6, bh * n / mx) : 3;
    g.fillStyle = n ? (i === mi ? C.g : C.b) : '#2a323b'; g.beginPath(); g.roundRect(x, by - h, bw, h, n ? [6, 6, 0, 0] : 2); g.fill();
    font(600, 18); txt('JFMAMJJASOND'[i], x + bw / 2, by + 22, C.ter, 'center');
    if (i === mi) { font(700, 18); txt(String(n), x + bw / 2, by - h - 6, C.text, 'center'); }
  });

  // le reste du top
  if (rest.length) {
    label('AUSSI DANS MON TOP', P, 868);
    const pw = 160, gap = (FW - 2 * P - 5 * pw) / 4;
    rest.forEach((o, i) => {
      const x = P + i * (pw + gap);
      cover(imgs[i + 1], x, 890, pw, 240, 10);
      if (!imgs[i + 1]) { font(600, 20); txt(fit(o.m?.title || o.f.name, pw - 20), x + pw / 2, 1015, C.sub, 'center'); }
      font(700, 24); txt(stars(o.r), x, 1164, C.g);
    });
  }

  // faits marquants
  const facts = [];
  if (st.dir) facts.push(['RÉALISATION', st.dir[0], st.dir[1] > 1 ? `${st.dir[1]} films vus` : 'derrière mon film préféré']);
  if (st.gen) facts.push(['GENRE N°1', st.gen[0], `${Math.round(100 * st.gen[1] / Math.max(1, st.withMeta))} % de mes films`]);
  if (st.take && Math.abs(st.take.d) >= .5) facts.push([st.take.d > 0 ? "J'AI ADORÉ, PAS EUX" : 'EUX OUI, MOI NON', st.take.o.m?.title || st.take.o.f.name, `${signed(st.take.d)} ★ par rapport au public`]);
  const fw = (FW - 2 * P - 2 * 20) / 3;
    facts.slice(0, 3).forEach(([l, v, s], i) => {
    const x = P + i * (fw + 20), yy = rest.length ? 1222 : 880;
    font(700, 16); g.letterSpacing = '2px'; txt(l, x, yy, C.sub); g.letterSpacing = '0px';
    font(700, 26); txt(fit(v, fw - 6), x, yy + 32, C.text);
    font(500, 18); txt(fit(s, fw - 6), x, yy + 58, C.ter);
  });
  font(500, 17); txt(S.lib.username ? `letterboxd.com/${S.lib.username}` : '', P, FH - 30, C.ter); txt('Fait avec Letterboxd Stats', FW - P, FH - 30, C.ter, 'right');
}

/* ===== Défi Top 500 ===== */
const MEDALS = [[1, '🏆', 'le trophée'], [.75, '🥇', "l'or"], [.5, '🥈', "l'argent"], [.25, '🥉', 'le bronze']];
const medalOf = p => MEDALS.find(([t]) => p >= t) || null;
function nextMedal(seen, total) {
  for (const [t, ic, nm] of [...MEDALS].reverse()) { const need = Math.ceil(t * total) - seen; if (need > 0) return { need, ic, nm }; }
  return null;
}
const decadeOf = y => !y ? null : y < 1930 ? 1920 : Math.floor(y / 10) * 10;
const decadeLabel = d => d === 1920 ? 'Avant 1930' : `Années ${String(d).slice(2)}`;

async function challenge() {
  const box = $('#chalBody');
  if (!W.top) {
    try { W.top = await api('top500'); }
    catch (e) { box.innerHTML = `<div class="card"><div class="empty">${esc(e.message)}</div></div>`; return; }
  }
  const { seen, wl } = wheelLibrary();
  const films = W.top.films, N = films.length;
  const isSeen = f => seen.has(f.slug);
  const inWl = f => wl.has(f.slug) || wl.has(`${f.name.toLowerCase()}|${f.year || ''}`);
  const total = films.filter(isSeen).length;
  const bar = (s, t, color = 'var(--lb-green)') => `<div class="cbar"><div style="width:${t ? 100 * s / t : 0}%;background:${color}"></div></div>`;

  // paliers du classement
  const tiers = [10, 50, 100, 250, 500].filter(t => t <= N).map(t => {
    const s = films.filter(f => f.rank <= t && isSeen(f)).length, md = medalOf(s / t);
    return `<div class="tier"><div class="row between"><b>Top ${t}</b><span>${md ? md[1] + ' ' : ''}${s} / ${t}</span></div>${bar(s, t)}</div>`;
  }).join('');

  // badges par décennie
  const decs = new Map();
  for (const f of films) { const d = decadeOf(f.year); if (d == null) continue; const o = decs.get(d) || decs.set(d, { all: [], seen: 0 }).get(d); o.all.push(f); if (isSeen(f)) o.seen++; }
  const decList = [...decs.entries()].sort((a, b) => a[0] - b[0]);
  const badges = decList.map(([d, o]) => {
    const md = medalOf(o.seen / o.all.length), nx = nextMedal(o.seen, o.all.length);
    return `<div class="badge2 ${md ? 'got' : ''}">
      <div class="medal">${md ? md[1] : '🥉'}</div>
      <div style="min-width:0;flex:1"><div class="row between"><b>${decadeLabel(d)}</b><span class="muted">${o.seen} / ${o.all.length}</span></div>
      ${bar(o.seen, o.all.length, md ? 'var(--lb-orange)' : 'var(--lb-blue)')}
      <div class="nx">${nx ? `encore ${nx.need} pour ${nx.ic}` : 'décennie complète !'}</div></div></div>`;
  }).join('');

  // pour progresser : la décennie la plus proche de sa prochaine médaille, puis les mieux classés non vus
  const target = decList.map(([d, o]) => ({ d, o, nx: nextMedal(o.seen, o.all.length) })).filter(x => x.nx).sort((a, b) => a.nx.need - b.nx.need || b.o.seen - a.o.seen)[0];
  const item = f => `<a class="cl" href="https://letterboxd.com/film/${esc(f.slug)}/" target="_blank" rel="noopener"><span class="r">#${f.rank}</span><span class="n">${esc(f.name)}</span><span class="y">${f.year || ''}${inWl(f) ? ' · <i>watchlist</i>' : ''}</span></a>`;
  const nextList = target ? target.o.all.filter(f => !isSeen(f)).sort((a, b) => (inWl(b) - inWl(a)) || a.rank - b.rank).slice(0, 6) : [];
  const bestUnseen = films.filter(f => !isSeen(f)).slice(0, 6);

  // mosaïque des 500
  const cells = films.map(f => {
    const s = isSeen(f), w = !s && inWl(f), r = seen.get(f.slug);
    return `<a class="mc ${s ? 'seen' : w ? 'wl' : ''}" href="https://letterboxd.com/film/${esc(f.slug)}/" target="_blank" rel="noopener" data-tip="#${f.rank} ${esc(f.name)}${f.year ? ' (' + f.year + ')' : ''}${s ? ' · vu' + (r ? ' ' + stars(r) : '') : w ? ' · dans ta watchlist' : ''}"></a>`;
  }).join('');

  const nxAll = nextMedal(total, N), pct = 100 * total / N;
  box.innerHTML = `<div class="grid">
    <div class="card span3 chalhero">
      <div class="big"><span>${total}</span><small> / ${N}</small></div>
      <div style="flex:1;min-width:0">
        <h3>Films du Top 500 de Letterboxd que tu as vus</h3>
        <p class="sub">${pct < 1 ? 'Le début de l’aventure' : `${comma(pct, 1)} % du classement`}${nxAll ? ` · encore ${nxAll.need} film${nxAll.need > 1 ? 's' : ''} pour ${nxAll.ic} ${nxAll.nm}` : ' · tu as tout vu !'}</p>
        <div class="tiers">${tiers}</div>
      </div>
    </div>
    <div class="card span3"><h3>Badges par décennie</h3><p class="sub">🥉 25 % · 🥈 50 % · 🥇 75 % · 🏆 100 % des films de la décennie dans le Top 500</p><div class="badges">${badges}</div></div>
    <div class="card span2"><h3>Les 500, d'un coup d'œil</h3><p class="sub">Une case par film, du n° 1 au n° ${N} · <span class="lg seen"></span> vu · <span class="lg wl"></span> dans ta watchlist</p><div class="mosaic">${cells}</div></div>
    <div class="card">
      ${target ? `<h3>Pour ${target.nx.ic} ${decadeLabel(target.d).toLowerCase()}</h3><p class="sub">Il t'en manque ${target.nx.need}. Ta watchlist d'abord, puis les mieux classés :</p><div class="clist">${nextList.map(item).join('')}</div>` : ''}
      <h3 style="margin-top:18px">Les mieux classés que tu n'as pas vus</h3><div class="clist">${bestUnseen.map(item).join('')}</div>
      <button class="btn ghost big" data-goto="wheel">🎲 Laisser la roue choisir</button>
    </div>
  </div>`;
}

/* ===== Mon classement (duels) ===== */
const DUEL_KEY = 'lbx-duel';
const DU = { st: null, pool: [], mean: 3, pair: null, recent: [], showAll: false };
function duelState() { return DU.st ||= JSON.parse(localStorage.getItem(DUEL_KEY) || '{"elo":{},"n":{},"total":0}'); }
const saveDuel = () => localStorage.setItem(DUEL_KEY, JSON.stringify(DU.st));
// score de départ : déduit de ta note, pour que le classement parte de ce que tu as déjà dit
const duelBase = (r, mean) => 1000 + ((r ?? mean) - mean) * 120;
const eloOf = x => duelState().elo[x.f.key] ?? duelBase(x.r, DU.mean);

function duelPoolBuild() {
  const last = {};
  for (const e of S.lib.diary) if (e.rating) last[e.key] = e.rating;
  const pool = Object.values(S.lib.films).filter(f => f.watched).map(f => ({ f, m: f.slug ? S.meta[f.slug] : null, r: f.rating ?? last[f.key] ?? null }));
  const rs = pool.filter(x => x.r).map(x => x.r);
  return { pool, mean: rs.length ? avg(rs) : 3 };
}

// correction fine des notes d'après les duels (utilisée par le modèle de recommandation)
function duelAdjust() {
  const st = duelState(), out = {};
  if (!st.total) return out;
  const { pool, mean } = duelPoolBuild();
  for (const x of pool) {
    if (!x.r || (st.n[x.f.key] || 0) < 3 || st.elo[x.f.key] == null) continue;
    out[x.f.key] = Math.max(-.3, Math.min(.3, (st.elo[x.f.key] - duelBase(x.r, mean)) / 300));
  }
  return out;
}

function pickPair() {
  const st = duelState(), pool = DU.pool;
  const free = pool.filter(x => !DU.recent.includes(x.f.key));
  const src = free.length >= 2 ? free : pool;
  const minN = Math.min(...src.map(x => st.n[x.f.key] || 0));
  const fresh = src.filter(x => (st.n[x.f.key] || 0) <= minN + 1); // les moins comparés d'abord
  const a = fresh[Math.floor(rnd() * fresh.length)];
  const near = src.filter(x => x !== a).sort((p, q) => Math.abs(eloOf(p) - eloOf(a)) - Math.abs(eloOf(q) - eloOf(a))).slice(0, 6); // adversaire de niveau proche
  const b = near[Math.floor(rnd() * near.length)];
  return rnd() < .5 ? [a, b] : [b, a];
}

function duel() {
  ({ pool: DU.pool, mean: DU.mean } = duelPoolBuild());
  if (DU.pool.length < 4) {
    $('#duelArena').innerHTML = '<div class="empty">Il faut au moins 4 films vus pour faire des duels.</div>';
    $('#duelSkip').hidden = true; renderRanking(); return;
  }
  nextDuel(); renderRanking();
}

function nextDuel() {
  DU.pair = pickPair();
  DU.recent = DU.pair.map(x => x.f.key).concat(DU.recent).slice(0, Math.min(6, DU.pool.length - 2));
  const card = (x, i) => `<button class="dcard" data-vote="${i}">
    ${poster(x.m)}
    <div class="t">${esc(x.m?.title || x.f.name)}</div>
    <div class="d">${x.f.year || ''}${x.r ? ` · <span class="stars">${stars(x.r)}</span>` : ''}</div>
  </button>`;
  $('#duelArena').innerHTML = card(DU.pair[0], 0) + '<div class="vs">VS</div>' + card(DU.pair[1], 1);
  const st = duelState();
  $('#duelSub').textContent = `${fmt(st.total)} duel${st.total > 1 ? 's' : ''} joué${st.total > 1 ? 's' : ''} · ${DU.pool.length} films à départager`;
}

function vote(i) {
  if (!DU.pair) return;
  if (i >= 0) {
    const st = duelState(), w = DU.pair[i], l = DU.pair[1 - i];
    const ew = eloOf(w), el = eloOf(l), exp = 1 / (1 + 10 ** ((el - ew) / 400));
    const k = x => (st.n[x.f.key] || 0) < 6 ? 48 : 24; // un film peu comparé bouge plus vite
    st.elo[w.f.key] = ew + k(w) * (1 - exp);
    st.elo[l.f.key] = el - k(l) * (1 - exp);
    st.n[w.f.key] = (st.n[w.f.key] || 0) + 1; st.n[l.f.key] = (st.n[l.f.key] || 0) + 1;
    st.total++; saveDuel(); logActivity('duels');
    RS.model = null; S.rendered.reco = false; // les recommandations seront recalculées
    const el2 = $(`#duelArena [data-vote="${i}"]`); el2?.classList.add('won');
  }
  setTimeout(() => { nextDuel(); renderRanking(); }, i >= 0 ? 180 : 0);
}

function renderRanking() {
  const st = duelState();
  const list = [...DU.pool].sort((a, b) => eloOf(b) - eloOf(a) || (b.r || 0) - (a.r || 0));
  const never = list.filter(x => !st.n[x.f.key]).length;
  $('#rankSub').textContent = st.total
    ? `${never ? `${never} film${never > 1 ? 's' : ''} pas encore comparé${never > 1 ? 's' : ''} : leur place vient de ta note.` : 'Tous tes films ont été comparés au moins une fois.'}`
    : 'Pour l’instant, l’ordre vient de tes notes. Fais quelques duels pour le préciser.';
  const shown = DU.showAll ? list : list.slice(0, 20);
  $('#duelRank').innerHTML = shown.map((x, i) => `<div class="dr ${st.n[x.f.key] ? '' : 'new'}">
    <span class="i">${i + 1}</span>${poster(x.m)}
    <span class="n">${esc(x.m?.title || x.f.name)} <span class="y">${x.f.year || ''}</span></span>
    <span class="s">${x.r ? stars(x.r) : ''}</span>
    <span class="c">${st.n[x.f.key] ? st.n[x.f.key] + ' duel' + (st.n[x.f.key] > 1 ? 's' : '') : '—'}</span>
  </div>`).join('');
  $('#duelAll').hidden = DU.showAll || list.length <= 20;
  $('#duelReset').hidden = !st.total;
}

/* ===== Entre amis : comparaison ===== */
const FR = { data: null, meta: {}, sel: localStorage.getItem('lbx-friend-sel'), busy: false, enriched: new Set() };

async function loadFriends() {
  const r = await api('friends');
  FR.data = r.friends; FR.meta = r.meta;
  if (!FR.data[FR.sel]) FR.sel = Object.keys(FR.data)[0] || null;
}

async function friends() {
  if (!FR.data) {
    $('#frBody').innerHTML = '<div class="card"><p class="muted">Chargement…</p></div>';
    try { await loadFriends(); } catch (e) { $('#frBody').innerHTML = `<div class="card"><p class="muted">${esc(e.message)}</p></div>`; return; }
  }
  renderFriendChips();
  renderFriend();
}

function renderFriendChips() {
  const list = Object.values(FR.data || {}).sort((a, b) => a.username.localeCompare(b.username));
  $('#frList').innerHTML = list.map(f => `<button class="frchip${f.id === FR.sel ? ' on' : ''}" data-fr="${esc(f.id)}">@${esc(f.username)}${f.source === 'zip' ? '' : ' <small>RSS</small>'}</button>`).join('')
    || '<span class="muted">Aucun ami ajouté pour l’instant.</span>';
}

// mes notes (note actuelle, sinon dernière note du journal) et mes films vus
function myRatings() {
  const last = {};
  for (const e of S.lib.diary) if (e.rating) last[e.key] = e.rating;
  const seen = new Map(), bySlug = new Map();
  for (const f of Object.values(S.lib.films)) if (f.watched) { seen.set(f.key, { f, r: f.rating ?? last[f.key] ?? null }); if (f.slug) bySlug.set(f.slug, f.key); }
  return { seen, bySlug };
}

function compareWith(fr) {
  const { seen, bySlug } = myRatings();
  const wl = new Set(S.lib.watchlist.map(w => w.key));
  const common = [], hisOnly = [];
  for (const f of Object.values(fr.films)) {
    const k = seen.has(f.key) ? f.key : f.slug && bySlug.get(f.slug);
    if (k) common.push({ key: k, me: seen.get(k), fr: f });
    else hisOnly.push(f);
  }
  const frKeys = new Set(common.map(c => c.key));
  const mineOnly = [...seen.values()].filter(x => !frKeys.has(x.f.key));
  const both = common.filter(c => c.me.r && c.fr.rating);
  let score = null, mad = null, r = null;
  if (both.length >= 3) {
    mad = avg(both.map(c => Math.abs(c.me.r - c.fr.rating)));
    let s = Math.max(0, 1 - mad / 2.5) * 100;
    if (both.length >= 5) {
      const ma = avg(both.map(c => c.me.r)), mb = avg(both.map(c => c.fr.rating));
      let sab = 0, saa = 0, sbb = 0;
      for (const c of both) { const a = c.me.r - ma, b = c.fr.rating - mb; sab += a * b; saa += a * a; sbb += b * b; }
      if (saa && sbb) { r = sab / Math.sqrt(saa * sbb); s = s * .6 + (r + 1) / 2 * 100 * .4; }
    }
    score = Math.round(Math.min(100, Math.max(0, s)));
  }
  return { common, both, hisOnly, mineOnly, score, mad, r, wl };
}

const compatLabel = s => s >= 85 ? 'Âmes sœurs de cinéma' : s >= 70 ? 'Très compatibles' : s >= 55 ? 'Goûts proches' : s >= 40 ? 'Avis partagés' : 'Goûts opposés';
const frMeta = f => (f.slug && (FR.meta[f.slug] || S.meta[f.slug])) || null;
const myMeta = f => (f.slug && S.meta[f.slug]) || null;

function renderFriend() {
  const body = $('#frBody');
  const fr = FR.data?.[FR.sel];
  if (!fr) { body.innerHTML = ''; return; }
  const C = compareWith(fr);
  const nFr = Object.keys(fr.films).length;
  const frRated = Object.values(fr.films).filter(f => f.rating);
  const myRated = [...myRatings().seen.values()].filter(x => x.r);
  const name = '@' + fr.username;
  const rss = fr.source !== 'zip';

  // ses coups de cœur que je n'ai pas vus, et mes coups de cœur à lui faire découvrir
  const loves = C.hisOnly.filter(f => f.rating >= 4 || f.liked).sort((a, b) => (b.rating || 4.2) - (a.rating || 4.2) || b.liked - a.liked);
  if (!RS.model) RS.model = fitModel();
  const give = C.mineOnly.filter(x => x.r >= 4.5 || x.f.liked).sort((a, b) => (b.r || 0) - (a.r || 0)).slice(0, 12);
  const agree = C.both.filter(c => c.me.r >= 4 && c.fr.rating >= 4).sort((a, b) => (b.me.r + b.fr.rating) - (a.me.r + a.fr.rating)).slice(0, 10);
  const disagree = C.both.filter(c => Math.abs(c.me.r - c.fr.rating) >= 1.5).sort((a, b) => Math.abs(b.me.r - b.fr.rating) - Math.abs(a.me.r - a.fr.rating)).slice(0, 10);

  const row = (m, title, year, a, b, href) => `<a class="frrow" href="${href}" target="_blank" rel="noopener">${poster(m)}
    <span class="n">${esc(m?.title || title)} <span class="y">${year || ''}</span></span>
    <span class="s"><small>toi</small>${a ? stars(a) : '–'}</span><span class="s alt"><small>${esc(name)}</small>${b ? stars(b) : '–'}</span></a>`;
  const filmHref = (f, m) => f.slug ? `https://letterboxd.com/film/${esc(f.slug)}/` : esc(f.uri || '#');

  body.innerHTML = `
  <div class="grid">
    <div class="card span3 frhero">
      <div class="frscore">${C.score == null ? '<b>?</b>' : `<b>${C.score}<small>%</small></b>`}<span>${C.score == null ? 'pas assez de films notés en commun' : compatLabel(C.score)}</span></div>
      <div class="frinfo">
        <h3>Toi et <a href="https://letterboxd.com/${esc(fr.username)}/" target="_blank" rel="noopener">${esc(name)}</a>${fr.name ? ` <span class="muted">· ${esc(fr.name)}</span>` : ''}</h3>
        <p class="sub">${fmt(C.common.length)} film${C.common.length > 1 ? 's' : ''} en commun · ${fmt(C.both.length)} noté${C.both.length > 1 ? 's' : ''} par vous deux${C.mad != null ? ` · écart moyen ${comma(C.mad, 1)} ★` : ''}${C.r != null ? ` · corrélation ${comma(C.r, 2)}` : ''}</p>
        <div class="frstats">
          <div><small>Films vus</small><b>${fmt(myRatings().seen.size)}</b><b class="alt">${fmt(nFr)}</b></div>
          <div><small>Note moyenne</small><b>${myRated.length ? comma(avg(myRated.map(x => x.r)), 2) : '–'}</b><b class="alt">${frRated.length ? comma(avg(frRated.map(f => f.rating)), 2) : '–'}</b></div>
          <div><small>Films ♥</small><b>${fmt(Object.values(S.lib.films).filter(f => f.liked).length)}</b><b class="alt">${fmt(Object.values(fr.films).filter(f => f.liked).length)}</b></div>
        </div>
        <p class="frlegend"><i class="me"></i>toi <i class="fr"></i>${esc(name)}</p>
        ${rss ? `<p class="frnote">Comparaison faite sur ses <b>derniers films seulement</b> (flux RSS public). Chaque mise à jour en ajoute ; pour tout son historique, demande-lui son export ZIP (letterboxd.com/settings/data) et importe-le ici.</p>` : `<p class="sub">Export importé le ${new Date(fr.zipAt).toLocaleDateString('fr-FR')}${fr.rssAt ? ` · mis à jour par RSS le ${new Date(fr.rssAt).toLocaleDateString('fr-FR')}` : ''}.</p>`}
        <div class="row">
          <button class="btn ghost small" data-fract="rss">↻ Mettre à jour</button>
          <button class="btn ghost small" data-fract="zip">${rss ? 'Importer son export ZIP…' : 'Réimporter son export…'}</button>
          <button class="btn ghost small danger" data-fract="remove">Retirer</button>
        </div>
      </div>
    </div>
    <div class="card"><h3>Vos notes</h3><p class="sub">Part des films à chaque note</p><div class="ch"><canvas id="cFrDist"></canvas></div></div>
    <div class="card"><h3>Coups de cœur communs</h3><p class="sub">Notés 4 ★ ou plus par vous deux</p><div class="frlist2">${agree.map(c => row(myMeta(c.me.f), c.me.f.name, c.me.f.year, c.me.r, c.fr.rating, filmHref(c.me.f))).join('') || '<p class="muted">Aucun pour l’instant.</p>'}</div></div>
    <div class="card"><h3>Vos plus gros désaccords</h3><p class="sub">Au moins 1,5 ★ d’écart</p><div class="frlist2">${disagree.map(c => row(myMeta(c.me.f), c.me.f.name, c.me.f.year, c.me.r, c.fr.rating, filmHref(c.me.f))).join('') || '<p class="muted">Aucun : vous êtes d’accord sur tout ce que vous avez vu tous les deux.</p>'}</div></div>
    <div class="card span3"><h3>Ses coups de cœur que tu n’as pas vus</h3><p class="sub" id="frLovesSub">${loves.length ? `Notés 4 ★ ou plus, ou aimés ♥ · ${fmt(loves.length)} film${loves.length > 1 ? 's' : ''}${RS.model ? ' · « pour toi » : la note que tu leur mettrais d’après ton profil' : ''}` : 'Rien pour l’instant.'}</p>
      <div class="frgrid">${loves.slice(0, 24).map(f => {
        const m = frMeta(f), wl = C.wl.has(f.key), p = m && RS.model ? predict(RS.model, m).p : null;
        return `<a class="frcard" href="${filmHref(f)}" target="_blank" rel="noopener">${poster(m)}<span class="t">${esc(m?.title || f.name)}</span>
          <span class="y">${f.year || ''}${wl ? ' · <em>dans ta watchlist</em>' : ''}</span>
          <span class="s">${f.rating ? stars(f.rating) : ''}${f.liked ? ' <i>♥</i>' : ''}</span>${p ? `<span class="p">pour toi ≈ ${comma(p, 1)} ★</span>` : ''}</a>`;
      }).join('')}</div></div>
    <div class="card span3"><h3>À lui faire découvrir</h3><p class="sub">Tes films notés 4,5 ★ ou plus, ou aimés ♥, ${rss ? 'absents de ses derniers films (il ou elle les a peut-être déjà vus)' : 'qui ne sont pas dans son journal'}</p>
      <div class="frgrid">${give.map(x => { const m = myMeta(x.f); return `<a class="frcard" href="${filmHref(x.f)}" target="_blank" rel="noopener">${poster(m)}<span class="t">${esc(m?.title || x.f.name)}</span><span class="y">${x.f.year || ''}</span><span class="s">${x.r ? stars(x.r) : ''}${x.f.liked ? ' <i>♥</i>' : ''}</span></a>`; }).join('') || '<p class="muted">Rien à proposer.</p>'}</div></div>
  </div>`;

  // répartition des notes : toi / ton ami, en % (deux séries, une légende)
  const steps = [.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];
  const pct = list => steps.map(s => list.length ? +(100 * list.filter(r => r === s).length / list.length).toFixed(1) : 0);
  mount('cFrDist', (myRated.length || frRated.length) ? {
    type: 'bar',
    data: { labels: steps.map(s => comma(s, s % 1 ? 1 : 0) + ' ★'), datasets: [
      { label: 'Toi', data: pct(myRated.map(x => x.r)), backgroundColor: SER(1), borderRadius: 4, maxBarThickness: 18 },
      { label: name, data: pct(frRated.map(f => f.rating)), backgroundColor: SER(2), borderRadius: 4, maxBarThickness: 18 },
    ] },
    options: {
      plugins: { legend: { display: true, position: 'top', align: 'end' }, tooltip: { displayColors: true, callbacks: { label: c => `${c.dataset.label} : ${comma(c.parsed.y, 1)} %` } } },
      scales: { x: { grid: { display: false }, border: { display: false } }, y: axis({ beginAtZero: true, ticks: { callback: v => v + ' %', padding: 8 } }) },
    },
  } : null);

  // affiches de ses coups de cœur : récupérées une fois, en arrière-plan
  const missing = loves.slice(0, 30).some(f => !frMeta(f) && !f.failed && (f.slug || f.uri));
  if (missing && !FR.enriched.has(fr.id)) {
    FR.enriched.add(fr.id);
    $('#frLovesSub').textContent += ' · récupération des affiches…';
    api('friend/enrich', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: fr.id }) })
      .then(loadFriends).then(() => { if (S.tab === 'friends' && FR.sel === fr.id) renderFriend(); })
      .catch(e => toast(e.message, true));
  }
}

async function addFriendRSS(username) {
  if (FR.busy) return; FR.busy = true;
  toast('Lecture du flux de ' + username + '…');
  try {
    const r = await api('friend/rss', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username }) });
    await loadFriends(); FR.sel = r.id; localStorage.setItem('lbx-friend-sel', r.id); FR.enriched.delete(r.id);
    renderFriendChips(); renderFriend();
    toast(r.added ? `${r.added} film${r.added > 1 ? 's' : ''} ajouté${r.added > 1 ? 's' : ''} pour @${r.id}.` : `@${r.id} : rien de nouveau.`);
  } catch (e) { toast(e.message, true, 7000); }
  FR.busy = false;
}

async function addFriendZip(file) {
  if (!file) return;
  if (!/\.zip$/i.test(file.name)) return toast('Choisis le fichier .zip exporté par ton ami depuis Letterboxd.', true);
  toast('Lecture de son export…');
  try {
    const r = await api('friend/import', { method: 'POST', body: await file.arrayBuffer(), headers: { 'Content-Type': 'application/zip' } });
    await loadFriends(); FR.sel = r.id; localStorage.setItem('lbx-friend-sel', r.id); FR.enriched.delete(r.id);
    renderFriendChips(); renderFriend();
    toast(`Export de @${r.id} importé : ${fmt(r.films)} films.`);
  } catch (e) { toast(e.message, true, 8000); }
}

/* ===== Transfert entre appareils (PC ↔ téléphone) ===== */
const LOCAL_KEYS = ['lbx-duel', 'lbx-quiz-best', 'lbx-hidden', 'lbx-wheel-hist', 'lbx-activity', 'lbx-daily', 'lbx-badges', 'lbx-hilo-best', 'lbx-awards', 'lbx-link', 'lbx-goals'];

// toutes les données de l'appli, dans un fichier compressé (transfert et sauvegardes)
async function packData() {
  const data = await api('backup');
  const local = {}; for (const k of LOCAL_KEYS) { const v = localStorage.getItem(k); if (v != null) local[k] = v; }
  const json = JSON.stringify({ app: 'letterboxd-stats', kind: 'transfer', v: 1, exportedAt: new Date().toISOString(), from: window.LBX_NATIVE ? 'Android' : 'PC', data, local });
  const blob = await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
  return { blob, data, local };
}
async function exportTransfer() {
  toast('Préparation du fichier…');
  try {
    const { blob } = await packData();
    const name = `letterboxd-stats-transfert-${new Date().toISOString().slice(0, 10)}.lbxs`;
    if (window.LBX_SHARE_FILE) { await window.LBX_SHARE_FILE(blob, name, 'Transfert Letterboxd Stats'); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    toast(`Fichier ${name} enregistré dans Téléchargements. Envoie-le sur ton téléphone (Drive, mail, câble…) puis ouvre-le depuis l’appli : ⚙ → Recevoir des données.`, false, 12000);
  } catch (e) { toast('Export impossible : ' + e.message, true, 8000); }
}

async function importTransfer(file, backup = false) {
  if (!file) return;
  toast('Lecture du fichier…');
  try {
    let bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    let j; try { j = JSON.parse(new TextDecoder().decode(bytes)); } catch { throw new Error('Ce fichier n’est pas un transfert Letterboxd Stats (.lbxs).'); }
    if (j?.app !== 'letterboxd-stats' || j.kind !== 'transfer') throw new Error('Ce fichier n’est pas un transfert Letterboxd Stats (.lbxs).');
    const r = await api('restore', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(j.data) });
    mergeLocal(j.local || {});
    FR.data = null; RS.model = null; DU.st = null;
    await refresh();
    toast(`${backup ? 'Sauvegarde restaurée' : 'Données reçues' + (j.from ? ' de ton ' + j.from : '')} : ${fmt(r.films)} films (${r.added >= 0 ? '+' + fmt(r.added) : fmt(r.added)}), ${fmt(r.diary)} entrées de journal${r.friends ? `, ${r.friends} ami${r.friends > 1 ? 's' : ''}` : ''}.`, false, 9000);
    startPolling();
    return true;
  } catch (e) { toast(e.message, true, 9000); }
}

/* ===== Sauvegardes automatiques ===== */
// PC : dossier « sauvegardes » des données (server.mjs) ; Android : Documents (native.mjs)
const BK = window.LOCAL_API || window.LBX_NATIVE ? {
  list: async () => { await window.lbxReady; return window.LBX_BACKUPS ? window.LBX_BACKUPS.list() : { where: '', files: [] }; },
  save: (name, blob) => window.LBX_BACKUPS.save(name, blob),
  read: name => window.LBX_BACKUPS.read(name),
  clear: () => window.LBX_BACKUPS.clear(),
} : {
  list: () => api('backups'),
  save: (name, blob) => api('backups?name=' + name, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: blob }),
  read: async name => { const r = await fetch('/api/backups/file?name=' + name); if (!r.ok) throw new Error('Sauvegarde introuvable.'); return r.blob(); },
  clear: () => api('backups/clear', { method: 'POST' }),
};
const hasData = () => !!S.lib && (!!S.lib.username || Object.keys(S.lib.films).length > 0);
let bkBusy = false;
async function backupNow(force) {
  if (bkBusy || !hasData()) return false; // jamais de sauvegarde vide : elle chasserait les bonnes
  bkBusy = true;
  try {
    const { blob, data, local } = await packData();
    // empreinte du contenu : rien de neuf, rien à refaire
    const hash = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(JSON.stringify([data.lib, data.friends, Object.keys(data.meta).length, local])));
    const print = [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('');
    const last = lsGet('lbx-backup', {}), { files } = await BK.list();
    if (force || !files.length || last.print !== print) {
      const d = new Date(), p = n => String(n).padStart(2, '0');
      await BK.save(`sauvegarde-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.lbxs`, blob);
    }
    lsSet('lbx-backup', { at: Date.now(), print });
    return true;
  } finally { bkBusy = false; }
}
async function autoBackup() {
  if (window.LBX_WEB) return; // web app : pas de dossier où ranger des fichiers ; le transfert sert de sauvegarde
  if (!hasData() || S.status.running || Date.now() - (lsGet('lbx-backup', {}).at || 0) < 20 * 3600e3) return;
  await backupNow().catch(e => console.warn('sauvegarde :', e.message));
}
async function renderBackups() {
  const { where, files } = await BK.list().catch(() => ({ where: '', files: [] }));
  $('#backupNow').hidden = !hasData();
  $('#backupList').innerHTML = (files.map(f => {
    const [, y, m, d, h, mn] = f.name.match(/(\d{4})-(\d\d)-(\d\d)-(\d\d)(\d\d)/);
    return `<div class="hrow"><i></i><div><b>${new Date(y, m - 1, d, h, mn).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })}</b><span>${f.size < 1e6 ? Math.ceil(f.size / 1e3) + ' Ko' : comma(f.size / 1e6, 1) + ' Mo'}</span></div><button class="btn ghost" data-bk="${esc(f.name)}">Restaurer</button></div>`;
  }).join('') || '<p class="muted">Aucune sauvegarde pour l’instant.</p>') + (files.length && where ? `<p class="muted">Rangées dans : ${esc(where)}</p>` : '');
}
async function openBackups() { await renderBackups(); if (!$('#backupDlg').open) $('#backupDlg').showModal(); }
async function restoreBackup(name) {
  if (hasData() && !confirm('Restaurer cette sauvegarde ? Ce qu’elle contient est ajouté à tes données actuelles, rien n’est supprimé.')) return;
  try { if (await importTransfer(await BK.read(name), true)) $('#backupDlg').close(); } catch (e) { toast(e.message, true, 8000); }
}

// fusion des données gardées dans le navigateur : duels, records du quiz, films masqués, historique de la roue
function mergeLocal(local) {
  const get = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
  const parse = v => { try { return JSON.parse(v); } catch { return null; } };
  const d1 = get('lbx-duel'), d2 = parse(local['lbx-duel']);
  if (d2 && (!d1 || (d2.total || 0) > (d1.total || 0))) localStorage.setItem('lbx-duel', JSON.stringify(d2));
  const q1 = get('lbx-quiz-best') || {}, q2 = parse(local['lbx-quiz-best']) || {};
  for (const [k, v] of Object.entries(q2)) if (!(q1[k] >= v)) q1[k] = v;
  localStorage.setItem('lbx-quiz-best', JSON.stringify(q1));
  const h = new Set([...(get('lbx-hidden') || []), ...(parse(local['lbx-hidden']) || [])]);
  if (h.size) localStorage.setItem('lbx-hidden', JSON.stringify([...h]));
  if (!get('lbx-wheel-hist')?.length && local['lbx-wheel-hist']) localStorage.setItem('lbx-wheel-hist', local['lbx-wheel-hist']);
  const w1 = get('lbx-awards') || {}, w2 = parse(local['lbx-awards']) || {};
  for (const [y, v] of Object.entries(w2)) w1[y] = { ...v, ...w1[y] }; // palmarès : les choix de cet appareil priment
  localStorage.setItem('lbx-awards', JSON.stringify(w1));
  localStorage.setItem('lbx-hilo-best', String(Math.max(get('lbx-hilo-best') || 0, parse(local['lbx-hilo-best']) || 0)));
  const l1 = get('lbx-link') || {}, l2 = parse(local['lbx-link']) || {};
  localStorage.setItem('lbx-link', JSON.stringify({ won: Math.max(l1.won || 0, l2.won || 0), perfect: Math.max(l1.perfect || 0, l2.perfect || 0) }));
  const g1 = get('lbx-goals') || [], g2 = parse(local['lbx-goals']) || [];
  for (const g of g2) if (!g1.some(x => goalId(x) === goalId(g))) g1.push(g); // objectifs : ceux de cet appareil priment
  if (g1.length) localStorage.setItem('lbx-goals', JSON.stringify(g1));
  // activité (série), films du jour et badges : on garde le meilleur des deux appareils
  const a1 = get('lbx-activity') || {}, a2 = parse(local['lbx-activity']) || {};
  for (const [d, v] of Object.entries(a2)) { const o = a1[d] ||= {}; for (const k in v) o[k] = Math.max(o[k] || 0, v[k]); }
  localStorage.setItem('lbx-activity', JSON.stringify(a1));
  const y1 = get('lbx-daily') || { days: {} }, y2 = parse(local['lbx-daily']) || { days: {} };
  for (const [d, v] of Object.entries(y2.days || {})) y1.days[d] ||= v;
  localStorage.setItem('lbx-daily', JSON.stringify(y1));
  const b1 = get('lbx-badges'), b2 = parse(local['lbx-badges']);
  if (b2) { const b = b1 || {}; for (const [k, v] of Object.entries(b2)) if (!b[k] || v < b[k]) b[k] = v; localStorage.setItem('lbx-badges', JSON.stringify(b)); }
}

/* ===== Thème de couleurs ===== */
const THEMES = [['auto', 'Auto'], ['dark', 'Sombre'], ['oled', 'Noir'], ['light', 'Clair'], ['sepia', 'Sépia']];
const themeMQ = matchMedia('(prefers-color-scheme: light)');
function resolveTheme(t) { return t === 'auto' || !t ? (themeMQ.matches ? 'light' : 'dark') : t; }
function applyTheme(t, save) {
  t = THEMES.some(x => x[0] === t) ? t : 'auto';
  document.documentElement.dataset.theme = resolveTheme(t);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', css('--bg'));
  $$('#themes button').forEach(b => b.classList.toggle('on', b.dataset.theme === t));
  if (save) {
    localStorage.setItem('lbx-theme', t);
    if (!window.LOCAL_API) api('prefs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ theme: t }) }).catch(() => { });
  }
  chartDefaults();
  if (S.lib && !$('#dash').hidden) renderAll();
}
themeMQ.addEventListener?.('change', () => { if ((localStorage.getItem('lbx-theme') || 'auto') === 'auto') applyTheme('auto'); });

const NAV_LAST = {}; // dernière page ouverte dans chaque rubrique
function showTab(t, initial) {
  S.tab = t;
  // deux niveaux : la rubrique, puis ses pages
  const sub = $(`#subtabs [data-tab="${t}"]`), group = sub.dataset.in;
  NAV_LAST[group] = t;
  const mark = (x, on) => { x.classList.toggle('on', on); if (on) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); };
  $$('#tabs button').forEach(x => mark(x, x.dataset.group === group));
  $$('#subtabs button').forEach(x => { x.hidden = x.dataset.in !== group; mark(x, x.dataset.tab === t); });
  const bar = $('#subtabs');
  bar.hidden = $$(`#subtabs [data-in="${group}"]`).length < 2;
  bar.scrollLeft = sub.offsetLeft - bar.offsetLeft - (bar.clientWidth - sub.offsetWidth) / 2;
  $$('[data-panel]').forEach(p => p.hidden = p.dataset.panel !== t);
  history.replaceState(null, '', '#' + t);
  if (!initial && S.lib) renderTab(t);
}

/* ---------- Événements ---------- */
async function uploadZip(file) {
  if (!file) return;
  if (!/\.zip$/i.test(file.name)) return toast('Choisis le fichier .zip exporté depuis Letterboxd.', true);
  toast('Import en cours…');
  try {
    const r = await api('import', { method: 'POST', body: await file.arrayBuffer(), headers: { 'Content-Type': 'application/zip' } });
    toast(`Importé : ${fmt(r.films)} films, ${fmt(r.diary)} entrées de journal, ${fmt(r.watchlist)} en watchlist. Récupération des détails des films…`, false, 7000);
    await refresh(); startPolling();
    if (S.lib.username) syncRSS(true);
  } catch (e) { toast(e.message, true, 8000); }
}

async function syncRSS(silent) {
  const btn = $('#syncBtn'); btn.disabled = true;
  try {
    const r = await api('rss', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: S.lib?.username || $('#userInput').value }) });
    if (!silent || r.added) toast(r.added ? `${r.added} nouvelle${r.added > 1 ? 's' : ''} entrée${r.added > 1 ? 's' : ''} récupérée${r.added > 1 ? 's' : ''}.` : 'Tout est à jour.');
    await refresh(); startPolling();
  } catch (e) { if (!silent) toast(e.message, true, 7000); }
  btn.disabled = false;
}

function wire() {
  $('#personForm').onsubmit = e => {
    e.preventDefault();
    const v = $('#personInput').value.trim(); if (!v) return;
    const all = [...PS.index.values()].sort((x, y) => y.n - x.n);
    const bare = v.replace(/ · (réalisateur|acteur)$/, '');
    const o = all.find(x => personLabel(x) === v) || all.find(x => slugify(x.name) === slugify(bare) && (bare === v || ROLE[x.type] === v.slice(bare.length + 3)));
    if (o) openPerson(o.type, o.name); else openPerson(bare === v ? 'auto' : / · acteur$/.test(v) ? 'actor' : 'director', bare);
  };
  document.addEventListener('click', e => {
    if (e.target.closest('[data-daily-reroll]')) { dailyFilm(true); return renderToday(); }
    const g = e.target.closest('[data-goto-tab]');
    if (g) { e.preventDefault(); return showTab(g.dataset.gotoTab); }
    const p = e.target.closest('[data-person]');
    if (p) return openPerson(p.dataset.person, p.dataset.name);
    if (e.target.closest('[data-person-all]')) { PS.all = true; renderPerson(); }
  });
  if (window.LBX_NATIVE || (window.LBX_WEB && matchMedia('(pointer: coarse)').matches)) $('#drop').innerHTML = $('#drop').innerHTML.replace('Glisse ton fichier ZIP ici', 'Choisir mon fichier ZIP').replace('ou clique pour le choisir', 'dans Téléchargements, après l’export');
  const drop = $('#drop'), input = $('#zipInput');
  input.onchange = () => uploadZip(input.files[0]);
  ['dragenter', 'dragover'].forEach(ev => document.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => document.addEventListener(ev, e => { e.preventDefault(); if (ev === 'drop' || e.target === drop) drop.classList.remove('over'); }));
  document.addEventListener('drop', e => uploadZip(e.dataTransfer.files[0]));

  $('#rssForm').onsubmit = async e => {
    e.preventDefault();
    if (!$('#userInput').value.trim()) return toast('Entre ton pseudo Letterboxd.', true);
    S.lib = S.lib || {}; S.lib.username = null;
    await syncRSS(false);
  };
  $('#syncBtn').onclick = () => syncRSS(false);
  $('#yearSel').onchange = e => { S.year = e.target.value; renderAll(); };
  $('#tabs').onclick = e => { const b = e.target.closest('button'); if (b) showTab(NAV_LAST[b.dataset.group] || $(`#subtabs [data-in="${b.dataset.group}"]`).dataset.tab); };
  $('#subtabs').onclick = e => { const b = e.target.closest('button'); if (b) showTab(b.dataset.tab); };
  const fromHash = location.hash.slice(1);
  if ($$('#subtabs button').some(b => b.dataset.tab === fromHash)) showTab(fromHash, true);
  $('#recoBtn').onclick = async () => {
    if (S.status?.running) return toast('Attends la fin de la récupération des fiches film : le modèle a besoin de toutes tes notes.', true);
    $('#recoBtn').disabled = true;
    try { await api('reco', { method: 'POST' }); pollReco(); }
    catch (e) {
      $('#recoBtn').disabled = false;
      toast(e.message === 'inconnu' ? 'Le serveur de l’appli est une ancienne version : ferme la fenêtre et relance le raccourci.' : e.message, true, 8000);
    }
  };
  $('#recoSrc').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    RS.src = b.dataset.v; RS.limit = 48;
    $$('#recoSrc button').forEach(x => x.classList.toggle('on', x === b));
    recoGrid();
  };
  ['#fGenre', '#fDecade', '#fRuntime', '#fSort'].forEach(id => $(id).onchange = () => { RS.limit = 48; recoGrid(); });
  $('[data-panel="reco"]').addEventListener('click', e => {
    const h = e.target.closest('[data-hide]');
    if (h) {
      const set = hiddenSet(); set.add(h.dataset.hide);
      localStorage.setItem('lbx-hidden', JSON.stringify([...set]));
      RS.list = RS.list.filter(c => c.slug !== h.dataset.hide); $('#tip').hidden = true; recoGrid();
    }
    if (e.target.id === 'moreBtn') { RS.limit += 48; recoGrid(); }
    if (e.target.id === 'unhide') { e.preventDefault(); localStorage.removeItem('lbx-hidden'); S.rendered.reco = false; renderTab('reco'); }
  });
  $('#spinBtn').onclick = $('#spinHub').onclick = () => spin();
  $('#wheelRange').onclick = e => {
    const b = e.target.closest('button'); if (!b || W.spinning) return;
    W.n = +b.dataset.v; $$('#wheelRange button').forEach(x => x.classList.toggle('on', x === b));
    if (W.top) buildWheel();
  };
  $('#wheelUnseen').onchange = () => { if (W.top && !W.spinning) buildWheel(); };
  $('[data-panel="wheel"]').addEventListener('click', async e => {
    if (e.target.closest('[data-respin]')) return spin();
    const h = e.target.closest('[data-hist]');
    if (h && !W.spinning) {
      const f = W.top.films.find(x => x.slug === h.dataset.hist);
      if (f) { setTicker(f, true); showWheelResult(f, await api('film?slug=' + encodeURIComponent(f.slug)).catch(() => null)); }
    }
  });
  // quiz
  const segPick = (sel, fn) => $(sel).onclick = e => { const b = e.target.closest('button'); if (!b) return; $$(sel + ' button').forEach(x => x.classList.toggle('on', x === b)); fn(b.dataset.v); };
  segPick('#quizMode', v => {
    Q.mode = v;
    if ((v === 'still' || v === 'cast') && Q.pool === '100') { Q.pool = 'pop'; $$('#quizPool button').forEach(b => b.classList.toggle('on', b.dataset.v === 'pop')); } // le choix conseillé pour ce mode
    quiz();
  });
  segPick('#quizPool', v => { Q.pool = v; quiz(); });
  segPick('#quizLevel', v => { Q.level = v; quiz(); });
  $('#quizStart').onclick = startQuiz;
  $('#qChoices').onclick = e => { const b = e.target.closest('[data-a]'); if (b) answer(+b.dataset.a); };
  document.addEventListener('click', e => { const b = e.target.closest('[data-quit]'); if (b) quitGame(b.dataset.quit); });
  $('#qNext').onclick = nextQ;
  $('#qHint').onclick = () => { if (Q.answered || !Q.cur) return; Q.hint = true; $('#qHint').disabled = true; $('#qHintText').textContent = 'Réalisé par ' + Q.cur.m.directors.join(', '); };
  $('#quizEnd').onclick = e => {
    const a = e.target.closest('[data-q]')?.dataset.q;
    if (a === 'again') startQuiz();
    if (a === 'setup') { $('#quizEnd').hidden = true; $('#quizSetup').hidden = false; quiz(); }
  };
  document.addEventListener('keydown', e => {
    if (S.tab !== 'quiz' || $('#quizGame').hidden || e.target.matches?.('input, select, textarea')) return;
    if (/^[1-4]$/.test(e.key) && !Q.answered) answer(+e.key - 1);
    else if (e.key === 'Enter' && Q.answered) { e.preventDefault(); nextQ(); }
  });
  // défi top 500
  $('#chalBody').addEventListener('click', e => { const g = e.target.closest('[data-goto]'); if (g) showTab(g.dataset.goto); });
  // classement (duels)
  $('#duelArena').onclick = e => { const b = e.target.closest('[data-vote]'); if (b) vote(+b.dataset.vote); };
  $('#duelSkip').onclick = () => vote(-1);
  $('#duelAll').onclick = () => { DU.showAll = true; renderRanking(); };
  $('#duelReset').onclick = () => {
    if (!confirm('Effacer tous tes duels et repartir de tes notes ?')) return;
    localStorage.removeItem(DUEL_KEY); DU.st = null; RS.model = null; S.rendered.reco = false; duel();
  };
  document.addEventListener('keydown', e => {
    if (S.tab !== 'duel' || e.target.matches?.('input, select, textarea') || !DU.pair) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); vote(0); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); vote(1); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); vote(-1); }
  });
  // mon année
  $('#wrapYear').onchange = e => { WR.year = e.target.value; S.rendered.awards = false; drawWrapped(); };
  if (window.LBX_NATIVE) {
    $('#wrapDl').textContent = $('#personaDl').textContent = $('#awDl').textContent = '↗ Partager / enregistrer l\'image';
    $('#wrapCopy').hidden = $('#personaCopy').hidden = $('#awCopy').hidden = true;
    $('#story [data-st="share"]').textContent = '↗ Partager';
    $('#wrapHelp').textContent = "Ouvre le menu de partage d'Android : enregistre l'image dans ta galerie ou envoie-la directement.";
  }
  $('#wrapDl').onclick = () => saveCanvas($('#wrapCv'), `mon-annee-${WR.year}-letterboxd.png`);
  $('#wrapCopy').onclick = () => copyCanvas($('#wrapCv'));
  $('#personaDl').onclick = () => saveCanvas($('#personaCv'), 'mon-profil-cinephile.png');
  $('#personaCopy').onclick = () => copyCanvas($('#personaCv'));
  // palmarès
  $('#awDl').onclick = () => saveCanvas($('#awCv'), `mon-palmares-${WR.year}.png`);
  $('#awCopy').onclick = () => copyCanvas($('#awCv'));
  $('#awYear').onchange = e => { WR.year = e.target.value; S.rendered.wrapped = false; awards(); };
  $('#awBody').onclick = e => { const b = e.target.closest('[data-aw]'); if (b) awVote(b.dataset.aw, b.dataset.id); };
  // story
  $('#storyBtn').onclick = storyOpen;
  $('#story').onclick = e => { const b = e.target.closest('[data-st]'); if (b) storyAct(b.dataset.st); };
  document.addEventListener('keydown', e => {
    if ($('#story').hidden) return;
    const act = { ArrowRight: 'next', ArrowLeft: 'prev', Escape: 'close' }[e.key] || (e.key === ' ' && e.target.tagName !== 'BUTTON' ? 'pause' : null);
    if (act) { e.preventDefault(); storyAct(act); }
  });
  window.addEventListener('popstate', () => { if (!$('#story').hidden) storyHide(); }); // bouton Retour d'Android
  document.addEventListener('visibilitychange', () => { if (document.hidden && !$('#story').hidden && !ST.paused) storyAct('pause'); });
  // carte du monde
  $('#worldMap').onclick = e => { const p = e.target.closest('[data-cc]'); if (p?.dataset.cc) openCountry(p.dataset.cc); };
  $('#mapLegend').onclick = e => { const b = e.target.closest('[data-cc]'); if (b) openCountry(b.dataset.cc); };
  $('#mapSel').onchange = e => { if (e.target.value) openCountry(e.target.value); };
  $('#mapRandom').onclick = randomCountry;
  // plus ou moins ?
  $('#linkBody').onclick = e => { const b = e.target.closest('[data-lk]'); if (b && !b.disabled) linkAct(b); };
  // objectifs
  $('#goalForm').onsubmit = e => { e.preventDefault(); goalAdd(); };
  $('#goType').onchange = $('#goWhen').onchange = $('#goGenre').onchange = goalSuggest;
  $('#goalList').onclick = e => {
    const b = e.target.closest('[data-goal]'); if (!b) return;
    const list = goalsGet(), g = list.find(x => goalId(x) === b.dataset.goal); if (!g) return;
    if (b.dataset.act === 'again') { const p = goalAgain(g.period); goalsPut([...list.filter(x => goalId(x) !== goalId({ ...g, period: p })), { type: g.type, arg: g.arg, target: g.target, period: p }]); toast(`Objectif repris pour ${goalWhen(p)}.`); }
    else goalsPut(list.filter(x => x !== g));
  };
  // ce soir, watchlist, rappel
  $('#tnOpts').onclick = e => { const b = e.target.closest('[data-tn]'); if (!b) return; TN.pick[b.dataset.tn] = b.dataset.v; lsSet('lbx-tonight', TN.pick); TN.shown.clear(); tonight(); };
  $('#tnMore').onclick = tnRender;
  $('#wlFilters').onchange = () => { WLS.limit = 30; watchlistGrid(); };
  $('#wlHead').onclick = e => { if (e.target.id !== 'wlOld') return; e.preventDefault(); $('#wlSort').value = 'old'; watchlistGrid(); $('#wlFilters').scrollIntoView({ block: 'start' }); };
  $('#wlMore').onclick = e => { if (e.target.id === 'wlMoreBtn') { WLS.limit += 30; watchlistGrid(); } };
  $('#remSave').onclick = saveReminder;
  $('#remCancel').onclick = () => $('#remindDlg').close();
  $('#today').addEventListener('click', e => { if (e.target.id === 'remLink') { e.preventDefault(); openReminder(true).catch(err => toast(err.message, true)); } });
  $('#backupList').onclick = e => { const b = e.target.closest('[data-bk]'); if (b) restoreBackup(b.dataset.bk); };
  $('#backupNow').onclick = async () => { try { await backupNow(true); await renderBackups(); } catch (e) { toast('Sauvegarde impossible : ' + e.message, true, 8000); } };
  $('#backupClose').onclick = () => $('#backupDlg').close();
  $('#backupDlg').onclick = e => { if (e.target === $('#backupDlg')) $('#backupDlg').close(); };
  $('#obBackup a').onclick = e => { e.preventDefault(); openBackups(); };
  $('#healthRun').onclick = runHealth;
  $('#healthClose').onclick = () => $('#healthDlg').close();
  $('#aboutClose').onclick = () => $('#aboutDlg').close();
  $('#aboutDlg').onclick = e => { if (e.target === $('#aboutDlg')) $('#aboutDlg').close(); };
  $('#obAbout').onclick = e => { e.preventDefault(); openAbout(); };
  $('#healthDlg').onclick = e => { if (e.target === $('#healthDlg')) $('#healthDlg').close(); }; // clic à côté de la fenêtre
  $('#hiloBody').onclick = e => { const b = e.target.closest('[data-hl]'); if (!b) return; if (b.dataset.hl === 'start') hiloStart(b); else hiloAnswer(b.dataset.hl === 'up'); };
  document.addEventListener('keydown', e => {
    if (S.tab !== 'hilo' || !HL.on || e.target.matches?.('input, select, textarea')) return;
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); hiloAnswer(e.key === 'ArrowUp'); }
  });
  let t; $('#diarySearch').oninput = () => { clearTimeout(t); t = setTimeout(() => diary(dataset()), 150); };

  $('#transferInput').onchange = e => { importTransfer(e.target.files[0]); e.target.value = ''; };
  $('#obTransfer').onclick = e => { e.preventDefault(); $('#transferInput').click(); };
  $('#themes').onclick = e => { e.stopPropagation(); const b = e.target.closest('[data-theme]'); if (b) applyTheme(b.dataset.theme, true); };
  // entre amis
  $('#frForm').onsubmit = e => { e.preventDefault(); const u = $('#frUser').value.trim(); if (!u) return toast('Entre le pseudo Letterboxd de ton ami.', true); $('#frUser').value = ''; addFriendRSS(u); };
  $('#frZipBtn').onclick = () => $('#frZip').click();
  $('#frZip').onchange = e => { addFriendZip(e.target.files[0]); e.target.value = ''; };
  $('#frList').onclick = e => { const b = e.target.closest('[data-fr]'); if (!b) return; FR.sel = b.dataset.fr; localStorage.setItem('lbx-friend-sel', FR.sel); renderFriendChips(); renderFriend(); };
  $('#frBody').onclick = async e => {
    const b = e.target.closest('[data-fract]'); if (!b) return;
    const fr = FR.data?.[FR.sel]; if (!fr) return;
    if (b.dataset.fract === 'rss') addFriendRSS(fr.username);
    if (b.dataset.fract === 'zip') $('#frZip').click();
    if (b.dataset.fract === 'remove' && confirm(`Retirer @${fr.username} de tes amis ? (Seulement dans cette appli.)`)) {
      await api('friend/remove', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: fr.id }) }).catch(err => toast(err.message, true));
      await loadFriends(); renderFriendChips(); renderFriend();
    }
  };

  $('#menuBtn').onclick = e => { e.stopPropagation(); $('#menu').hidden = !$('#menu').hidden; };
  document.addEventListener('click', () => $('#menu').hidden = true);
  $('#menu').onclick = async e => {
    const act = e.target.dataset.act;
    if (act === 'import') input.click();
    if (act === 'send') exportTransfer();
    if (act === 'receive') $('#transferInput').click();
    if (act === 'widget') {
      if (window.LBX_NATIVE) toast("Sur l'écran d'accueil : appui long sur un espace vide → Widgets → Letterboxd Stats.", false, 9000);
      else api('open-widget', { method: 'POST' }).catch(err => toast(err.message, true));
    }
    if (act === 'health') { openHealth(); if (Date.now() - (lsGet('lbx-health', null)?.at || 0) > 60e3) runHealth(); }
    if (act === 'backups') openBackups();
    if (act === 'about') openAbout();
    if (act === 'reminder') openReminder().catch(err => toast(err.message, true));
    if (act === 'retry') { await api('enrich?retry=1', { method: 'POST' }); startPolling(); toast('Enrichissement relancé.'); }
    if (act === 'reset' && confirm('Effacer ton journal importé de cette appli ? (Ton compte Letterboxd n’est pas touché.)')) {
      try { await api('reset', { method: 'POST' }); S.year = 'all'; FR.data = null;
        if ((await BK.list()).files.length && confirm('Effacer aussi les sauvegardes automatiques ? Sans elles, tu ne pourras plus revenir en arrière.')) { await BK.clear(); localStorage.removeItem('lbx-backup'); }
        await refresh(); } catch (err) { toast(err.message, true); }
    }
  };

  // infobulles du calendrier et des affiches
  const tip = $('#tip');
  document.addEventListener('mouseover', e => { const el = e.target.closest('[data-tip]'); if (!el) return tip.hidden = true; tip.textContent = el.dataset.tip; tip.hidden = false; });
  document.addEventListener('mousemove', e => { if (!tip.hidden) { tip.style.left = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8) + 'px'; tip.style.top = (e.clientY + 16) + 'px'; } });

  if (!window.lbxReady) setInterval(() => fetch('/api/ping').catch(() => { }), 15000); // PC : garde le serveur en vie tant que la fenêtre est ouverte
}

/* ===== Aujourd'hui : film du jour, série de jours, badges ===== */
const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const lsSet = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (k, n) => { const d = new Date(k + 'T12:00:00'); d.setDate(d.getDate() + n); return dayKey(d); };
const dayDiff = (a, b) => Math.round((new Date(a + 'T12:00:00') - new Date(b + 'T12:00:00')) / 864e5);
const hashStr = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 2 ** 32; };
const DAILY_REROLLS = 3, STREAK_DUELS = 10;

// quiz terminés et duels votés, jour par jour (comptent pour la série)
function logActivity(kind) {
  const a = lsGet('lbx-activity', {}), d = dayKey(), o = a[d] ||= {};
  const before = isActiveDay(o);
  o[kind] = (o[kind] || 0) + 1;
  lsSet('lbx-activity', a);
  renderToday();
  if (!before && isActiveDay(o)) {
    const n = streakInfo().cur;
    toast(`🔥 Journée validée : série de ${n} jour${n > 1 ? 's' : ''} !`);
    pushWidget();
    setTimeout(checkBadges, 4600); // l'annonce d'un badge débloqué passe après
  } else checkBadges();
}
const isActiveDay = o => (o?.quiz || 0) >= 1 || (o?.duels || 0) >= STREAK_DUELS;
// pour le widget Android : il recalcule lui-même, au jour le jour, si la série est validée, à prolonger ou cassée
function streakSummary() {
  const st = streakInfo();
  return { asOf: dayKey(), cur: st.cur, today: st.today, best: st.best, jokerReady: !!st.jokerReady };
}

// série : jours d'affilée avec un film au journal, un quiz ou 10 duels.
// Un joker par semaine : un seul jour manqué ne casse pas la série s'il n'y en a pas eu d'autre dans les 7 jours.
function streakInfo() {
  const active = new Set(S.lib.diary.map(e => e.watchedDate));
  for (const [d, o] of Object.entries(lsGet('lbx-activity', {}))) if (isActiveDay(o)) active.add(d);
  const today = dayKey(), days = [...active].filter(d => d <= today).sort();
  const res = { cur: 0, best: 0, today: active.has(today), jokers: new Set(), active };
  if (!days.length) return res;
  let cur = 0, lastJoker = null, d = days[0];
  while (d <= today) {
    if (active.has(d)) cur++;
    else if (d === today) { /* journée en cours : rien de perdu */ }
    else if (cur > 0 && active.has(addDays(d, 1)) && (!lastJoker || dayDiff(d, lastJoker) >= 7)) { lastJoker = d; res.jokers.add(d); }
    else if (cur > 0 && addDays(d, 1) === today && (!lastJoker || dayDiff(d, lastJoker) >= 7)) { lastJoker = d; res.jokers.add(d); } // hier manqué : sauvable aujourd'hui
    else cur = 0;
    res.best = Math.max(res.best, cur);
    d = addDays(d, 1);
  }
  res.cur = cur;
  res.jokerReady = !lastJoker || dayDiff(today, lastJoker) >= 7;
  return res;
}

// film du jour : parmi les films pas vus les plus prometteurs pour toi, le même toute la journée
function dailyPool() {
  RS.model ||= fitModel();
  const { seen } = wheelLibrary(), hidden = hiddenSet(), pool = new Map();
  const wlSlugs = new Set(S.lib.watchlist.map(w => w.slug).filter(Boolean));
  const add = slug => {
    const m = S.meta[slug];
    if (!slug || !m?.avgRating || seen.has(slug) || hidden.has(slug) || pool.has(slug)) return;
    pool.set(slug, { slug, m, wl: wlSlugs.has(slug), p: RS.model ? predict(RS.model, m).p : m.avgRating });
  };
  for (const c of S.reco?.candidates || []) add(c.slug);
  for (const s of wlSlugs) add(s);
  return [...pool.values()].sort((a, b) => b.p - a.p);
}
function dailyFilm(reroll) {
  const today = dayKey(), st = lsGet('lbx-daily', { days: {} }), cur = st.days[today];
  if (cur && !reroll) return cur;
  const recent = new Set(Object.entries(st.days).filter(([d]) => d >= addDays(today, -90)).map(([, v]) => v.slug));
  const pool = dailyPool().filter(x => !recent.has(x.slug)).slice(0, 25);
  if (!pool.length) return null;
  const rerolls = cur ? cur.rerolls + 1 : 0;
  const pick = pool[Math.floor(hashStr(today + '#' + rerolls) ** 2 * pool.length)]; // les mieux classés sortent plus souvent
  st.days[today] = { slug: pick.slug, rerolls };
  lsSet('lbx-daily', st);
  return st.days[today];
}
// films du jour regardés dans les 7 jours qui ont suivi
function dailyWatched() {
  const keyOf = new Map(Object.values(S.lib.films).filter(f => f.slug).map(f => [f.slug, f.key]));
  const dates = new Map();
  for (const e of S.lib.diary) (dates.get(e.key) || dates.set(e.key, []).get(e.key)).push(e.watchedDate);
  return Object.entries(lsGet('lbx-daily', { days: {} }).days).filter(([d, v]) => {
    const k = keyOf.get(v.slug);
    return k && (dates.get(k) || []).some(w => w >= d && w <= addDays(d, 7));
  }).length;
}

function renderToday() {
  const el = $('#today'); if (!el || !S.lib) return;
  const today = dayKey(), st = streakInfo(), act = lsGet('lbx-activity', {})[today] || {};
  const pick = dailyFilm(false), m = pick && S.meta[pick.slug];
  const { seen } = wheelLibrary();
  // 14 derniers jours
  const dots = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13)).map(d => {
    const cls = st.active.has(d) ? 'on' : st.jokers.has(d) ? 'joker' : d === today ? 'now' : '';
    const lbl = new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' });
    return `<i class="${cls}" data-tip="${lbl}${cls === 'on' ? ' · validé' : cls === 'joker' ? ' · joker utilisé' : d === today ? " · aujourd'hui" : ''}"></i>`;
  }).join('');
  const todo = st.today ? `<span class="ok">✓ Journée validée</span>`
    : `<span>Pour ${st.cur ? 'prolonger' : 'lancer'} ta série aujourd'hui : regarde un film, fais un <a href="#" data-goto-tab="quiz">quiz</a> ou <a href="#" data-goto-tab="duel">${STREAK_DUELS} duels</a>${act.duels ? ` (${act.duels}/${STREAK_DUELS})` : ''}.${REM.on === false ? ' <a href="#" id="remLink">Me le rappeler le soir</a>' : ''}</span>`;
  let film;
  if (!pick || !m) {
    film = `<div class="dfilm empty-film"><div><div class="lab">🎬 Film du jour</div><p class="muted">${RS.model ? 'Lance une recherche dans l’onglet <a href="#" data-goto-tab="reco">Pour toi ✦</a> ou remplis ta watchlist : le film du jour est choisi parmi ces films.' : 'Il faut quelques films notés (et leurs fiches récupérées) pour choisir un film pour toi.'}</p></div></div>`;
  } else {
    const watched = seen.has(pick.slug);
    const cand = (S.reco?.candidates || []).find(c => c.slug === pick.slug);
    const why = RS.model ? reasons({ m, sources: cand?.sources || [], pr: predict(RS.model, m) }).slice(0, 2) : [];
    const p = RS.model ? predict(RS.model, m).p : null;
    film = `<div class="dfilm">
      <a href="https://letterboxd.com/film/${esc(pick.slug)}/" target="_blank" rel="noopener">${poster(m)}</a>
      <div style="min-width:0">
        <div class="lab">🎬 Film du jour</div>
        <h2>${esc(m.title)}<span>${m.year || ''}</span></h2>
        <div class="meta">${[m.directors?.length ? 'de ' + esc(m.directors.join(', ')) : '', m.runtime ? m.runtime + ' min' : '', esc((m.genres || []).slice(0, 2).join(', '))].filter(Boolean).join(' · ')}</div>
        <div class="chips">${watched ? '<span class="chip seen">✓ Vu, bien joué !</span>' : ''}${p != null && !watched ? `<span class="chip pred">≈ ${comma(p, 1)} ★ pour toi</span>` : ''}<span class="chip">public ${comma(m.avgRating, 1)} ★</span>${S.lib.watchlist.some(w => w.slug === pick.slug) ? '<span class="chip wl">dans ta watchlist</span>' : ''}</div>
        ${why.length && !watched ? `<ul class="why">${why.map(r => `<li>${r}</li>`).join('')}</ul>` : ''}
        <div class="row"><a class="btn" href="https://letterboxd.com/film/${esc(pick.slug)}/" target="_blank" rel="noopener">Voir sur Letterboxd</a>${!watched && pick.rerolls < DAILY_REROLLS ? `<button class="btn ghost" data-daily-reroll data-tip="Encore ${DAILY_REROLLS - pick.rerolls} changement${DAILY_REROLLS - pick.rerolls > 1 ? 's' : ''} aujourd'hui">↻ Un autre</button>` : ''}</div>
        <p class="sub hint">${watched ? 'Il compte pour le badge « Bon conseil ».' : 'Regarde-le dans les 7 jours et note-le sur Letterboxd : il comptera pour le badge « Bon conseil ».'}</p>
      </div>
    </div>`;
  }
  el.innerHTML = `${film}
    <div class="dstreak">
      <div class="lab">Ta série</div>
      <div class="flame ${st.today ? 'lit' : ''}">🔥<b>${st.cur}</b><small>jour${st.cur > 1 ? 's' : ''} d'affilée</small></div>
      <div class="dots">${dots}</div>
      <div class="sub">${todo}</div>
      <div class="sub">Record : <b>${st.best}</b> jour${st.best > 1 ? 's' : ''} · ${st.jokerReady ? '🃏 Joker disponible : un jour manqué ne casse pas la série.' : '🃏 Joker utilisé cette semaine.'}</div>
    </div>`;
}

/* ---------- Badges ---------- */
const BMEDALS = [['bronze', '🥉'], ['argent', '🥈'], ['or', '🥇']];
const BADGES = [
  { id: 'films', ic: '🎬', nm: 'Cinéphage', d: 'Films vus', goals: [50, 250, 1000], v: c => c.films.length },
  { id: 'hours', ic: '⏱️', nm: "Temps d'écran", d: 'Heures de film', goals: [100, 500, 1500], v: c => Math.floor(c.mins / 60) },
  { id: 'rated', ic: '⭐', nm: 'Juge', d: 'Films notés', goals: [50, 250, 1000], v: c => c.films.filter(f => f.r).length },
  { id: 'five', ic: '💎', nm: "Chefs-d'œuvre", d: 'Films notés 5 ★', goals: [5, 25, 100], v: c => c.films.filter(f => f.r === 5).length },
  { id: 'liked', ic: '❤️', nm: "Cœur d'artichaut", d: 'Coups de cœur', goals: [10, 50, 200], v: c => c.films.filter(f => f.liked).length + c.diary.filter(e => e.liked && !c.likedKeys.has(e.key)).length },
  { id: 'reviews', ic: '✍️', nm: 'Plume', d: 'Critiques écrites', goals: [1, 10, 50], v: c => c.diary.filter(e => e.review).length },
  { id: 'rewatch', ic: '🔁', nm: 'Encore une fois', d: 'Revisionnages', goals: [5, 25, 100], v: c => c.diary.filter(e => e.rewatch).length },
  { id: 'countries', ic: '🌍', nm: 'Globe-trotter', d: 'Pays différents', goals: [10, 25, 50], v: c => new Set(c.m.flatMap(m => m.countries || [])).size },
  { id: 'langs', ic: '💬', nm: 'Polyglotte', d: 'Langues différentes', goals: [5, 12, 25], v: c => new Set(c.m.map(m => m.language).filter(Boolean)).size },
  { id: 'genres', ic: '🎭', nm: 'Touche-à-tout', d: 'Genres différents', goals: [8, 14, 19], v: c => new Set(c.m.flatMap(m => m.genres || [])).size },
  { id: 'decades', ic: '🕰️', nm: 'Voyageur du temps', d: 'Décennies de sortie différentes', goals: [5, 8, 11], v: c => new Set(c.m.filter(m => m.year).map(m => Math.floor(m.year / 10))).size },
  { id: 'old', ic: '📼', nm: 'Archéologue', d: 'Films sortis avant 1960', goals: [1, 10, 30], v: c => c.m.filter(m => m.year && m.year < 1960).length },
  { id: 'director', ic: '🎥', nm: 'Fidèle', d: 'Films d’un même réalisateur', goals: [3, 6, 10], v: c => Math.max(0, ...countBy(c.m, m => m.directors || []).map(x => x[1])) },
  { id: 'long', ic: '🏔️', nm: 'Endurance', d: 'Minutes du plus long film vu', goals: [150, 180, 240], v: c => Math.max(0, ...c.m.map(m => m.runtime || 0)) },
  { id: 'marathon', ic: '🍿', nm: 'Marathon', d: 'Films vus le même jour', goals: [2, 3, 5], v: c => Math.max(0, ...countBy(c.diary, e => [e.watchedDate]).map(x => x[1])) },
  { id: 'month', ic: '📅', nm: 'Boulimique', d: 'Films vus le même mois', goals: [10, 20, 31], v: c => Math.max(0, ...countBy(c.diary, e => [e.watchedDate.slice(0, 7)]).map(x => x[1])) },
  { id: 'top500', ic: '🏅', nm: 'Classiques', d: 'Films du Top 500 Letterboxd vus', goals: [25, 100, 250], v: c => c.top500 },
  { id: 'streak', ic: '🔥', nm: 'Régulier', d: 'Record de jours d’affilée', goals: [7, 30, 100], v: c => c.streak.best },
  { id: 'daily', ic: '🎯', nm: 'Bon conseil', d: 'Films du jour regardés (dans les 7 jours)', goals: [1, 5, 20], v: c => c.daily },
  { id: 'quiz', ic: '🧠', nm: 'Quiz', d: 'Parties de quiz terminées', goals: [1, 10, 50], v: c => c.quiz },
  { id: 'duels', ic: '⚔️', nm: 'Arbitre', d: 'Duels votés dans Mon classement', goals: [50, 250, 1000], v: c => c.duels },
];
function badgeContext() {
  const last = {}; for (const e of S.lib.diary) if (e.rating) last[e.key] = e.rating;
  const films = Object.values(S.lib.films).filter(f => f.watched).map(f => ({ ...f, r: f.rating ?? last[f.key] ?? null, m: f.slug ? S.meta[f.slug] : null }));
  const inDiary = new Set(S.lib.diary.map(e => e.key));
  const views = [...S.lib.diary.map(e => S.lib.films[e.key]), ...films.filter(f => !inDiary.has(f.key))].filter(Boolean);
  const { seen } = wheelLibrary();
  const act = Object.values(lsGet('lbx-activity', {}));
  return {
    films, diary: S.lib.diary, m: films.map(f => f.m).filter(Boolean), likedKeys: new Set(films.filter(f => f.liked).map(f => f.key)),
    mins: views.reduce((s, f) => s + ((f.slug && S.meta[f.slug]?.runtime) || 0), 0),
    top500: W.top ? W.top.films.filter(f => seen.has(f.slug)).length : null,
    streak: streakInfo(), daily: dailyWatched(),
    quiz: act.reduce((s, o) => s + (o.quiz || 0), 0), duels: duelState().total || 0,
  };
}
function badgeStates() {
  const c = badgeContext();
  return BADGES.map(b => {
    const v = b.v(c);
    const lvl = v == null ? 0 : b.goals.filter(g => v >= g).length;
    return { ...b, val: v, lvl, next: b.goals[lvl] ?? null };
  });
}
// badges débloqués depuis la dernière fois : petite annonce
function checkBadges() {
  if (!S.lib || !Object.keys(S.lib.films).length) return;
  if (!W.top && !checkBadges.waited) { checkBadges.waited = true; api('top500').then(t => { W.top = t; }).catch(() => { }).finally(checkBadges); return; } // une seule annonce au premier lancement
  const st = badgeStates(), got = lsGet('lbx-badges', null), first = got == null, now = new Date().toISOString().slice(0, 10);
  const store = got || {}, fresh = [];
  for (const b of st) for (let i = 0; i < b.lvl; i++) { const k = `${b.id}:${i}`; if (!store[k]) { store[k] = now; fresh.push([b, i]); } }
  if (!fresh.length) return;
  lsSet('lbx-badges', store);
  S.rendered.badges = false;
  if ($('[data-panel="badges"]') && !$('[data-panel="badges"]').hidden) badgesTab();
  if (first) toast(`🏅 ${fresh.length} badges débloqués d'un coup grâce à ton historique ! Va voir l'onglet Badges.`, false, 8000);
  else { const [b, i] = fresh.at(-1); toast(`${BMEDALS[i][1]} Nouveau badge : ${b.ic} ${b.nm} (${BMEDALS[i][0]})${fresh.length > 1 ? ` et ${fresh.length - 1} autre${fresh.length > 2 ? 's' : ''}` : ''} !`, false, 7000); }
}
function badgesTab() {
  if (!W.top) { api('top500').then(t => { W.top = t; S.rendered.badges = false; if (S.tab === 'badges') renderTab('badges'); }).catch(() => { }); }
  const st = badgeStates(), got = lsGet('lbx-badges', {});
  const total = BADGES.length * 3, have = st.reduce((s, b) => s + b.lvl, 0);
  const close = st.filter(b => b.next != null && b.val != null).map(b => ({ ...b, pct: b.val / b.next })).sort((a, b) => b.pct - a.pct).slice(0, 3);
  $('#badgeHead').innerHTML = `<div class="bhead">
    <div><div class="big">${have}<small> / ${total}</small></div><div class="sub">médailles · ${st.filter(b => b.lvl === 3).length} badge${st.filter(b => b.lvl === 3).length > 1 ? 's' : ''} en or</div></div>
    <div class="cbar"><div style="width:${100 * have / total}%"></div></div>
    ${close.length ? `<div class="sub">Presque : ${close.map(b => `${b.ic} <b>${esc(b.nm)}</b> ${BMEDALS[b.lvl][1]} encore ${fmt(b.next - b.val)}`).join(' · ')}</div>` : '<div class="sub">Tout est en or. Respect.</div>'}
  </div>`;
  $('#badgeGrid').innerHTML = st.map(b => {
    const date = b.lvl ? got[`${b.id}:${b.lvl - 1}`] : null;
    const prev = b.lvl ? b.goals[b.lvl - 1] : 0;
    const pct = b.next == null ? 100 : b.val == null ? 0 : Math.max(0, Math.min(100, 100 * (b.val - prev) / (b.next - prev)));
    return `<div class="bdg lvl${b.lvl}">
      <div class="bic">${b.ic}${b.lvl ? `<span>${BMEDALS[b.lvl - 1][1]}</span>` : ''}</div>
      <div class="bnm">${esc(b.nm)}</div>
      <div class="bd">${esc(b.d)}</div>
      <div class="cbar"><div style="width:${pct}%"></div></div>
      <div class="bv">${b.val == null ? 'chargement…' : b.next == null ? `${fmt(b.val)} · tout débloqué` : `${fmt(b.val)} / ${fmt(b.next)} pour ${BMEDALS[b.lvl][1]}`}</div>
      ${date ? `<div class="bdate">depuis le ${new Date(date + 'T12:00:00').toLocaleDateString('fr-FR')}</div>` : ''}
    </div>`;
  }).join('');
}

/* ---------- Images à partager ---------- */
const canvasBlob = cv => new Promise(ok => cv.toBlob(ok, 'image/png'));
async function saveCanvas(cv, name) {
  if (window.LBX_SAVE_IMAGE) {
    try { await window.LBX_SAVE_IMAGE(await canvasBlob(cv), name); }
    catch (err) { toast('Partage impossible : ' + err.message, true); }
    return;
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(await canvasBlob(cv));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  toast('Image enregistrée dans ton dossier Téléchargements.');
}
async function copyCanvas(cv) {
  try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': canvasBlob(cv) })]); toast('Image copiée : colle-la où tu veux avec Ctrl+V.'); }
  catch (err) { toast('Copie impossible : ' + err.message, true); }
}
const filmTile = (m, sub) => `<a class="pf" href="https://letterboxd.com/film/${esc(m.slug)}/" target="_blank" rel="noopener">${poster(m)}<div class="t">${esc(m.title)}<span>${m.year || ''}</span></div><div class="s">${sub}</div></a>`;

/* ---------- Dessin des images (palmarès, story) ---------- */
const INK = { bg: '#14181c', tile: '#20262d', text: '#e8ecef', sub: '#a7b4c1', ter: '#7c8996', o: '#ff8000', g: '#00e054', b: '#40bcf4' };
function canvasKit(g) {
  emojiCanvas(g);
  const k = {
    g,
    font: (w, s) => { g.font = `${w} ${s}px "Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif`; },
    txt: (s, x, y, color = INK.text, align = 'left') => { g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y); },
    cut: (s, w) => { s = String(s); if (g.measureText(s).width <= w) return s; while (s.length > 1 && g.measureText(s + '…').width > w) s = s.slice(0, -1); return s.trimEnd() + '…'; },
    // plusieurs lignes au plus, la dernière coupée si besoin
    lines: (s, w, max) => {
      const out = [''];
      for (const x of String(s).split(' ')) { const c = (out.at(-1) + ' ' + x).trim(); if (!out.at(-1) || out.length === max || g.measureText(c).width <= w) out[out.length - 1] = c; else out.push(x); }
      return out.map(l => k.cut(l, w));
    },
    fitFont: (s, w, size, max) => { do k.font(w, size); while (g.measureText(s).width > max && (size -= 2) > 18); },
    cover: (im, x, y, w, h, r, name = '') => {
      g.save(); g.beginPath(); g.roundRect(x, y, w, h, r); g.clip(); g.fillStyle = INK.tile; g.fillRect(x, y, w, h);
      if (im) { const s = Math.max(w / im.width, h / im.height); g.drawImage(im, x + (w - im.width * s) / 2, y + (h - im.height * s) / 2, im.width * s, im.height * s); }
      else if (name) { const z = Math.max(16, w / 9); k.font(600, z); k.lines(name, w - 20, 4).forEach((l, i) => k.txt(l, x + w / 2, y + h / 2 - z + i * z * 1.25, INK.sub, 'center')); }
      g.restore();
    },
    bg: (W, H, halos) => {
      g.fillStyle = INK.bg; g.fillRect(0, 0, W, H);
      for (const [x, y, c, a = .18] of halos) {
        const r = W * .62, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${c},${a})`); gr.addColorStop(1, `rgba(${c},0)`);
        g.fillStyle = gr; g.fillRect(0, 0, W, H);
      }
    },
    // apparition : p va de 0 à 1
    show: (p, draw, dy = 50) => { if (p <= 0) return; g.save(); g.globalAlpha *= p; g.translate(0, (1 - p) * dy); draw(); g.restore(); },
  };
  g.textBaseline = 'alphabetic';
  return k;
}
const HALO = { o: '255,128,0', g: '0,224,84', b: '64,188,244' };
const titleOf = o => o.m?.title || o.f.name;

/* ===== Mon palmarès ===== */
// Les nommés sortent des notes de l'année ; le choix du gagnant revient à toi.
const AWARDS = [
  { id: 'best', ic: '🏆', nm: "Film de l'année", d: 'Tes films les mieux notés', list: c => c.st.ranked.slice(0, 5), sub: o => stars(o.r) },
  { id: 'surprise', ic: '🎁', nm: 'Plus belle surprise', d: 'Bien mieux, pour toi, que ce que le public en disait', list: c => c.diff(1), sub: (o, who = 'toi') => `${who} ${comma(o.r, 1)} ★ · public ${comma(o.m.avgRating, 1)} ★` },
  { id: 'letdown', ic: '🎈', nm: 'Plus grosse déception', d: "Le public y croyait, toi pas vraiment", list: c => c.diff(-1), sub: (o, who = 'toi') => `${who} ${comma(o.r, 1)} ★ · public ${comma(o.m.avgRating, 1)} ★` },
  { id: 'oldie', ic: '📼', nm: 'Meilleure découverte du passé', d: 'Des films de plus de 20 ans, vus pour la première fois', list: c => c.fresh.filter(o => (o.m?.year || o.f.year) && c.y - (o.m?.year || o.f.year) > 20).slice(0, 5), sub: o => `${o.m?.year || o.f.year} · ${stars(o.r)}` },
  { id: 'gem', ic: '💎', nm: 'Pépite méconnue', d: 'Bien notés par toi, peu vus par les autres', list: c => c.st.ranked.filter(o => o.r >= 3.5 && o.m?.ratingCount && o.m.ratingCount < 300000).sort((a, b) => b.r - a.r || a.m.ratingCount - b.m.ratingCount).slice(0, 5), sub: o => `${stars(o.r)} · ${fmtK(o.m.ratingCount)} notes` },
  { id: 'director', ic: '🎥', nm: "Cinéaste de l'année", d: 'Au moins 2 films notés cette année', list: c => c.people('directors'), sub: p => `${p.n} films · ${comma(p.avg, 1)} ★ en moyenne` },
  { id: 'actor', ic: '🎭', nm: "Interprète de l'année", d: 'Au moins 2 films notés cette année', list: c => c.people('actors', 5), sub: p => `${p.n} films · ${comma(p.avg, 1)} ★ en moyenne` },
];
const awId = o => o.person ? o.name : o.f.key;
const awName = o => o.person ? o.name : titleOf(o);
function awardsData(y) {
  const st = wrapStats(y), first = new Set(st.entries.filter(e => !e.rewatch).map(e => e.key));
  const fresh = st.ranked.filter(o => first.has(o.f.key)); // les revisionnages ne sont pas des découvertes
  const c = {
    y: +y, st, fresh,
    diff: sign => fresh.filter(o => o.m?.avgRating && sign * (o.r - o.m.avgRating) >= .3).sort((a, b) => sign * ((b.r - b.m.avgRating) - (a.r - a.m.avgRating))).slice(0, 5),
    people: (field, top = 9) => {
      const by = new Map();
      for (const o of st.ranked) for (const n of (o.m?.[field] || []).slice(0, top)) (by.get(n) || by.set(n, []).get(n)).push(o);
      return [...by].filter(([, l]) => l.length > 1).map(([name, l]) => ({ person: true, name, n: l.length, avg: avg(l.map(o => o.r)), m: l[0].m, films: l }))
        .sort((a, b) => (b.avg + .15 * Math.min(b.n, 6)) - (a.avg + .15 * Math.min(a.n, 6))).slice(0, 5);
    },
  };
  const votes = lsGet('lbx-awards', {})[y] || {};
  // au moins deux nommés pour qu'il y ait un choix ; un gagnant sorti de la liste entre-temps n'est plus compté
  return AWARDS.map(a => ({ ...a, nominees: a.list(c) })).filter(a => a.nominees.length > 1)
    .map(a => ({ ...a, win: a.nominees.find(o => awId(o) === votes[a.id]) || null }));
}
function awVote(cat, id) {
  const all = lsGet('lbx-awards', {}), v = all[WR.year] ||= {};
  if (v[cat] === id) delete v[cat]; else v[cat] = id;
  lsSet('lbx-awards', all);
  S.rendered.wrapped = false;
  awards();
}
function awards() {
  const years = [...new Set(S.lib.diary.map(e => e.watchedDate.slice(0, 4)))].sort().reverse();
  WR.year = years.includes(WR.year) ? WR.year : years.includes(S.year) ? S.year : years[0];
  $('#awYear').innerHTML = years.map(y => `<option>${y}</option>`).join(''); $('#awYear').value = WR.year || '';
  const data = WR.year ? awardsData(WR.year) : [], done = data.filter(a => a.win).length;
  $('#awSub').textContent = data.length ? `Les nommés viennent de tes notes de ${WR.year}. À toi de choisir : ${done}\u00a0/\u00a0${data.length} catégories départagées.` : 'Il faut quelques films notés dans ton journal cette année-là pour avoir des nommés.';
  $('#awBar').style.width = (data.length ? 100 * done / data.length : 0) + '%';
  $('#awBody').innerHTML = data.map(a => `<div class="card awcat"><h3>${a.ic} ${esc(a.nm)}</h3><p class="sub">${esc(a.d)}</p>
    <div class="awlist">${a.nominees.map(o => { const on = a.win === o; return `<button class="awnom${on ? ' on' : ''}${a.win && !on ? ' off' : ''}" data-aw="${a.id}" data-id="${esc(awId(o))}" aria-pressed="${on}">${poster(o.m)}<b>${esc(awName(o))}</b><span>${a.sub(o)}</span>${on ? '<i>🏆</i>' : ''}</button>`; }).join('')}</div></div>`).join('');
  $('#awResult').hidden = !done;
  if (done) drawAwards(data.filter(a => a.win), WR.year);
}
async function drawAwards(list, y) {
  const token = WR.awToken = {};
  const [imgs] = await Promise.all([Promise.all(list.map(a => loadImg(a.win.m?.poster))), emojiReady()]);
  if (WR.awToken !== token) return;
  const k = canvasKit($('#awCv').getContext('2d')), W = 1080, P = 64;
  k.bg(W, 1350, [[120, 60, HALO.o], [980, 300, HALO.b], [540, 1420, HALO.g]]);
  k.font(800, 82); k.txt(`Mon palmarès ${y}`, P, 150);
  k.font(500, 28); k.txt(S.lib.username ? '@' + S.lib.username : 'en films', P, 196, INK.sub);
  const [a, ...rest] = list;
  k.cover(imgs[0], P, 240, 240, 360, 16, awName(a.win));
  const X = P + 284, TW = W - P - X;
  k.font(700, 26); k.txt(`${a.ic}  ${a.nm}`, X, 318, INK.o);
  k.font(800, 54); const ls = k.lines(awName(a.win), TW, 3); ls.forEach((l, i) => k.txt(l, X, 390 + i * 62));
  k.font(500, 28); k.txt(k.cut(a.sub(a.win, 'moi'), TW), X, 390 + ls.length * 62, INK.g);
  const cw = (W - 2 * P - 24) / 2;
  rest.forEach((r, i) => {
    const x = P + (i % 2) * (cw + 24), yy = 644 + Math.floor(i / 2) * 212;
    k.g.fillStyle = INK.tile; k.g.beginPath(); k.g.roundRect(x, yy, cw, 192, 18); k.g.fill();
    k.cover(imgs[i + 1], x + 16, yy + 16, 107, 160, 8);
    const tx = x + 142, tw = cw - 158;
    k.fitFont(`${r.ic} ${r.nm}`, 700, 21, tw); k.txt(`${r.ic} ${r.nm}`, tx, yy + 46, INK.o);
    k.font(700, 27); const l2 = k.lines(awName(r.win), tw, 2); l2.forEach((l, j) => k.txt(l, tx, yy + 86 + j * 32));
    k.fitFont(r.sub(r.win, 'moi'), 500, 20, tw); k.txt(r.sub(r.win, 'moi'), tx, yy + 92 + l2.length * 32, INK.sub);
  });
  k.font(500, 20); k.txt('Fait avec Letterboxd Stats', W / 2, 1318, INK.ter, 'center');
}

/* ===== Mon année en story ===== */
// Chaque écran est une fonction (k, t) : k dessine, t est le temps écoulé en secondes.
// L'image partagée est le même dessin, une fois l'animation terminée.
const ST = { slides: [], i: 0, t: 0, last: 0, raf: 0, paused: false, year: null, focus: null, open: 0 };
const SW = 1080, SH = 1920, ST_LEN = 6;
const ease = (t, from, len = .7) => { const x = Math.min(1, Math.max(0, (t - from) / len)); return 1 - (1 - x) ** 3; };
const CALM = matchMedia('(prefers-reduced-motion: reduce)');

async function storySlides(y) {
  const st = wrapStats(y), out = [];
  if (!st.entries.length) return out;
  const aw = awardsData(y), won = aw.filter(a => a.win), top = aw.find(a => a.id === 'best')?.win || st.ranked[0];
  const ord = [...st.entries].sort((a, b) => a.watchedDate.localeCompare(b.watchedDate));
  const first = st.films.find(o => o.f.key === ord[0].key);
  const others = st.ranked.filter(o => o.f.key !== top?.f.key).slice(0, 4);
  const dir = st.dir?.[1] > 1 ? st.dir : null;
  const dirFilms = dir ? st.ranked.concat(st.films.filter(o => !o.r)).filter(o => o.m?.directors?.includes(dir[0])).slice(0, 3) : [];
  const wall = st.ranked.concat(st.films.filter(o => !o.r)).filter(o => o.m?.poster).slice(0, 12);
  const year = new Set(st.films.map(o => o.f.key)), who = personaStats(f => year.has(f.key));
  const im = new Map();
  const need = [...wall, first, top, ...others, ...dirFilms, st.take?.o, ...won.map(a => a.win)].filter(Boolean);
  await Promise.all(need.map(async o => im.set(o.m?.poster, await loadImg(o.m?.poster))));
  const pic = o => im.get(o.m?.poster) || null, mid = SW / 2;
  const head = (k, t, s, color = INK.o) => k.show(ease(t, 0), () => { k.fitFont(s, 700, 46, SW - 140); k.txt(s, mid, 300, color, 'center'); });
  const name = (k, s, yy, size = 76, max = 2) => { k.font(800, size); const l = k.lines(s, SW - 160, max); l.forEach((x, i) => k.txt(x, mid, yy + i * size * 1.15, INK.text, 'center')); return yy + l.length * size * 1.15; };
  const small = (k, s, yy, color = INK.sub, size = 38) => { k.fitFont(s, 500, size, SW - 140); k.txt(s, mid, yy, color, 'center'); };
  const add = (label, halos, draw) => out.push({ label, draw: (k, t) => { k.bg(SW, SH, halos); draw(k, t); k.font(500, 26); k.txt(`${S.lib.username ? '@' + S.lib.username + ' · ' : ''}Letterboxd Stats`, mid, SH - 190, INK.ter, 'center'); } });

  add(`Mon année ${y} en films`, [[200, 300, HALO.o, .3], [900, 1500, HALO.b, .28]], (k, t) => {
    wall.forEach((o, i) => { const p = ease(t, .05 * i, .9); k.g.save(); k.g.globalAlpha = .3 * p; k.cover(pic(o), 30 + (i % 3) * 345, 60 + Math.floor(i / 3) * 460 + (1 - p) * 80, 330, 440, 18); k.g.restore(); });
    k.show(ease(t, .5), () => { k.font(700, 56); k.txt('Mon année', mid, 760, INK.text, 'center'); });
    k.show(ease(t, .8), () => { k.font(900, 340); k.txt(y, mid, 1060, INK.text, 'center'); });
    k.show(ease(t, 1.2), () => { k.font(700, 56); k.txt('en films', mid, 1170, INK.o, 'center'); });
  });
  add(`${st.films.length} films vus`, [[100, 500, HALO.g], [980, 1400, HALO.b]], (k, t) => {
    head(k, t, "Cette année, j'ai vu");
    const rows = [[st.films.length, st.films.length > 1 ? 'films' : 'film', INK.o], [Math.round(st.mins / 60), 'heures de cinéma', INK.g], [st.days, st.days > 1 ? 'jours avec un film' : 'jour avec un film', INK.b]];
    rows.forEach(([n, l, c], i) => k.show(ease(t, .4 + i * .6), () => {
      k.font(900, 230); k.txt(fmt(Math.round(n * ease(t, .4 + i * .6, 1.4))), mid, 640 + i * 380, c, 'center');
      k.font(600, 50); k.txt(l, mid, 715 + i * 380, INK.text, 'center');
    }));
  });
  add(`Premier film : ${titleOf(first)}`, [[900, 400, HALO.o], [200, 1500, HALO.g]], (k, t) => {
    head(k, t, 'Tout a commencé avec');
    k.show(ease(t, .4, .9), () => k.cover(pic(first), mid - 310, 390, 620, 930, 28, titleOf(first)), 90);
    k.show(ease(t, 1.1), () => { const e = name(k, titleOf(first), 1430, 68); small(k, `le ${+ord[0].watchedDate.slice(8)} ${MONTHS_L[+ord[0].watchedDate.slice(5, 7) - 1]}${first.r ? ' · ' + stars(first.r) : ''}`, e + 10, INK.g, 42); });
  });
  const mx = Math.max(...st.months), mi = st.months.indexOf(mx);
  if (st.months.filter(Boolean).length > 1) add(`Mois record : ${MONTHS_L[mi]}`, [[150, 1300, HALO.b, .26], [950, 350, HALO.g]], (k, t) => {
    head(k, t, 'Mon mois record', INK.b);
    k.show(ease(t, .3), () => { name(k, MONTHS_L[mi], 500, 150, 1); small(k, `${mx} visionnage${mx > 1 ? 's' : ''}`, 590, INK.b, 54); });
    st.months.forEach((n, i) => {
      const w = 66, x = 85 + i * 77, h = Math.max(6, 780 * n / mx * ease(t, .6 + i * .07, .9));
      k.g.fillStyle = i === mi ? INK.b : n ? '#3a6c8c' : '#2a323b'; k.g.beginPath(); k.g.roundRect(x, 1500 - h, w, h, [12, 12, 0, 0]); k.g.fill();
      k.font(600, 32); k.txt('JFMAMJJASOND'[i], x + w / 2, 1550, i === mi ? INK.text : INK.ter, 'center');
    });
  });
  if (dir) add(`Cinéaste : ${dir[0]}`, [[880, 1400, HALO.o], [180, 420, HALO.b]], (k, t) => {
    head(k, t, 'La personne derrière la caméra');
    k.show(ease(t, .3), () => { const e = name(k, dir[0], 470, 100); small(k, `${dir[1]} films vus`, e + 10, INK.g, 50); });
    const n = dirFilms.length, w = n === 3 ? 310 : 400, gap = 25, x0 = mid - (n * w + (n - 1) * gap) / 2;
    dirFilms.forEach((o, i) => k.show(ease(t, .8 + i * .2, .8), () => { k.cover(pic(o), x0 + i * (w + gap), 820, w, w * 1.5, 18, titleOf(o)); if (o.r) { k.font(600, 34); k.txt(stars(o.r), x0 + i * (w + gap) + w / 2, 820 + w * 1.5 + 52, INK.g, 'center'); } }, 90));
    if (st.gen) k.show(ease(t, 1.6), () => small(k, `Genre n° 1 : ${st.gen[0]} (${Math.round(100 * st.gen[1] / Math.max(1, st.withMeta))} % de mes films)`, 1610, INK.text, 40));
  });
  if (st.take && Math.abs(st.take.d) >= .5) add(`Désaccord : ${titleOf(st.take.o)}`, [[540, 900, st.take.d > 0 ? HALO.g : HALO.o, .24]], (k, t) => {
    const { o, d } = st.take;
    head(k, t, d > 0 ? 'J’ai adoré, pas les autres' : 'Les autres ont aimé, pas moi', d > 0 ? INK.g : INK.o);
    k.show(ease(t, .3, .9), () => k.cover(pic(o), mid - 270, 380, 540, 810, 26, titleOf(o)), 90);
    k.show(ease(t, .8), () => name(k, titleOf(o), 1290, 60));
    [['moi', o.r, d > 0 ? INK.g : INK.o], ['le public', o.m.avgRating, INK.sub]].forEach(([l, v, c], i) => k.show(ease(t, 1.1 + i * .3), () => { const x = mid + (i ? 220 : -220); k.font(800, 96); k.txt(comma(v, 1) + ' ★', x, 1540, c, 'center'); k.font(600, 38); k.txt(l, x, 1600, INK.text, 'center'); }));
  });
  if (who.main) add(`Profil : ${who.main.nm}`, [[540, 700, HALO.b, .26], [540, 1700, HALO.g]], (k, t) => {
    head(k, t, 'Mon profil cette année');
    k.show(ease(t, .4, .9), () => { k.font(400, 300); k.txt(who.main.ic, mid, 760, INK.text, 'center'); }, 120);
    k.show(ease(t, .9), () => { const e = name(k, who.main.nm, 960, 96); k.font(500, 42); k.lines(who.main.line, SW - 200, 3).forEach((l, i) => k.txt(l, mid, e + 10 + i * 56, INK.sub, 'center')); });
    k.show(ease(t, 1.5), () => small(k, `et aussi : ${who.second.ic} ${who.second.nm}`, 1440, INK.text, 46));
  });
  if (others.length > 1) add('Les finalistes', [[160, 300, HALO.g], [960, 1300, HALO.o]], (k, t) => {
    head(k, t, 'Ils ont failli gagner');
    const n = others.length;
    others.forEach((o, i) => k.show(ease(t, .4 + (n - 1 - i) * .35), () => { // du dernier au premier
      const yy = 400 + i * 310;
      k.cover(pic(o), 90, yy, 184, 276, 14);
      k.font(800, 52); const l = k.lines(titleOf(o), 660, 2); l.forEach((x, j) => k.txt(x, 320, yy + 100 + j * 60));
      k.font(600, 42); k.txt(stars(o.r), 320, yy + 115 + l.length * 60, INK.g);
    }));
  });
  if (top) add(`Film de l'année : ${titleOf(top)}`, [[540, 800, HALO.o, .38], [540, 1800, HALO.g, .22]], (k, t) => {
    head(k, t, `🏆 Mon film de l'année`);
    const p = ease(t, .6, 1.1);
    k.show(p, () => { k.g.translate(mid, 900); k.g.scale(.85 + .15 * p, .85 + .15 * p); k.g.translate(-mid, -900); k.g.shadowColor = 'rgba(255,128,0,.45)'; k.g.shadowBlur = 90; k.g.fillStyle = INK.tile; k.g.beginPath(); k.g.roundRect(mid - 340, 390, 680, 1020, 30); k.g.fill(); k.g.shadowBlur = 0; k.cover(pic(top), mid - 340, 390, 680, 1020, 30, titleOf(top)); }, 0);
    k.show(ease(t, 1.5), () => { const e = name(k, titleOf(top), 1520, 70); if (top.r) small(k, stars(top.r), e + 10, INK.g, 60); });
  });
  const prizes = won.filter(a => a.id !== 'best');
  if (prizes.length) add('Mon palmarès', [[150, 500, HALO.b], [950, 1500, HALO.o]], (k, t) => {
    head(k, t, `Mon palmarès ${y}`);
    prizes.forEach((a, i) => k.show(ease(t, .4 + i * .25), () => {
      const yy = 380 + i * 215;
      k.cover(pic(a.win), 90, yy, 124, 186, 12);
      k.font(700, 32); k.txt(`${a.ic}  ${a.nm}`, 256, yy + 62, INK.o);
      k.font(800, 50); k.txt(k.cut(awName(a.win), SW - 256 - 80), 256, yy + 128);
    }));
  });
  return out;
}

async function storyOpen() {
  const btn = $('#storyBtn'), label = btn.innerHTML; btn.disabled = true; btn.textContent = 'Préparation…';
  try { await emojiReady(); ST.slides = await storySlides(WR.year); } catch (e) { toast('Story impossible : ' + e.message, true); ST.slides = []; }
  btn.disabled = false; btn.innerHTML = label;
  if (!ST.slides.length || S.tab !== 'wrapped') return;
  ST.year = WR.year; ST.focus = btn;
  $('#storyBars').innerHTML = ST.slides.map(() => '<i><b></b></i>').join('');
  $('#story').hidden = false; document.body.classList.add('storyon');
  $$('body > header, body > main').forEach(x => x.inert = true);
  history.pushState({ story: 1 }, '', location.href);
  storyPause(CALM.matches); // animations réduites : on avance à la main
  storyGo(0);
  $('#storyClose').focus();
}
function storyHide() {
  cancelAnimationFrame(ST.raf);
  $('#story').hidden = true; document.body.classList.remove('storyon');
  $$('body > header, body > main').forEach(x => x.inert = false);
  ST.focus?.focus();
}
function storyPause(on) { ST.paused = on; $('#story [data-st="pause"]').textContent = on ? '▶ Lecture' : '⏸ Pause'; }
function storyGo(i) {
  ST.i = Math.max(0, Math.min(ST.slides.length - 1, i)); ST.t = CALM.matches ? ST_LEN : 0; ST.last = 0;
  $('#storyCv').setAttribute('aria-label', ST.slides[ST.i].label);
  cancelAnimationFrame(ST.raf); ST.raf = requestAnimationFrame(storyTick);
}
function storyTick(now) {
  if ($('#story').hidden) return;
  if (ST.last && !ST.paused) ST.t += Math.min(.1, (now - ST.last) / 1000);
  ST.last = now;
  ST.slides[ST.i].draw(canvasKit($('#storyCv').getContext('2d')), ST.t);
  $$('#storyBars b').forEach((b, j) => b.style.width = (j < ST.i ? 100 : j > ST.i ? 0 : Math.min(100, 100 * ST.t / ST_LEN)) + '%');
  if (ST.t >= ST_LEN && !ST.paused) { if (ST.i < ST.slides.length - 1) return storyGo(ST.i + 1); return storyPause(true); } // fin : reste sur le dernier écran
  if (!ST.paused) ST.raf = requestAnimationFrame(storyTick);
}
async function storyAct(act) {
  if (act === 'close') return history.back(); // popstate ferme la story
  if (act === 'next') return storyGo(ST.i + 1);
  if (act === 'prev') return storyGo(ST.t > 1.5 && !ST.paused ? ST.i : ST.i - 1);
  if (act === 'pause') {
    const end = ST.paused && ST.t >= ST_LEN;
    storyPause(!ST.paused);
    if (end) return storyGo(ST.i < ST.slides.length - 1 ? ST.i + 1 : 0); // relance depuis le début après le dernier écran
    ST.last = 0; cancelAnimationFrame(ST.raf); ST.raf = requestAnimationFrame(storyTick);
  }
  if (act === 'share') {
    storyPause(true);
    const cv = document.createElement('canvas'); cv.width = SW; cv.height = SH;
    ST.slides[ST.i].draw(canvasKit(cv.getContext('2d')), 99);
    await saveCanvas(cv, `mon-annee-${ST.year}-story-${ST.i + 1}.png`);
  }
}

/* ===== Carte du monde ===== */
// noms anglais de Letterboxd ↔ codes des pays : table fournie avec la carte (tools/make-world-map.mjs)
const MAP = { codes: new Map(Object.entries(window.WORLD_MAP.names).map(([c, n]) => [n, c])), count: new Map(), films: [] };
const CC_FR = { HK: 'Hong Kong', MO: 'Macao' }; // noms officiels trop longs
const regionFR = new Intl.DisplayNames('fr', { type: 'region' });
// pays disparus (USSR, Yugoslavia…) : pas de code, ils sont listés sous la carte sous leur nom
const ccOf = name => MAP.codes.get(name) || name;
const ccName = cc => CC_FR[cc] || (/^[A-Z]{2}$/.test(cc) ? regionFR.of(cc) : cc);
const filmsWord = n => `${fmt(n)} film${n > 1 ? 's' : ''}`;

function worldMap(films) {
  const withMeta = films.filter(f => f.m);
  MAP.films = withMeta;
  MAP.count = new Map(countBy(withMeta, f => [...new Set((f.m.countries || []).map(ccOf))]));
  const W = window.WORLD_MAP, onMap = new Set(W.paths.map(p => p[0]).filter(Boolean));
  const level = n => !n ? 0 : n < 3 ? 1 : n < 10 ? 2 : n < 30 ? 3 : 4;
  $('#worldMap').innerHTML = `<svg viewBox="0 0 ${W.w} ${W.h}" role="img" aria-label="Carte du monde des pays vus">${W.paths.map(([cc, d]) => {
    const n = MAP.count.get(cc) || 0;
    return `<path class="c${level(n)}" ${cc ? `data-cc="${cc}" data-tip="${esc(ccName(cc))} · ${n ? filmsWord(n) : 'pas encore vu'}"` : ''} d="${d}"/>`;
  }).join('')}</svg>`;
  const seen = [...MAP.count.keys()], off = seen.filter(c => !onMap.has(c));
  $('#mapSub').textContent = withMeta.length ? `${seen.length} pays vu${seen.length > 1 ? 's' : ''}${S.year === 'all' ? '' : ' en ' + S.year}. Clique sur un pays pour voir tes films, ou des idées s'il te manque.` : NEEDS_META;
  $('#mapLegend').innerHTML = `<span><i class="c1"></i>1–2</span><span><i class="c2"></i>3–9</span><span><i class="c3"></i>10–29</span><span><i class="c4"></i>30 films et plus</span>${off.length ? `<span>Trop petits pour la carte, ou disparus : ${off.map(c => `<button class="linkbtn" data-cc="${esc(c)}">${esc(ccName(c))} (${MAP.count.get(c)})</button>`).join(' ')}</span>` : ''}`;
  const all = [...new Set([...onMap, ...seen])].map(c => [c, ccName(c), MAP.count.get(c) || 0]).sort((a, b) => a[1].localeCompare(b[1], 'fr'));
  $('#mapSel').innerHTML = '<option value="">Choisir un pays…</option>' + all.map(([c, n, k]) => `<option value="${esc(c)}">${esc(n)}${k ? ` (${k})` : ''}</option>`).join('');
  $('#mapOut').innerHTML = '';
}
const ideasFor = cc => dailyPool().filter(x => (x.m.countries || []).some(c => ccOf(c) === cc));
function openCountry(cc) {
  $$('#worldMap path').forEach(p => p.classList.toggle('sel', p.dataset.cc === cc));
  $('#mapSel').value = cc;
  const mine = MAP.films.filter(f => (f.m.countries || []).some(c => ccOf(c) === cc)).sort((a, b) => (b.r || 0) - (a.r || 0));
  const rated = mine.filter(f => f.r), ideas = ideasFor(cc).slice(0, 8);
  const lbx = /^[A-Z]{2}$/.test(cc) ? window.WORLD_MAP.names[cc] : cc;
  $('#mapOut').innerHTML = `<div class="ph-head"><h2>${esc(ccName(cc))}</h2>
      <div class="sub">${mine.length ? `${filmsWord(mine.length)} vu${mine.length > 1 ? 's' : ''}${rated.length ? ` · ta moyenne ${comma(avg(rated.map(f => f.r)), 1)} ★` : ''}` : `Aucun film vu${S.year === 'all' ? '' : ' en ' + S.year}`}${lbx ? ` · <a href="https://letterboxd.com/films/country/${slugify(lbx)}/" target="_blank" rel="noopener">Ses films sur Letterboxd</a>` : ''}</div></div>
    ${ideas.length ? `<h4>À découvrir, du plus prometteur pour toi au moins prometteur</h4><div class="pgrid">${ideas.map(x => filmTile(x.m, `<b>≈ ${comma(x.p, 1)} ★ pour toi</b>${x.wl ? ' · <i class="wl">watchlist</i>' : ''}`)).join('')}</div>`
      : `<p class="sub">Aucun film de ce pays parmi tes recommandations ni ta watchlist : le lien Letterboxd ci-dessus t'en montrera.</p>`}
    ${mine.length ? `<h4>Déjà vus</h4><div class="pgrid">${mine.slice(0, 24).map(f => filmTile(f.m, f.r ? `<span class="mine">${stars(f.r)}</span>` : 'vu')).join('')}</div>${mine.length > 24 ? `<p class="sub">et ${fmt(mine.length - 24)} de plus</p>` : ''}` : ''}`;
  $('#mapOut').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
// un pays sans aucun film vu (tout l'historique), de préférence un pays pour lequel on a une idée
function randomCountry() {
  const seen = new Set(Object.values(S.lib.films).filter(f => f.watched && f.slug).flatMap(f => S.meta[f.slug]?.countries || []).map(ccOf));
  const withIdeas = [...new Set(dailyPool().flatMap(x => x.m.countries || []).map(ccOf))].filter(c => !seen.has(c));
  const list = withIdeas.length ? withIdeas : window.WORLD_MAP.paths.map(p => p[0]).filter(c => c && !seen.has(c));
  const others = list.filter(c => c !== $('#mapSel').value);
  const pick = (others.length ? others : list)[Math.floor(rnd() * (others.length || list.length))];
  if (pick) openCountry(pick); else toast('Tu as vu des films de tous les pays de la carte !');
}

/* ===== Mon profil ===== */
// Chaque axe donne un écart à un repère (z) ; l'écart le plus fort donne le profil.
// Les repères (centre, échelle) sont choisis à la main : le profil est un jeu.
const PERSONA_MIN = 15;
const pct = x => Math.round(100 * x) + ' %';
const PERSONA = [
  { id: 'sev', lo: 'Généreux', hi: 'Sévère', z: a => a.harsh == null ? null : a.harsh / .35,
    LO: ['💛', 'Cœur généreux', 'Tu vois le bon côté des films, et tes notes le disent.'], HI: ['🧐', 'Œil sévère', 'Tes étoiles se méritent : tu notes plus bas que le public.'],
    d: a => `Tu notes ${comma(Math.abs(a.harsh), 2)} ★ ${a.harsh > 0 ? 'en dessous' : 'au-dessus'} du public en moyenne.` },
  { id: 'own', lo: 'Dans le ton', hi: 'À contre-courant', z: a => a.gap == null ? null : (a.gap - .5) / .2,
    LO: ['🎼', 'Diapason', 'Toi et le public, vous êtes presque toujours d’accord.'], HI: ['⚡', 'Électron libre', 'L’avis général ? Tu as le tien, merci.'],
    d: a => `Ta note s'écarte de ${comma(a.gap, 2)} ★ de celle du public en moyenne.` },
  { id: 'old', lo: 'Récent', hi: 'Ancien', z: a => (a.old - .35) / .22,
    LO: ['📱', 'Esprit du moment', 'Tu vis le cinéma au présent.'], HI: ['📼', 'Âme nostalgique', 'Les films d’hier ont encore beaucoup à te dire.'],
    d: a => `${pct(a.old)} de tes films ont plus de 20 ans.` },
  { id: 'world', lo: 'Hollywood', hi: 'Monde entier', z: a => (a.world - .35) / .2,
    LO: ['🌴', "Cœur d'Hollywood", 'Les collines de Los Angeles sont ta deuxième maison.'], HI: ['🌍', 'Globe-trotter', 'Ton passeport cinéma est plein de tampons.'],
    d: a => `${pct(a.world)} de tes films se sont faits sans les États-Unis (${a.countries} pays vus).` },
  { id: 'rare', lo: 'Grands succès', hi: 'Pépites', z: a => a.pop == null ? null : (5.6 - Math.log10(a.pop)) / .6,
    LO: ['🍿', 'Fan de grands succès', 'Les films dont tout le monde parle, tu les as vus.'], HI: ['💎', 'Flair à pépites', 'Tu trouves les films que les autres ratent.'],
    d: a => `La moitié de tes films ont plus de ${fmtK(a.pop)} notes sur Letterboxd.` },
  { id: 'long', lo: 'Court', hi: 'Long', z: a => a.rt == null ? null : (a.rt - 112) / 11,
    LO: ['⏱️', 'Sprint cinéma', 'Un bon film n’a pas besoin de trois heures.'], HI: ['🏔️', 'Endurance d’acier', 'Trois heures de film ? Tu prends juste un plus gros pop-corn.'],
    d: a => `Tes films durent ${Math.round(a.rt)} min en moyenne.` },
  { id: 'loyal', lo: 'Papillonne', hi: 'Fidèle', z: a => (a.loyal - .25) / .15,
    LO: ['🦋', 'Papillon du cinéma', 'Une filmographie, un film, et tu files vers la suivante.'], HI: ['🤝', 'Âme fidèle', 'Quand un cinéaste te plaît, tu ne le lâches plus.'],
    d: a => `${pct(a.loyal)} de tes films viennent de cinéastes dont tu en as vu au moins 3.` },
];
function personaStats(keep = () => true) {
  const films = badgeContext().films.filter(f => f.m && keep(f));
  if (films.length < PERSONA_MIN) return { n: films.length };
  const rated = films.filter(f => f.r && f.m.avgRating), year = new Date().getFullYear();
  const share = (list, test) => list.length ? list.filter(test).length / list.length : 0;
  const dirs = countBy(films, f => f.m.directors), byDir = new Map(dirs);
  const pops = films.map(f => f.m.ratingCount).filter(Boolean).sort((a, b) => a - b);
  const rts = films.map(f => f.m.runtime).filter(r => r > 40);
  const a = {
    harsh: rated.length >= 10 ? avg(rated.map(f => f.m.avgRating - f.r)) : null,
    gap: rated.length >= 10 ? avg(rated.map(f => Math.abs(f.r - f.m.avgRating))) : null,
    old: share(films.filter(f => f.m.year), f => year - f.m.year > 20),
    world: share(films.filter(f => f.m.countries?.length), f => !f.m.countries.includes('USA')),
    countries: countBy(films, f => f.m.countries).length,
    pop: pops.length ? pops[pops.length >> 1] : null,
    rt: avg(rts),
    loyal: share(films, f => (f.m.directors || []).some(d => byDir.get(d) >= 3)),
  };
  const traits = PERSONA.map(p => ({ ...p, v: p.z(a) })).filter(p => p.v != null).map(p => {
    const [ic, nm, line] = p.v >= 0 ? p.HI : p.LO;
    return { ...p, ic, nm, line, txt: p.d(a), pos: 50 + 50 * Math.tanh(p.v / 1.5) };
  });
  const ranked = [...traits].sort((x, y) => Math.abs(y.v) - Math.abs(x.v));
  return { n: films.length, traits, main: ranked[0], second: ranked[1], genre: countBy(films, f => f.m.genres)[0]?.[0], director: dirs[0]?.[1] > 1 ? dirs[0][0] : null };
}
function persona() {
  const st = personaStats(), ok = !!st.main;
  $('#personaBody').hidden = !ok; $('#personaEmpty').hidden = ok;
  if (!ok) { $('#personaEmpty').innerHTML = `<div class="empty">Il faut au moins ${PERSONA_MIN} films avec leur fiche pour dessiner ton profil (${st.n} pour l'instant).</div>`; return; }
  $('#personaTraits').innerHTML = st.traits.map(t => `<div class="ptrait${t === st.main ? ' main' : ''}">
    <div class="row between"><span>${t.lo}</span><span>${t.hi}</span></div>
    <div class="ptrack"><i style="left:${t.pos}%"></i></div><p>${t.txt}</p></div>`).join('');
  emojiReady().then(() => drawPersona(st));
}
function drawPersona(st) {
  const g = emojiCanvas($('#personaCv').getContext('2d')), FW = 1080, FH = 1350, P = 70;
  const C = { bg: '#14181c', tile: '#20262d', text: '#e8ecef', sub: '#95a3b1', o: '#ff8000', g: '#00e054' };
  const font = (w, s) => g.font = `${w} ${s}px "Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif`;
  const txt = (s, x, y, color, align = 'left') => { g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y); };
  // réduit la police jusqu'à ce que le texte tienne sur la ligne
  const fitFont = (s, w, size, max) => { do font(w, size); while (g.measureText(s).width > max && (size -= 2) > 18); };
  g.textBaseline = 'alphabetic';
  g.fillStyle = C.bg; g.fillRect(0, 0, FW, FH);
  for (const [x, y, c] of [[120, 60, '255,128,0'], [980, 300, '64,188,244'], [540, 1420, '0,224,84']]) {
    const gr = g.createRadialGradient(x, y, 0, x, y, 600); gr.addColorStop(0, `rgba(${c},.18)`); gr.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, FW, FH);
  }
  font(700, 24); txt('MON PROFIL DE CINÉPHILE', FW / 2, 92, C.o, 'center');
  font(400, 130); txt(st.main.ic, FW / 2, 250, C.text, 'center');
  fitFont(st.main.nm, 800, 88, FW - 2 * P); txt(st.main.nm, FW / 2, 362, C.text, 'center');
  fitFont(st.main.line, 500, 32, FW - 2 * P); txt(st.main.line, FW / 2, 418, C.sub, 'center');
  const also = `et aussi : ${st.second.ic} ${st.second.nm}`;
  fitFont(also, 600, 30, FW - 2 * P); txt(also, FW / 2, 474, C.text, 'center');
  g.fillStyle = C.tile; g.beginPath(); g.roundRect(P, 516, FW - 2 * P, 652, 26); g.fill();
  st.traits.forEach((t, i) => {
    const y = 576 + i * 88, x0 = P + 40, w = FW - 2 * P - 80, on = t === st.main;
    font(600, 25); txt(t.lo, x0, y, t.v < 0 ? C.text : C.sub); txt(t.hi, x0 + w, y, t.v >= 0 ? C.text : C.sub, 'right');
    g.fillStyle = '#39434e'; g.beginPath(); g.roundRect(x0, y + 22, w, 8, 4); g.fill();
    g.fillStyle = on ? C.o : C.g; g.beginPath(); g.arc(x0 + 12 + (w - 24) * t.pos / 100, y + 26, on ? 15 : 12, 0, TAU); g.fill();
  });
  const fav = [st.genre ? `Genre le plus vu : ${st.genre}` : '', st.director ? `Cinéaste : ${st.director}` : ''].filter(Boolean).join('   ·   ');
  fitFont(fav, 600, 28, FW - 2 * P); txt(fav, FW / 2, 1226, C.text, 'center');
  font(500, 24); txt(`${S.lib.username ? '@' + S.lib.username + ' · ' : ''}${filmsWord(st.n)} · Letterboxd Stats`, FW / 2, 1284, C.sub, 'center');
}

/* ===== Plus ou moins ? ===== */
const HL = { on: false, lock: false, run: 0, order: [], busy: 0, miss: 0, filling: null, pool: [], cur: null, next: null, score: 0, recent: [] };
const hiloBest = () => +(localStorage.getItem('lbx-hilo-best') || 0);
// la note affichée a deux décimales : l'écart minimal évite les ex æquo
const hiloGap = () => Math.max(.05, .5 - .04 * HL.score);
function hilo() {
  if (HL.on) return; // une partie est en cours : on la garde
  $('#hiloBody').innerHTML = `<div class="card qend"><h3>Plus ou moins ?</h3>
    <p class="sub">Le film de droite est-il mieux ou moins bien noté par le public de Letterboxd que celui de gauche ? Une erreur et c'est fini. Les notes se resserrent à mesure que tu avances. Raccourcis : ↑ et ↓.</p>
    <button class="btn big" data-hl="start">Commencer</button>${hiloBest() ? `<p class="muted qbest">Ton record : ${hiloBest()}</p>` : ''}</div>`;
}
// Les films viennent du catalogue. Leur note n'y est pas : les fiches sont lues au fil de la partie, avec une petite avance.
const HL_AHEAD = 14, hiloOk = m => m.avgRating && m.poster && (m.ratingCount || 0) >= 1000;
const hiloFresh = () => HL.pool.filter(m => !HL.recent.includes(m.slug));
async function hiloFill() {
  const cat = await catalog();
  if (!cat) { HL.miss = 99; return; }
  const worker = async () => {
    while (hiloFresh().length < HL_AHEAD && HL.miss < 10) {
      if (!HL.order.length) HL.order = shuffle(cat.films.map(f => f[0]));
      const slug = HL.order.pop();
      try { const m = await api('film?slug=' + encodeURIComponent(slug)); HL.miss = 0; if (hiloOk(m) && !HL.pool.some(x => x.slug === m.slug)) HL.pool.push(m); }
      catch { HL.miss++; } // dix échecs de suite : pas de connexion, on joue avec les fiches déjà lues
    }
  };
  await Promise.all([worker(), worker(), worker()]);
}
const hiloRefill = () => HL.filling ||= hiloFill().finally(() => { HL.filling = null; });
const hiloKnown = () => Object.values(S.meta).filter(hiloOk);
function hiloPick() {
  const far = m => m.slug !== HL.cur.slug && Math.abs(m.avgRating - HL.cur.avgRating) >= .05;
  let base = hiloFresh().filter(far);
  if (!base.length) base = hiloKnown().filter(m => far(m) && !HL.recent.includes(m.slug));
  if (!base.length) base = [...HL.pool, ...hiloKnown()].filter(far); // tout est passé : on reprend d'anciens films
  const wide = base.filter(m => Math.abs(m.avgRating - HL.cur.avgRating) >= hiloGap());
  let list = wide.length ? wide : base;
  if (HL.score >= 5) list = [...list].sort((a, b) => Math.abs(a.avgRating - HL.cur.avgRating) - Math.abs(b.avgRating - HL.cur.avgRating)).slice(0, 5); // plus serré
  const m = list[Math.floor(rnd() * list.length)];
  hiloSeen(m);
  return m;
}
function hiloSeen(m) { HL.recent.push(m.slug); HL.recent = HL.recent.slice(-200); hiloRefill(); }
async function hiloStart(btn) {
  if (HL.starting) return;
  HL.starting = true; HL.miss = 0;
  if (btn) { btn.disabled = true; btn.textContent = 'Préparation…'; }
  try {
    const fill = hiloRefill().then(() => true);
    while (hiloFresh().length < 6 && !await Promise.race([fill, new Promise(r => setTimeout(r, 150, false))])); // six films suffisent pour commencer
    if (hiloFresh().length < 6) { // pas de connexion : les fiches déjà lues
      const known = hiloKnown();
      if (known.length < 20 || new Set(known.map(m => m.avgRating)).size < 5) throw new Error('Impossible de lire les films pour le moment : vérifie ta connexion, puis réessaie.');
      HL.pool = [...HL.pool, ...known.filter(m => !HL.pool.some(x => x.slug === m.slug))]; HL.recent = [];
    }
    Object.assign(HL, { on: true, lock: false, run: HL.run + 1, score: 0 });
    const l = hiloFresh(); HL.cur = l[Math.floor(rnd() * l.length)]; hiloSeen(HL.cur);
    HL.next = hiloPick();
    hiloRender();
  } catch (e) { toast(e.message, true, 7000); if (btn) { btn.disabled = false; btn.textContent = 'Commencer'; } }
  HL.starting = false;
}
function hiloRender(result) {
  const side = (m, note) => `<div class="hlside">${poster(m)}<div class="hlt">${esc(m.title)}<span>${m.year || ''}</span></div>${note}</div>`;
  const note = m => `<div class="hlnote">${comma(m.avgRating, 2)} ★</div><div class="sub">${fmtK(m.ratingCount)} notes</div>`;
  const lost = result === false;
  $('#hiloBody').innerHTML = `<div class="card hlcard">
    <div class="gquit"><button class="btn ghost small" data-quit="hilo">✕ Quitter</button></div>
    <div class="qhead"><span>Score : <b>${HL.score}</b></span><span class="muted">Record : ${hiloBest()}</span></div>
    <div class="hl2">${side(HL.cur, note(HL.cur))}<div class="hlvs ${result == null ? '' : result ? 'ok' : 'ko'}">${result == null ? 'ou' : result ? '✓' : '✗'}</div>
      ${side(HL.next, result == null ? `<div class="hlbtns"><button class="btn" data-hl="up">▲ Mieux noté</button><button class="btn ghost" data-hl="down">▼ Moins bien noté</button></div>` : note(HL.next))}</div>
    ${lost ? `<div class="hlend"><p><b>${HL.score}</b> bonne${HL.score > 1 ? 's' : ''} réponse${HL.score > 1 ? 's' : ''} d'affilée${HL.record ? ' · <span class="rec">🏆 nouveau record !</span>' : ''}</p><button class="btn big" data-hl="start">Rejouer</button></div>` : ''}
  </div>`;
}
function hiloAnswer(up) {
  if (!HL.on || HL.lock) return;
  HL.lock = true;
  const good = (HL.next.avgRating > HL.cur.avgRating) === up, run = HL.run;
  if (!good) {
    HL.record = HL.score > hiloBest();
    if (HL.record) localStorage.setItem('lbx-hilo-best', String(HL.score));
    HL.on = false;
    return hiloRender(false);
  }
  HL.score++;
  hiloRender(true);
  setTimeout(() => { if (HL.run !== run || !HL.on) return; HL.cur = HL.next; HL.next = hiloPick(); HL.lock = false; hiloRender(); }, 1300);
}

/* ===== Objectifs ===== */
// Un objectif : { type, arg (genre), target, period: 'AAAA' ou 'AAAA-MM', done: date d'annonce }
const GOALS = {
  films: { ic: '🎬', nm: 'Regarder des films', u: ['film', 'films'], def: 100, d: 'revisionnages compris', v: c => c.entries.length },
  hours: { ic: '⏱️', nm: 'Passer des heures devant des films', u: ['heure', 'heures'], def: 200, v: c => Math.floor(c.entries.reduce((s, e) => s + (c.m(e.key)?.runtime || 0), 0) / 60) },
  countries: { ic: '🌍', nm: 'Découvrir de nouveaux pays', u: ['pays', 'pays'], def: 10, d: 'pays dont tu n’avais encore vu aucun film', v: c => c.fresh('countries') },
  directors: { ic: '🎥', nm: 'Découvrir des cinéastes', u: ['cinéaste', 'cinéastes'], def: 30, d: 'dont tu n’avais encore vu aucun film', v: c => c.fresh('directors') },
  top500: { ic: '🏅', nm: 'Voir des films du Top 500', u: ['film', 'films'], def: 30, d: 'vus pour la première fois', v: c => W.top ? c.news.filter(k => c.top.has(S.lib.films[k]?.slug)).length : null },
  old: { ic: '📼', nm: 'Voir des films d’avant 1980', u: ['film', 'films'], def: 20, v: c => c.keys.filter(k => (c.m(k)?.year || S.lib.films[k]?.year || 9999) < 1980).length },
  foreign: { ic: '💬', nm: 'Voir des films pas en anglais', u: ['film', 'films'], def: 30, v: c => c.keys.filter(k => c.m(k)?.language && c.m(k).language !== 'English').length },
  genre: { ic: '🎭', nm: 'Voir des films d’un genre', u: ['film', 'films'], def: 15, v: (c, arg) => c.keys.filter(k => c.m(k)?.genres?.includes(arg)).length },
  reviews: { ic: '✍️', nm: 'Écrire des critiques', u: ['critique', 'critiques'], def: 20, v: c => c.entries.filter(e => e.review).length },
};
const goalId = g => [g.type, g.arg || '', g.period].join('|');
const goalsGet = () => lsGet('lbx-goals', []).filter(g => GOALS[g.type]);
function goalsPut(list) { lsSet('lbx-goals', list); checkGoals(); goalsTab(); goalsHome(); }
const goalNext = p => p.length === 4 ? String(+p + 1) : (d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)(new Date(+p.slice(0, 4), +p.slice(5), 1));
const goalAgain = p => { const n = goalNext(p), now = dayKey().slice(0, p.length); return n < now ? now : n; }; // période où reprendre un objectif fini
const goalPrev = p => p.length === 4 ? String(p - 1) : (d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)(new Date(+p.slice(0, 4), +p.slice(5) - 2, 1));
const goalWhen = p => p.length === 4 ? p : `${MONTHS_L[+p.slice(5) - 1]} ${p.slice(0, 4)}`;
const goalStart = p => p.length === 4 ? `${p}-01-01` : `${p}-01`;
const goalUnit = (g, n) => GOALS[g.type].u[n >= 2 ? 1 : 0];
const goalName = g => g.type === 'genre' ? `Voir des films du genre ${g.arg}` : GOALS[g.type].nm;
// ce qui a été vu pendant la période, et ce qui est vraiment nouveau
function goalContext(period) {
  const start = goalStart(period), first = new Map();
  for (const e of S.lib.diary) { const o = first.get(e.key); if (!o || e.watchedDate < o.watchedDate) first.set(e.key, e); }
  const entries = S.lib.diary.filter(e => e.watchedDate.startsWith(period)), keys = [...new Set(entries.map(e => e.key))];
  const m = k => S.meta[S.lib.films[k]?.slug];
  // déjà vu avant : une entrée plus ancienne, un film vu sans date, ou un premier passage au journal noté « revu »
  const before = k => { const e = first.get(k); return !e || e.watchedDate < start || !!e.rewatch; };
  const known = Object.values(S.lib.films).filter(f => f.watched && before(f.key)).map(f => f.key);
  return {
    entries, keys, m, news: keys.filter(k => !before(k)), top: new Set(W.top?.films.map(f => f.slug)),
    fresh: field => { const old = new Set(known.flatMap(k => m(k)?.[field] || [])); return new Set(keys.flatMap(k => m(k)?.[field] || []).filter(x => !old.has(x))).size; },
  };
}
const goalValue = (g, ctx = goalContext(g.period)) => GOALS[g.type].v(ctx, g.arg);
function goalState(g) {
  const v = goalValue(g), today = dayKey(), start = goalStart(g.period), end = goalStart(goalNext(g.period));
  const total = dayDiff(end, start), left = Math.max(0, dayDiff(end, today)), gone = Math.min(total, Math.max(0, total - left + (left ? 1 : 0)));
  const due = g.target * gone / total, rest = Math.max(0, g.target - (v || 0));
  return { v, left, due, rest, when: today < start ? 'later' : today >= end ? 'past' : 'now', done: v != null && v >= g.target, start };
}
function goalPace(g, s) {
  if (s.v == null) return 'Chargement du Top 500…';
  if (s.done) return `<b class="ok">✓ Objectif atteint${s.v > g.target ? `, et même dépassé de ${fmt(s.v - g.target)}` : ''} !</b>`;
  if (s.when === 'later') return `Commence le ${new Date(s.start + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^1 /, '1er ')}.`;
  if (s.when === 'past') return `Terminé : il en manquait ${fmt(s.rest)}.`;
  const diff = s.v - s.due, n = Math.round(Math.abs(diff)), perWeek = s.rest / (s.left / 7);
  const pos = n < 1 ? '<b class="ok">Dans les temps.</b>' : diff > 0 ? `<b class="ok">En avance de ${fmt(n)}.</b>` : `<b class="late">En retard de ${fmt(n)}.</b>`;
  const unit = x => goalUnit(g, x), days = `${s.left} jour${s.left > 1 ? 's' : ''}`;
  const pace = s.left < 14 ? `Encore ${fmt(s.rest)} ${unit(s.rest)} en ${days}.`
    : perWeek >= 1 ? `Rythme à tenir : ${comma(Math.ceil(perWeek * 10) / 10, 1).replace(',0', '')} ${unit(perWeek)} par semaine (encore ${fmt(s.rest)} en ${days}).`
    : `Rythme à tenir : ${['hours', 'reviews'].includes(g.type) ? 'une' : 'un'} ${unit(1)} tous les ${Math.max(1, Math.floor(s.left / s.rest))} jours (encore ${fmt(s.rest)} en ${days}).`;
  return `${pos} ${pace}`;
}
function goalCard(g) {
  const s = goalState(g), pct = Math.min(100, 100 * (s.v || 0) / g.target), id = esc(goalId(g)), d = GOALS[g.type].d;
  return `<div class="goal ${s.done ? 'done' : ''}"><div class="gh"><i>${GOALS[g.type].ic}</i><div>${esc(goalName(g))}<small>${goalWhen(g.period)}${d ? ' · ' + d : ''}</small></div><button class="gx" data-goal="${id}" data-act="del" aria-label="Supprimer cet objectif" data-tip="Supprimer">✕</button></div>
    <div class="gv">${s.v == null ? '…' : fmt(s.v)} <small>/ ${fmt(g.target)} ${goalUnit(g, g.target)}</small></div>
    <div class="gbar" role="progressbar" aria-valuenow="${Math.round(pct)}" aria-valuemin="0" aria-valuemax="100"><div style="width:${pct}%"></div>${s.when === 'now' && !s.done ? `<u style="left:${Math.min(99.5, 100 * s.due / g.target)}%" data-tip="Où tu devrais en être aujourd'hui"></u>` : ''}</div>
    <p>${goalPace(g, s)}</p>${(s.when === 'past' || s.done) && !goalsGet().some(x => goalId(x) === goalId({ ...g, period: goalAgain(g.period) })) ? `<div class="row" style="margin-top:10px"><button class="btn ghost small" data-goal="${id}" data-act="again">Reprendre pour ${goalWhen(goalAgain(g.period))}</button></div>` : ''}</div>`;
}
function goalsTab() {
  if (!W.top) api('top500').then(t => { W.top = t; if (S.tab === 'goals') goalsTab(); checkGoals(); }).catch(() => { });
  const type = $('#goType');
  if (!type.options.length) {
    type.innerHTML = Object.entries(GOALS).map(([k, g]) => `<option value="${k}">${g.nm}</option>`).join('');
    const now = new Date(), y = String(now.getFullYear()), m = dayKey().slice(0, 7);
    $('#goWhen').innerHTML = `<option value="${y}">cette année (${y})</option><option value="${m}">ce mois-ci (${goalWhen(m)})</option><option value="${+y + 1}">l'an prochain (${+y + 1})</option>`;
    if (now.getMonth() === 11) $('#goWhen').value = String(+y + 1); // en décembre, on prépare plutôt l'année suivante
  }
  const gs = $('#goGenre'), cur = gs.value;
  gs.innerHTML = countBy(Object.values(S.meta), m => m.genres).map(([x]) => `<option>${esc(x)}</option>`).join('');
  if (cur) gs.value = cur;
  goalSuggest();
  const all = goalsGet(), st = new Map(all.map(g => [g, goalState(g)])), of = w => all.filter(g => st.get(g).when === w);
  const block = (t, l) => l.length ? `${t ? `<h4>${t}</h4>` : ''}<div class="golist">${l.map(goalCard).join('')}</div>` : '';
  $('#goalList').innerHTML = all.length ? block('En cours', of('now')) + block('À venir', of('later')) + block('Terminés', of('past'))
    : '<div class="card" style="margin-top:16px"><div class="empty">Pas encore d’objectif. Ajoutes-en un juste au-dessus !</div></div>';
}
// nombre proposé d'après la période précédente, pour rester réaliste
function goalSuggest() {
  const type = $('#goType').value, period = $('#goWhen').value, arg = type === 'genre' ? $('#goGenre').value : undefined;
  $('#goGenre').hidden = type !== 'genre';
  const month = period.length === 7, has = p => S.lib.diary.some(e => e.watchedDate.startsWith(p));
  // période pas commencée : la plus parlante est celle en cours ; sinon la précédente
  const ref = goalPrev(period), v = has(ref) ? GOALS[type].v(goalContext(ref), arg) : null;
  const def = month ? Math.max(1, Math.round(GOALS[type].def / 12)) : GOALS[type].def;
  const nice = x => x < 10 ? Math.ceil(x) : Math.ceil(x / 5) * 5;
  $('#goN').value = v ? nice(v * 1.1) : def;
  const running = ref === dayKey().slice(0, ref.length);
  $('#goHint').textContent = v != null ? `${running ? `Déjà ${fmt(v)}` : fmt(v)} ${goalUnit({ type }, v)} en ${goalWhen(ref)}${v ? ' : je te propose un peu plus, change le nombre si tu veux.' : '.'}` : '';
}
function goalAdd() {
  const type = $('#goType').value, target = Math.round(+$('#goN').value), period = $('#goWhen').value;
  if (!(target >= 1 && target <= 9999)) return toast('Choisis un nombre entre 1 et 9999.', true);
  const g = { type, target, period }; if (type === 'genre') g.arg = $('#goGenre').value;
  const list = goalsGet(), i = list.findIndex(x => goalId(x) === goalId(g));
  if (goalValue(g) >= target) g.done = dayKey(); // déjà atteint : rien à annoncer
  if (i >= 0) list[i] = g; else list.push(g);
  goalsPut(list);
  toast(i >= 0 ? 'Objectif modifié.' : g.done ? 'Objectif ajouté… et déjà atteint ! Vise plus haut ?' : 'Objectif ajouté. C’est parti !');
}
// annonce des objectifs atteints, une seule fois chacun
function checkGoals() {
  if (!S.lib) return;
  const list = goalsGet(), fresh = list.filter(g => !g.done && goalState(g).done);
  if (!fresh.length) return;
  for (const g of fresh) g.done = dayKey();
  lsSet('lbx-goals', list);
  setTimeout(() => toast(`🎯 Objectif atteint : ${goalName(fresh[0]).toLowerCase()} (${fmt(fresh[0].target)}) !${fresh.length > 1 ? ` Et ${fresh.length - 1} autre${fresh.length > 2 ? 's' : ''}.` : ''}`, false, 7000), 5000); // après l'annonce d'un badge
}
function goalsHome() {
  const el = $('#goalsHome'), list = goalsGet().map(g => [g, goalState(g)]).filter(([, s]) => s.when === 'now').slice(0, 6);
  el.hidden = !list.length;
  el.innerHTML = list.length ? `<div class="row between"><h3>Mes objectifs</h3><a href="#" data-goto-tab="goals">Tout voir</a></div><div class="ghome">${list.map(([g, s]) => `<div><div class="l"><span>${GOALS[g.type].ic} ${esc(goalName(g))}</span><b>${s.v == null ? '…' : fmt(s.v)} / ${fmt(g.target)}</b></div><div class="gbar"><div style="width:${Math.min(100, 100 * (s.v || 0) / g.target)}%"></div>${s.done ? '' : `<u style="left:${Math.min(99.5, 100 * s.due / g.target)}%"></u>`}</div></div>`).join('')}</div>` : '';
}

/* ===== Ce soir, on regarde quoi ? ===== */
const hasG = (m, ...g) => g.some(x => m.genres?.includes(x)), hasT = (m, rx) => (m.themes || []).some(x => rx.test(x));
const TN_OPTS = {
  time: ['Durée', [['', 'Peu importe'], ['s', 'Moins de 1 h 40', m => m.runtime <= 100], ['m', 'Moins de 2 h 10', m => m.runtime <= 130], ['l', 'Longue soirée', m => m.runtime > 130]]],
  mood: ['Envie de', [['', 'Peu importe'],
    ['laugh', '😂 Rire', m => hasG(m, 'Comedy') && !hasG(m, 'Horror', 'War') && !hasT(m, /heartbreak|suffering|sadness/i)],
    ['scare', '👻 Frissonner', m => hasG(m, 'Horror') || (hasG(m, 'Thriller', 'Mystery') && hasT(m, /horror|terrifying|chilling|suspense|psychological/i))],
    ['action', '💥 Action', m => hasG(m, 'Action')],
    ['cry', '😢 Être ému', m => hasG(m, 'Drama', 'Romance') && hasT(m, /moving|heart|emotional|sadness|romance|poetic/i)],
    ['away', "🚀 M'évader", m => hasG(m, 'Adventure', 'Fantasy', 'Science Fiction', 'Animation', 'Western')],
    ['think', '🧩 Réfléchir', m => hasG(m, 'Documentary', 'History') || hasT(m, /thought-provoking|surreal|humanity|politic|racism|murder myster/i)]]],
  era: ['Époque', [['', 'Peu importe'], ['new', 'Depuis 2010', m => m.year >= 2010], ['mid', '1980 à 2009', m => m.year >= 1980 && m.year < 2010], ['old', 'Avant 1980', m => m.year < 1980]]],
};
const TN = { pick: null, shown: new Set() };
const tnTest = (k, v) => TN_OPTS[k][1].find(o => o[0] === v)?.[2];
function tonight() {
  TN.pick ||= { time: '', mood: '', era: '', ...lsGet('lbx-tonight', {}) };
  $('#tnOpts').innerHTML = Object.entries(TN_OPTS).map(([k, [label, opts]]) => `<div class="tnrow" role="group" aria-label="${label}"><b>${label}</b><div>${opts.map(([v, nm]) => `<button data-tn="${k}" data-v="${v}" class="${TN.pick[k] === v ? 'on' : ''}" aria-pressed="${TN.pick[k] === v}">${nm}</button>`).join('')}</div></div>`).join('');
  tnRender();
}
function tnRender() {
  const all = dailyPool(), match = keys => all.filter(x => keys.every(k => { const t = tnTest(k, TN.pick[k]); return !t || t(x.m); }));
  // trop peu de films : on lâche l'époque, puis la durée, mais jamais l'envie
  let keys = ['mood', 'time', 'era'], list = match(keys); const dropped = [];
  for (const k of ['era', 'time']) if (list.length < 3 && TN.pick[k]) { keys = keys.filter(x => x !== k); const wider = match(keys); if (wider.length > list.length) { const strict = new Set(list); list = [...list, ...wider.filter(x => !strict.has(x))]; dropped.push(k === 'era' ? "l'époque" : 'la durée'); } }
  const strict = new Set(dropped.length ? match(['mood', 'time', 'era']) : list);
  let fresh = list.filter(x => !TN.shown.has(x.slug));
  if (fresh.length < Math.min(3, list.length)) { TN.shown.clear(); fresh = list; } // tout a été montré : on recommence
  // d'abord ce qui respecte toutes les envies, puis la watchlist, puis la note prévue, avec une part de hasard
  const pts = new Map(fresh.map(x => [x, (strict.has(x) ? 10 : 0) + (x.wl ? 1 : 0) + x.p + rnd() * .6]));
  const three = [...fresh].sort((a, b) => pts.get(b) - pts.get(a)).slice(0, 3);
  three.forEach(x => TN.shown.add(x.slug));
  $('#tnMore').hidden = list.length <= 3;
  $('#tnNote').textContent = dropped.length && three.some(x => !strict.has(x)) ? `Peu de films correspondent : j'ai élargi ${dropped.join(' et ')}.` : list.length > 3 ? `${fmt(list.length)} films possibles` : '';
  $('#tnGrid').innerHTML = three.map(x => filmCard(x)).join('')
    || `<div class="empty" style="grid-column:1/-1">${all.length ? 'Aucun film ne correspond à cette envie.' : 'Il me faut des films à proposer :'} Lance une recherche dans <a href="#" data-goto-tab="reco">Pour toi ✦</a> pour élargir le choix${S.lib.watchlist.length ? '' : ', ou importe ton export pour ajouter ta watchlist'}.</div>`;
}
const hm = min => min ? (min >= 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}` : `${min} min`) : '';
// carte d'un film à voir : x = { slug, m, p, wl } ; foot : ligne en plus
function filmCard(x, foot = '', badge = true) {
  const m = x.m, url = `https://letterboxd.com/film/${esc(x.slug)}/`;
  return `<div class="rc"><a href="${url}" target="_blank" rel="noopener">${poster(m)}</a><div style="min-width:0">
    <div class="tt"><a href="${url}" target="_blank" rel="noopener">${esc(m.title)}</a><span>${m.year || ''}</span>${badge && x.wl ? '<i class="wl">watchlist</i>' : ''}</div>
    <div class="meta">${[esc((m.directors || []).slice(0, 2).join(', ')), hm(m.runtime), esc((m.genres || []).slice(0, 2).join(', '))].filter(Boolean).join(' · ')}</div>
    ${m.avgRating ? `<div class="scores">${RS.model ? `<span class="pred">${comma(x.p, 1)}<small>★ pour toi</small></span>` : ''}<span class="pub">public ${comma(m.avgRating, 2)} ★</span></div>` : ''}${foot}</div></div>`;
}

/* ===== Ma watchlist, triée ===== */
const WLS = { limit: 30 };
const WL_OLD = 183; // jours : au-delà, le film « attend depuis longtemps »
function waitText(d) { return d < 1 ? "ajouté aujourd'hui" : d < 31 ? `attend depuis ${d} jour${d > 1 ? 's' : ''}` : d < 365 ? `attend depuis ${Math.floor(d / 30.5)} mois` : `attend depuis ${Math.floor(d / 365.25) || 1} an${d >= 730.5 ? 's' : ''}`; }
function watchlistRows() {
  RS.model ||= fitModel();
  const { seen } = wheelLibrary(), today = dayKey();
  return S.lib.watchlist.filter(w => !(w.slug && seen.has(w.slug)) && !S.lib.films[w.key]?.watched).map(w => {
    const m = S.meta[w.slug] || { title: w.name, year: w.year };
    return { slug: w.slug || '', uri: w.uri, m, wl: true, p: m.avgRating ? (RS.model ? predict(RS.model, m).p : m.avgRating) : null, wait: w.date ? Math.max(0, dayDiff(today, w.date)) : null };
  });
}
function watchlist() {
  const rows = watchlistRows(), head = $('#wlHead'); WLS.limit = 30;
  $('#wlFilters').hidden = !rows.length;
  if (!rows.length) {
    head.innerHTML = `<h3>Ma watchlist</h3><div class="empty">${S.lib.importedAt ? 'Ta watchlist est vide, ou tu as tout vu. Ajoute des films sur Letterboxd, puis importe un nouvel export.' : 'La watchlist n’est pas dans le flux public : importe ton export ZIP (⚙ → Importer un nouvel export…) pour la voir ici.'}</div>`;
    $('#wlGrid').innerHTML = $('#wlMore').innerHTML = ''; return;
  }
  const mins = rows.reduce((s, x) => s + (x.m.runtime || 0), 0), old = rows.filter(x => x.wait >= WL_OLD), best = old.filter(x => x.p != null).sort((a, b) => b.p - a.p)[0];
  head.innerHTML = `<h3>Ma watchlist</h3><p class="sub">${filmsWord(rows.length)} à voir${mins ? ` · ${fmt(Math.round(mins / 60))} heures de cinéma` : ''}${S.lib.importedAt ? ` · d'après ton export du ${new Date(S.lib.importedAt).toLocaleDateString('fr-FR')}` : ''}</p>
    ${old.length ? `<div class="wlalert"><b>${filmsWord(old.length)}</b> ${old.length > 1 ? 'attendent' : 'attend'} depuis plus de 6 mois. ${best ? `À ne plus repousser : <b>${esc(best.m.title)}</b>${RS.model ? `, ${comma(best.p, 1)} ★ prévus pour toi` : ''}. ` : ''}<a href="#" id="wlOld">Les voir</a></div>` : ''}`;
  const sel = $('#wlGenre'), cur = sel.value;
  sel.innerHTML = '<option value="">Tous les genres</option>' + countBy(rows, x => x.m.genres).map(([g, n]) => `<option value="${esc(g)}">${esc(g)} (${n})</option>`).join('');
  sel.value = cur; if (sel.selectedIndex < 0) sel.value = '';
  WLS.rows = rows; watchlistGrid();
}
function watchlistGrid() {
  const by = $('#wlSort').value, g = $('#wlGenre').value, rt = +$('#wlRuntime').value;
  const val = { pred: x => x.p, public: x => x.m.avgRating, old: x => x.wait, new: x => x.wait == null ? null : -x.wait, short: x => x.m.runtime ? -x.m.runtime : null, long: x => x.m.runtime }[by];
  const list = WLS.rows.filter(x => (!g || x.m.genres?.includes(g)) && (!rt || (x.m.runtime && x.m.runtime <= rt)))
    .sort((a, b) => (val(b) ?? -1e9) - (val(a) ?? -1e9) || (b.p || 0) - (a.p || 0)); // sans information : à la fin
  $('#wlGrid').innerHTML = list.slice(0, WLS.limit).map(x => {
    const foot = (x.wait != null ? `<div class="${x.wait >= WL_OLD ? 'wait' : 'meta'}">${waitText(x.wait)}</div>` : '') + (x.m.avgRating ? '' : '<div class="meta">note ou fiche pas encore disponible</div>');
    const html = filmCard(x, foot, false);
    return x.slug || !x.uri ? html : html.replaceAll('https://letterboxd.com/film//', esc(x.uri));
  }).join('') || '<div class="empty" style="grid-column:1/-1">Aucun film ne correspond à ces filtres.</div>';
  $('#wlMore').innerHTML = list.length > WLS.limit ? `<button class="btn ghost" id="wlMoreBtn">Afficher plus (${fmt(list.length - WLS.limit)} restants)</button>` : '';
}

/* ===== Web app ===== */
// pas de widget ni de sauvegardes automatiques ; sur iPhone, rappel de l'installation sur l'écran d'accueil
function webInstall() {
  if (!window.LBX_WEB) return;
  $('#widgetBtn').hidden = $('#backupsBtn').hidden = true;
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (installed || !ios || localStorage.getItem('lbx-install-hide')) return;
  const bar = $('#installBar');
  bar.innerHTML = `<span>📱 <b>Installe l'appli</b> : touche <b>Partager</b> ⬆︎ en bas de Safari, puis <b>Sur l'écran d'accueil</b>. Installée, elle garde tes données même si tu ne l'ouvres pas pendant des semaines.</span><button class="btn ghost" data-inst="ok">Compris</button>`;
  bar.hidden = false;
  bar.onclick = e => { if (e.target.dataset.inst) { localStorage.setItem('lbx-install-hide', '1'); bar.hidden = true; } };
}

/* ===== Rappel de la série (Android) ===== */
async function openReminder(want) { // want : venu du lien « Me le rappeler », la case est déjà cochée
  const r = await window.LBX_REMINDER.get(), p = n => String(n).padStart(2, '0');
  $('#remOn').checked = r.on || want === true; $('#remTime').value = `${p(r.hour)}:${p(r.minute)}`;
  $('#remindDlg').showModal();
}
async function saveReminder() {
  const [hour, minute] = ($('#remTime').value || '20:00').split(':').map(Number), on = $('#remOn').checked;
  try {
    await window.LBX_REMINDER.set({ on, hour, minute });
    $('#remindDlg').close(); REM.on = on; renderToday();
    toast(on ? `Rappel activé, vers ${$('#remTime').value}.` : 'Rappel désactivé.');
  } catch (e) { $('#remindDlg').close(); toast(e.message, true, 9000); }
}
const REM = { on: null }; // null : pas sur Android, ou pas encore lu
async function initReminder() {
  await window.lbxReady;
  if (!window.LBX_REMINDER) return;
  $('#remindBtn').hidden = false;
  try { REM.on = (await window.LBX_REMINDER.get()).on; renderToday(); } catch { }
}

/* ===== Relie les acteurs ===== */
// Deux acteurs, reliés de film en film. Le graphe réunit le catalogue livré avec l'appli et les fiches déjà lues.
const LK = { g: null, level: 0, on: false, a: '', b: '', min: 0, path: [], film: null, end: null, all: false };
// la difficulté, c'est la célébrité des deux acteurs ; hops : longueurs acceptées pour le chemin le plus court
const LK_LEVELS = [
  { name: 'Facile', hops: [2], text: 'Deux acteurs très connus.' },
  { name: 'Moyen', hops: [2, 3], text: 'Deux acteurs assez connus : leur visage te dira souvent plus que leur nom.' },
  { name: 'Difficile', hops: [3, 4, 5], text: 'Deux acteurs très peu connus, pour les spécialistes.' },
];
const LK_MIN_FILMS = 60, LK_SHOW = 24;
async function linkGraph() {
  const cat = await catalog() || { levels: [], names: [], films: [] }, key = f => f.title.toLowerCase() + '|' + f.year;
  let films = cat.films.map(([slug, title, year, n, cast]) => ({ slug, title, year, n, actors: cast.map(i => cat.names[i]) }));
  const bySlug = new Map(films.map(f => [f.slug, f])), byKey = new Map(films.map(f => [key(f), f]));
  for (const m of await api('casts')) {
    const f = bySlug.get(m.slug) || byKey.get(key(m));
    if (f) { f.slug = m.slug; f.poster = m.poster; f.title = m.title; f.actors = [...new Set([...f.actors, ...m.actors])]; }
    else films.push({ ...m, n: Math.round(Math.sqrt(m.n) / 15) }); // même échelle que le catalogue
  }
  // un acteur présent dans un seul film est une impasse : on ne le propose pas
  const count = new Map();
  for (const f of films) for (const n of f.actors) count.set(n, (count.get(n) || 0) + 1);
  for (const f of films) f.actors = f.actors.filter(n => count.get(n) > 1).sort((x, y) => count.get(y) - count.get(x));
  films = films.filter(f => f.actors.length > 1);
  const by = new Map();
  for (const f of films) for (const n of f.actors) (by.get(n) || by.set(n, []).get(n)).push(f);
  for (const l of by.values()) l.sort((x, y) => y.n - x.n);
  let at = 0;
  let tiers = cat.levels.map(n => cat.names.slice(at, at += n).filter(x => by.has(x)));
  if (!tiers.length) { // sans catalogue : d'après le nombre de films
    const l = [...by].sort((x, y) => y[1].length - x[1].length).map(x => x[0]), k = Math.ceil(l.length / 3);
    tiers = [l.slice(0, k), l.slice(k, 2 * k), l.slice(2 * k)];
  }
  return { films, by, tiers };
}
// affiches des films pas encore lus : demandées seulement pour les vignettes visibles, trois à la fois
const LKP = { q: [], busy: 0, seen: null };
function linkPosters() {
  LKP.seen?.disconnect(); LKP.q = [];
  LKP.seen = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { LKP.seen.unobserve(e.target); LKP.q.push(e.target); } linkPosterNext(); });
  document.querySelectorAll('#linkBody [data-need]').forEach(el => LKP.seen.observe(el));
}
async function linkPosterNext() {
  while (LKP.busy < 3 && LKP.q.length) {
    const el = LKP.q.shift(), f = LK.g.by.get(LK.path.at(-1).actor)?.[+el.dataset.i];
    if (!el.isConnected || !f || f.poster) continue;
    LKP.busy++;
    api('film?slug=' + f.slug).then(m => { f.poster = m.poster; if (m.poster && el.isConnected) el.querySelector('.ph').outerHTML = poster(m); })
      .catch(() => { f.noPoster = true; }).finally(() => { LKP.busy--; linkPosterNext(); });
  }
}
// nombre de films entre « from » et tous les autres, avec le chemin pour revenir
function linkReach(g, from) {
  const seen = new Map([[from, { d: 0 }]]), used = new Set();
  for (const n of seen.keys()) { // une Map se parcourt dans l'ordre d'ajout : c'est la file d'attente
    const d = seen.get(n).d + 1;
    for (const f of g.by.get(n)) { if (used.has(f.slug)) continue; used.add(f.slug); for (const m of f.actors) if (!seen.has(m)) seen.set(m, { d, film: f, from: n }); }
  }
  return seen;
}
function linkPair(g, level) {
  const tier = g.tiers[level], { hops } = LK_LEVELS[level];
  for (const any of [false, true]) { // aucune paire à la bonne distance : on accepte toutes les autres
    for (const a of shuffle([...tier]).slice(0, 40)) {
      const reach = linkReach(g, a), ok = tier.filter(b => { const d = reach.get(b)?.d; return any ? d >= 2 : hops.includes(d); });
      if (ok.length) { const b = ok[Math.floor(rnd() * ok.length)]; return { a, b, min: reach.get(b).d }; }
    }
  }
  return null;
}
const linkStats = () => ({ won: 0, perfect: 0, ...lsGet('lbx-link', {}) });
const linkSteps = () => LK.path.length - 1;
function link() { if (LK.on) return; linkHome(); }
function linkHome() {
  const st = linkStats();
  $('#linkBody').innerHTML = `<div class="card qend"><h3>Relie les acteurs</h3>
    <p class="sub">Va d'un acteur à un autre en passant par leurs films communs : choisis un film du premier, puis un acteur de ce film, et ainsi de suite, en un minimum de films.</p>
    <div class="seg" role="group" aria-label="Difficulté">${LK_LEVELS.map((l, v) => `<button data-lk="level" data-v="${v}" class="${v === LK.level ? 'on' : ''}">${l.name}</button>`).join('')}</div>
    <p class="muted">${LK_LEVELS[LK.level].text}</p>
    <button class="btn big" data-lk="start">Commencer</button>
    ${st.won ? `<p class="muted qbest">${fmt(st.won)} partie${st.won > 1 ? 's' : ''} réussie${st.won > 1 ? 's' : ''}, dont ${fmt(st.perfect)} avec le chemin le plus court.</p>` : ''}</div>`;
}
async function linkStart(btn) {
  btn.disabled = true;
  try {
    const g = await linkGraph(); // refait à chaque partie : il s'enrichit avec les fiches consultées
    const pair = g.films.length >= LK_MIN_FILMS ? linkPair(g, LK.level) : null;
    if (!pair) throw new Error(`Il faut au moins ${LK_MIN_FILMS} fiches de films : importe ton historique, lance « Pour toi » ou fais quelques quiz.`);
    Object.assign(LK, { g, on: true, film: null, end: null, all: false, ...pair, path: [{ actor: pair.a }] });
    linkRender();
  } catch (e) { toast(e.message, true, 7000); }
  btn.disabled = false;
}
function linkRender() {
  const here = LK.path.at(-1).actor, n = linkSteps(), done = LK.end;
  const trail = `<div class="lkchain">${LK.path.map((s, i) => (i ? `<i>→</i><span class="lkfilm">${esc(s.film.title)}</span><i>→</i>` : '') + `<b class="${i && s.actor !== LK.b ? '' : 'end'}">${esc(s.actor)}</b>`).join('')}${LK.film ? `<i>→</i><span class="lkfilm">${esc(LK.film.title)}</span>` : ''}${done === 'won' ? '' : `<i>→ … →</i><b class="goal">${esc(LK.b)}</b>`}</div>`;
  let main;
  if (done) {
    const best = [{ actor: LK.b }]; // chemin le plus court, remonté depuis l'arrivée
    const reach = linkReach(LK.g, LK.a);
    for (let x = LK.b; x !== LK.a;) { const s = reach.get(x); best[0].film = s.film; best.unshift({ actor: s.from }); x = s.from; }
    const perfect = done === 'won' && n === LK.min;
    main = `<div class="lkend"><h2>${perfect ? '🏆 Chemin parfait !' : done === 'won' ? '✓ Relié !' : 'Voici un chemin possible'}</h2>
      ${done === 'won' ? `<p>En ${filmsWord(n)}${perfect ? ', impossible de faire plus court.' : `. Le plus court en demande ${LK.min} :`}</p>` : `<p>Le plus court passe par ${filmsWord(LK.min)} :</p>`}
      ${perfect ? '' : `<div class="lkchain">${best.map((s, i) => (i ? `<i>→</i><span class="lkfilm">${esc(s.film.title)}</span><i>→</i>` : '') + `<b class="${i && i < best.length - 1 ? '' : 'end'}">${esc(s.actor)}</b>`).join('')}</div>`}
      <div class="row" style="justify-content:center"><button class="btn" data-lk="start">Nouvelle partie</button><button class="btn ghost" data-lk="home">Changer de difficulté</button></div></div>`;
  } else if (LK.film) {
    const been = new Set(LK.path.map(s => s.actor));
    main = `<h4>Avec qui continuer, dans ${esc(LK.film.title)} ?</h4><div class="lkcast">${LK.film.actors.map((a, i) => been.has(a) ? '' : `<button data-lk="actor" data-i="${i}">${esc(a)}<small>${filmsWord(LK.g.by.get(a).length)}</small></button>`).join('')}</div>`;
  } else {
    const used = new Set(LK.path.map(s => s.film?.slug)), list = LK.g.by.get(here), max = LK.all ? Infinity : LK_SHOW;
    main = `<h4>Un film avec ${esc(here)}</h4><div class="pgrid">${list.map((f, i) => i >= max || used.has(f.slug) ? '' : `<button class="pf" data-lk="film" data-i="${i}" ${f.poster || f.noPoster ? '' : 'data-need'}>${poster(f)}<div class="t">${esc(f.title)}<span>${f.year || ''}</span></div></button>`).join('')}</div>
      ${list.length > max ? `<div class="row" style="justify-content:center;margin-top:14px"><button class="btn ghost" data-lk="all">Voir ses ${list.length} films</button></div>` : ''}`;
  }
  $('#linkBody').innerHTML = `<div class="card lkcard">
    <div class="gquit"><button class="btn ghost small" data-quit="link">✕ Quitter</button></div>
    <div class="qhead"><span>Relie <b class="lka">${esc(LK.a)}</b> à <b class="lka">${esc(LK.b)}</b></span><span class="muted">${filmsWord(n + (LK.film ? 1 : 0))} · possible en ${LK.min}</span></div>
    ${trail}${main}
    ${done ? '' : `<div class="row between lkfoot"><button class="btn ghost" data-lk="back" ${n || LK.film ? '' : 'disabled'}>← Revenir</button><button class="btn ghost" data-lk="give">Voir la solution</button></div>`}
  </div>`;
  linkPosters();
}
function linkAct(b) {
  const act = b.dataset.lk, i = +b.dataset.i;
  if (act === 'level') { LK.level = +b.dataset.v; return linkHome(); }
  if (act === 'start') return linkStart(b);
  if (act === 'home') { LK.on = false; return linkHome(); }
  if (!LK.on || LK.end) return;
  if (act === 'all') { LK.all = true; return linkRender(); }
  LK.all = false;
  if (act === 'film') {
    const f = LK.g.by.get(LK.path.at(-1).actor)[i];
    if (f.actors.includes(LK.b)) { // l'arrivée joue dedans : c'est gagné
      LK.path.push({ film: f, actor: LK.b }); LK.end = 'won';
      const st = linkStats(); st.won++; if (linkSteps() === LK.min) st.perfect++;
      lsSet('lbx-link', st);
    } else LK.film = f;
  }
  if (act === 'actor') { LK.path.push({ film: LK.film, actor: LK.film.actors[i] }); LK.film = null; }
  if (act === 'back') { if (LK.film) LK.film = null; else if (linkSteps()) LK.film = LK.path.pop().film; }
  if (act === 'give') LK.end = 'lost';
  linkRender();
  if ($('#linkBody').getBoundingClientRect().top < 0) $('#linkBody').scrollIntoView({ block: 'start' });
}

/* ===== État des sources ===== */
const SOURCES = [
  ['film', 'Fiches des films', 'les nouvelles fiches, les statistiques, les recommandations et les quiz'],
  ['rss', 'Ton journal (RSS)', 'la synchronisation de tes derniers films'],
  ['img', 'Affiches', 'les affiches et les images à partager'],
  ['still', 'Images de films', 'le quiz « Image du film »'],
  ['top', 'Top 500', 'la roue, le défi et le quiz Top 500 (la dernière liste lue reste utilisable)'],
  ['popular', 'Films populaires', 'les films « Populaires » du quiz (la dernière liste lue reste utilisable)'],
  ['wikidata', 'Filmographies (Wikidata)', 'les fiches cinéaste / acteur et les recommandations par cinéaste'],
];
const STATE_TXT = { ok: 'Fonctionne', closed: 'Accès refusé', down: 'En panne', changed: 'La page a changé', offline: 'Ne répond pas' };
const HEALTH = { busy: false };
const healthBad = h => SOURCES.filter(([id]) => h?.sources?.[id] && h.sources[id].state !== 'ok');
const healthOffline = h => { const l = Object.values(h?.sources || {}); return l.length > 0 && l.every(s => s.state === 'offline'); };
async function runHealth() {
  if (HEALTH.busy) return;
  HEALTH.busy = true; renderHealth();
  try { const h = await api('health'); lsSet('lbx-health', h); } catch (e) { toast(e.message, true); }
  HEALTH.busy = false; renderHealth();
}
function renderHealth() {
  const h = lsGet('lbx-health', null), bad = healthBad(h), off = healthOffline(h);
  $('#healthRun').disabled = HEALTH.busy; $('#healthRun').textContent = HEALTH.busy ? 'Vérification…' : '↻ Vérifier maintenant';
  $('#healthList').innerHTML = !h ? `<p class="muted">${HEALTH.busy ? 'Vérification en cours…' : 'Pas encore vérifié.'}</p>`
    : (off ? '<p class="hwarn">Aucune source ne répond : vérifie ta connexion Internet.</p>' : '') + SOURCES.filter(([id]) => h.sources[id]).map(([id, nm, use]) => {
      const s = h.sources[id];
      return `<div class="hrow ${s.state === 'ok' ? 'ok' : 'ko'}"><i></i><div><b>${esc(nm)}</b><span>${s.state === 'ok' ? 'Pour ' : 'Touché : '}${esc(use)}</span></div><em>${STATE_TXT[s.state]}${s.state !== 'ok' && s.code && s.code !== 200 ? ` (${s.code})` : ''}</em></div>`;
    }).join('') + `<p class="muted">Vérifié le ${new Date(h.at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}.</p>`;
  // bandeau : seulement pour un vrai problème, et pas s'il a déjà été masqué
  const bar = $('#healthBar'), key = bad.map(b => b[0] + h.sources[b[0]].state).join();
  bar.hidden = !bad.length || off || lsGet('lbx-health-hide', '') === key;
  if (!bar.hidden) {
    const why = bad.some(([id]) => h.sources[id].state === 'changed') ? ' Une mise à jour de l’appli sera sans doute nécessaire.' : ' C’est peut-être passager : l’appli revérifie régulièrement.';
    bar.innerHTML = `<span>⚠️ <b>${bad.map(b => esc(b[1])).join(', ')}</b> : ça ne marche plus en ce moment. Touché : ${bad.map(b => esc(b[2])).join(' ; ')}.${why}</span><div class="row"><button class="btn ghost small" data-h="more">Détails</button><button class="btn ghost small" data-h="hide">Masquer</button></div>`;
    bar.onclick = e => { const a = e.target.dataset.h; if (a === 'more') openHealth(); if (a === 'hide') { lsSet('lbx-health-hide', key); bar.hidden = true; } };
  }
  if (h && !bad.length) localStorage.removeItem('lbx-health-hide'); // réparé : une prochaine panne sera de nouveau signalée
}
function openAbout() {
  $('#aboutWeb').hidden = !window.LBX_WEB;
  $('#aboutUpdate').hidden = !!window.LBX_WEB; // la web app se met à jour toute seule, sans demander à GitHub
  if (!$('#aboutDlg').open) $('#aboutDlg').showModal();
}
function openHealth() { renderHealth(); if (!$('#healthDlg').open) $('#healthDlg').showModal(); }
// une fois par jour, ou toutes les heures tant qu'un problème dure
async function autoHealth() {
  if (!S.lib || (!S.lib.username && !Object.keys(S.lib.films).length)) return;
  const h = lsGet('lbx-health', null), age = Date.now() - (h?.at || 0);
  if (age > (healthBad(h).length ? 1 : 20) * 3600e3) await runHealth(); else renderHealth();
}

/* ---------- Mise à jour de l'exe Windows ---------- */
async function checkUpdate() {
  const u = await api('update').catch(() => null);
  renderVersion(u);
  if (!u?.available || (u.phone && !window.LBX_INSTALL_UPDATE) || localStorage.getItem('lbx-skip-update') === u.latest) return;
  updateBar(u);
}
// en haut de la page : l'appli est-elle à jour ?
function renderVersion(u) {
  const el = $('#ver');
  el.hidden = false; el.className = '';
  if (u?.available) {
    const link = u.phone && !window.LBX_INSTALL_UPDATE; // sans le module Android : simple lien
    el.innerHTML = link ? `<a href="${esc(u.page)}">Mise à jour ${esc(u.latest)}<span> disponible</span></a>` : `<button>Mise à jour ${esc(u.latest)}<span> disponible</span></button>`;
    if (!link) el.firstChild.onclick = () => updateBar(u);
  } else if (u?.latest) { el.className = 'ok'; el.textContent = `✓ À jour · ${u.current}`; }
  else if (u?.current) el.textContent = `Version ${u.current} · mise à jour non vérifiée`;
  else if (u && u.exe === false) el.textContent = 'Version dossier · mise à jour non vérifiée';
  else el.hidden = true;
}
function updateBar(u) {
  const bar = $('#updateBar');
  if (!bar.hidden) return;
  bar.innerHTML = `<span>Nouvelle version <b>${esc(u.latest)}</b> disponible (tu as la ${esc(u.current)}).</span>
    <button class="btn" data-upd="go">Mettre à jour</button><button class="btn ghost" data-upd="later" data-tip="Ne plus proposer cette version">Plus tard</button>`;
  bar.hidden = false;
  bar.onclick = async e => {
    const act = e.target.dataset.upd;
    if (act === 'later') { localStorage.setItem('lbx-skip-update', u.latest); bar.hidden = true; return; }
    if (act !== 'go') return;
    if (u.phone) {
      const html = bar.innerHTML, page = u.page;
      bar.innerHTML = '<span>Préparation de la mise à jour…</span>';
      try {
        await backupNow().catch(() => { }); // une copie des données, au cas où
        await window.LBX_INSTALL_UPDATE(p => { bar.innerHTML = `<span>Téléchargement de la nouvelle version… ${p} %</span>`; });
        bar.innerHTML = html; // Android affiche sa demande d'installation ; si elle est refusée, on peut recommencer
      } catch (err) {
        bar.innerHTML = `<span>${esc(err.message)}</span><button class="btn" data-upd="go">Réessayer</button><a class="btn ghost" href="${esc(page)}">Page GitHub</a>`;
      }
      return;
    }
    bar.innerHTML = '<span>Téléchargement de la nouvelle version… L’appli va redémarrer toute seule.</span>';
    const before = (await fetch('/api/version').then(r => r.json()).catch(() => ({}))).version;
    try { await api('update', { method: 'POST' }); }
    catch (err) { bar.hidden = true; return toast(err.message, true, 10000); }
    // le nouvel exe remplace le serveur : on recharge la page dès qu'il répond
    for (let i = 0; i < 60; i++) {
      await new Promise(r => setTimeout(r, 1000));
      const v = await fetch('/api/version').then(r => r.json()).catch(() => null);
      if (v && v.version !== before) return location.reload();
    }
    bar.innerHTML = '<span>La nouvelle version est installée : ferme et rouvre l’appli.</span>';
  };
}

applyTheme(localStorage.getItem('lbx-theme') || 'auto');
wire();
setTimeout(checkUpdate, 3000);
setInterval(checkUpdate, 3600e3 + 60e3);
initReminder();
webInstall();
setTimeout(autoHealth, 9000);
setTimeout(autoBackup, 20000);
setInterval(autoBackup, 10 * 60e3); // appli laissée ouverte, ou fiches en cours de lecture au lancement
setInterval(autoHealth, 15 * 60e3); // ne relance un test que si le dernier est trop vieux
refresh().then(() => {
  if (S.lib?.username) syncRSS(true);
  if (location.search.includes('autospin')) setTimeout(spin, 800); // lancement auto (tests)
}).catch(e => toast(e.message, true));
