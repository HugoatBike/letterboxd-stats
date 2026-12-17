// Relais de la web app (Cloudflare Pages Functions) : le navigateur n'a pas le droit de lire Letterboxd
// depuis un autre site, alors la page passe par ici. Volontairement étroit :
//   - lecture seule (GET), sans cookie ni compte : seulement des pages publiques ;
//   - Letterboxd et ses images, rien d'autre, redirections comprises ;
//   - réservé à la web app : les autres sites et les appels sans page d'origine (scripts) sont refusés ;
//   - réponses gardées en cache chez Cloudflare, pour ne pas redemander la même page à Letterboxd ;
//   - réponses servies « sous bac à sable » : une page Letterboxd ouverte ici ne peut rien exécuter.
// Appel : /relay?u=<adresse>  →  la page, avec X-Status (code de Letterboxd) et X-Final-Url (après redirections).
const HOSTS = /^(letterboxd\.com|boxd\.it|[a-z]\.ltrbxd\.com)$/;
// l'appli se présente pour ce qu'elle est (pas de faux navigateur), avec l'adresse du projet
const UA = 'LetterboxdStats (+https://github.com/HugoatBike/letterboxd-stats)';
const MAX_REDIRECTS = 5;
// durée de cache, en secondes : images et fiches de films une semaine, listes six heures, flux RSS jamais
const ttl = u => u.hostname.endsWith('ltrbxd.com') || u.pathname.startsWith('/film/') ? 7 * 86400 : /\/rss\/?$/.test(u.pathname) ? 0 : 6 * 3600;
const allowed = u => u.protocol === 'https:' && HOSTS.test(u.hostname) && !u.username && !u.password && !u.port;

// La demande vient-elle de la web app ? Les navigateurs récents le disent (Sec-Fetch-Site) ;
// les plus anciens (iOS avant 16.4) envoient seulement le Referer, qui doit être une page de ce site.
function fromApp(request) {
  const site = request.headers.get('sec-fetch-site');
  if (site) return site === 'same-origin';
  try { return new URL(request.headers.get('referer') || '').host === new URL(request.url).host; } catch { return false; }
}

const refuse = (text, status) => new Response(text, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });

export async function onRequestGet({ request }) {
  if (!fromApp(request)) return refuse('Réservé à la web app Letterboxd Stats.', 403);
  let target;
  try { target = new URL(new URL(request.url).searchParams.get('u') || ''); } catch { return refuse('Adresse invalide.', 400); }
  if (!allowed(target)) return refuse('Adresse refusée.', 400);

  // redirections suivies à la main : chacune doit rester chez Letterboxd
  let r, url = target;
  try {
    for (let hop = 0; ; hop++) {
      const keep = ttl(url);
      r = await fetch(url.href, {
        headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9' },
        redirect: 'manual',
        cf: keep ? { cacheEverything: true, cacheTtlByStatus: { '200-299': keep, '300-599': 0 } } : { cacheTtl: 0 },
      });
      const loc = r.status >= 300 && r.status < 400 && r.headers.get('location');
      if (!loc) break;
      if (hop >= MAX_REDIRECTS) return refuse('Trop de redirections.', 502);
      url = new URL(loc, url);
      if (!allowed(url)) return refuse('Redirection refusée.', 502);
    }
  } catch { return refuse('Letterboxd ne répond pas.', 502); }

  const h = new Headers({
    'Content-Type': r.headers.get('content-type') || 'application/octet-stream',
    'X-Status': String(r.status),
    'X-Final-Url': url.href,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "sandbox; default-src 'none'",
  });
  return new Response(r.body, { status: r.status === 304 ? 200 : r.status, headers: h });
}
