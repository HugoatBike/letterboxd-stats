// Relais de la web app (Cloudflare Pages Functions) : le navigateur n'a pas le droit de lire Letterboxd
// depuis un autre site, alors la page passe par ici. Volontairement étroit :
//   - lecture seule (GET), sans cookie ni compte : seulement des pages publiques ;
//   - Letterboxd et ses images, rien d'autre, redirections comprises ;
//   - réservé à la web app : les autres sites et les appels sans page d'origine (scripts) sont refusés ;
//   - réponses gardées en cache chez Cloudflare, communes à tous : une page n'est demandée à Letterboxd qu'une fois ;
//   - réponses servies « sous bac à sable » : une page Letterboxd ouverte ici ne peut rien exécuter.
// Appel : /relay?u=<adresse>  →  la page, avec X-Status (code de Letterboxd), X-Final-Url (après redirections)
// et X-Cache (HIT : servie depuis le cache, MISS : demandée à Letterboxd).
const HOSTS = /^(letterboxd\.com|boxd\.it|[a-z]\.ltrbxd\.com)$/;
// l'appli se présente pour ce qu'elle est (pas de faux navigateur), avec l'adresse du projet
const UA = 'LetterboxdStats (+https://github.com/HugoatBike/letterboxd-stats)';
const MAX_REDIRECTS = 5;
// Cache partagé entre tous les utilisateurs, en secondes : une fiche de film demandée une fois sert à tout le monde.
// Images, fiches de films et liens courts une semaine, listes et pages d'acteurs six heures,
// flux RSS jamais (c'est là que sont les films vus de chacun : ils doivent toujours être à jour).
const ttl = u => /\/rss\/?$/.test(u.pathname) ? 0
  : u.hostname.endsWith('ltrbxd.com') || u.hostname === 'boxd.it' || u.pathname.startsWith('/film/') ? 7 * 86400 : 6 * 3600;
const allowed = u => u.protocol === 'https:' && HOSTS.test(u.hostname) && !u.username && !u.password && !u.port;

// La demande vient-elle de la web app ? Les navigateurs récents le disent (Sec-Fetch-Site) ;
// les plus anciens (iOS avant 16.4) envoient seulement le Referer, qui doit être une page de ce site.
function fromApp(request) {
  const site = request.headers.get('sec-fetch-site');
  if (site) return site === 'same-origin';
  try { return new URL(request.headers.get('referer') || '').host === new URL(request.url).host; } catch { return false; }
}

const refuse = (text, status) => new Response(text, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });

// en-têtes envoyés au navigateur : jamais de cache chez lui, rien d'exécutable
const outHeaders = (type, status, finalUrl, hit) => new Headers({
  'Content-Type': type || 'application/octet-stream',
  'X-Status': String(status),
  'X-Final-Url': finalUrl,
  'X-Cache': hit ? 'HIT' : 'MISS',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "sandbox; default-src 'none'",
});

export async function onRequestGet({ request, waitUntil }) {
  if (!fromApp(request)) return refuse('Réservé à la web app Letterboxd Stats.', 403);
  let target;
  try { target = new URL(new URL(request.url).searchParams.get('u') || ''); } catch { return refuse('Adresse invalide.', 400); }
  if (!allowed(target)) return refuse('Adresse refusée.', 400);

  // déjà demandée par quelqu'un ? (la clé ne dépend que de l'adresse Letterboxd, pas de qui la demande)
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = new Request(new URL('/relay?u=' + encodeURIComponent(target.href), request.url).href);
  const keep = ttl(target);
  if (cache && keep) {
    try {
      const hit = await cache.match(key);
      if (hit) return new Response(hit.body, { status: 200, headers: outHeaders(hit.headers.get('content-type'), hit.headers.get('x-status') || 200, hit.headers.get('x-final-url') || target.href, true) });
    } catch { /* cache indisponible : on va chez Letterboxd */ }
  }

  // redirections suivies à la main : chacune doit rester chez Letterboxd
  let r, url = target;
  try {
    for (let hop = 0; ; hop++) {
      r = await fetch(url.href, { headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9' }, redirect: 'manual' });
      const loc = r.status >= 300 && r.status < 400 && r.headers.get('location');
      if (!loc) break;
      if (hop >= MAX_REDIRECTS) return refuse('Trop de redirections.', 502);
      url = new URL(loc, url);
      if (!allowed(url)) return refuse('Redirection refusée.', 502);
    }
  } catch { return refuse('Letterboxd ne répond pas.', 502); }

  const type = r.headers.get('content-type');
  // seules les réponses complètes sont gardées (pas les erreurs ni les refus de Letterboxd), pour la plus courte des deux durées
  const store = Math.min(keep, ttl(url));
  if (cache && store && r.status === 200) {
    const [mine, kept] = r.body.tee();
    const saved = new Response(kept, { headers: { 'Content-Type': type || 'application/octet-stream', 'X-Status': '200', 'X-Final-Url': url.href, 'Cache-Control': `public, max-age=${store}` } });
    waitUntil(cache.put(key, saved).catch(() => {}));
    return new Response(mine, { status: 200, headers: outHeaders(type, 200, url.href, false) });
  }
  return new Response(r.body, { status: r.status === 304 ? 200 : r.status, headers: outHeaders(type, r.status, url.href, false) });
}
