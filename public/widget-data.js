// Données du widget (PC et Android), calculées à partir de la bibliothèque.
// Script classique : définit widgetData() pour app.js et widget.html.
function widgetData(lib, meta, top) {
  const months = {}, years = {};
  for (const e of lib.diary) {
    months[e.watchedDate.slice(0, 7)] = (months[e.watchedDate.slice(0, 7)] || 0) + 1;
    years[e.watchedDate.slice(0, 4)] = (years[e.watchedDate.slice(0, 4)] || 0) + 1;
  }
  const keep = (o, n) => Object.fromEntries(Object.entries(o).sort().slice(-n)); // le widget choisit le mois en cours
  const lastE = lib.diary[lib.diary.length - 1], lf = lastE && lib.films[lastE.key];
  const last = lf ? { title: (lf.slug && meta[lf.slug]?.title) || lf.name, year: lf.year, rating: lastE.rating ?? lf.rating ?? null, date: lastE.watchedDate, slug: lf.slug } : null;
  // idées pour ce soir : la watchlist, sinon les films du Top 500 pas encore vus
  const seen = new Set(Object.values(lib.films).filter(f => f.watched && f.slug).map(f => f.slug));
  const wl = lib.watchlist.filter(w => !w.slug || !seen.has(w.slug));
  let ideas = wl.map(w => ({ title: (w.slug && meta[w.slug]?.title) || w.name, year: w.year, slug: w.slug || null, runtime: (w.slug && meta[w.slug]?.runtime) || null }));
  if (!ideas.length && top) ideas = top.films.filter(f => !seen.has(f.slug)).slice(0, 60).map(f => ({ title: f.name, year: f.year, slug: f.slug, runtime: meta[f.slug]?.runtime || null, rank: f.rank }));
  return {
    v: 1,
    user: lib.username,
    months: keep(months, 3),
    years: keep(years, 2),
    last,
    ideas: ideas.slice(0, 60),
    ideasFrom: wl.length ? 'watchlist' : 'top500',
    top500: top ? top.films.filter(f => seen.has(f.slug)).length : null,
    updatedAt: new Date().toISOString(),
  };
}
