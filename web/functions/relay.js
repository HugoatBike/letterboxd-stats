// Relais de la web app (Cloudflare Pages Functions) : le navigateur n'a pas le droit de lire Letterboxd
// depuis un autre site, alors la page passe par ici. Volontairement étroit :
//   - lecture seule (GET), sans cookie ni compte : seulement des pages publiques ;
//   - Letterboxd et ses images, rien d'autre ;
//   - refusé aux autres sites (un navigateur indique d'où vient la demande) ;
//   - réponses gardées en cache chez Cloudflare, pour ne pas redemander la même page à Letterboxd.
// Appel : /relay?u=<adresse>  →  la page, avec X-Status (code de Letterboxd) et X-Final-Url (après redirections).
const HOSTS = /^(letterboxd\.com|boxd\.it|[a-z]\.ltrbxd\.com)$/;
// l'appli se présente pour ce qu'elle est (pas de faux navigateur), avec l'adresse du projet
const UA = 'LetterboxdStats (+https://github.com/HugoatBike/letterboxd-stats)';
// durée de cache, en secondes : images et fiches de films une semaine, listes six heures, flux RSS jamais
const ttl = u => u.hostname.endsWith('ltrbxd.com') || u.pathname.startsWith('/film/') ? 7 * 86400 : /\/rss\/?$/.test(u.pathname) ? 0 : 6 * 3600;

export async function onRequestGet({ request }) {
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin') return new Response('Réservé à la web app Letterboxd Stats.', { status: 403 });
  let target;
  try { target = new URL(new URL(request.url).searchParams.get('u') || ''); } catch { return new Response('Adresse invalide.', { status: 400 }); }
  if (target.protocol !== 'https:' || !HOSTS.test(target.hostname) || target.username || target.port) return new Response('Adresse refusée.', { status: 400 });

  const keep = ttl(target);
  let r;
  try {
    r = await fetch(target.href, {
      headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9' },
      redirect: 'follow',
      cf: keep ? { cacheEverything: true, cacheTtlByStatus: { '200-299': keep, '300-599': 0 } } : { cacheTtl: 0 },
    });
  } catch { return new Response('Letterboxd ne répond pas.', { status: 502 }); }
  const h = new Headers({
    'Content-Type': r.headers.get('content-type') || 'application/octet-stream',
    'X-Status': String(r.status),
    'X-Final-Url': r.url || target.href,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  return new Response(r.body, { status: r.status === 304 ? 200 : r.status, headers: h });
}
