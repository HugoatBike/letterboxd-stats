# Web app (iPhone, iPad, tout navigateur)

- `functions/relay.js` : le relais vers Letterboxd (Cloudflare Pages Functions).
- `dist/` : le site, fabriqué par `npm run build:web` (ne pas modifier à la main, pas dans git).

Mise en ligne : `npm run deploy:web` (compte Cloudflare connecté avec `npx wrangler login`),
ou automatiquement par GitHub si le secret `CLOUDFLARE_API_TOKEN` est configuré (voir le README principal).
