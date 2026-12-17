// Démarrage, avant l'affichage. Dans un fichier à part (et non dans index.html) pour que la politique
// de sécurité du contenu puisse interdire tout script écrit dans la page.
// Thème de couleurs, appliqué avant l'affichage (pas de flash).
(function () { var t = localStorage.getItem('lbx-theme') || 'auto'; if (t === 'auto') t = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'; document.documentElement.dataset.theme = t; })();
// Appli Android et web app : le cœur tourne dans la page (native.mjs) ; app.js attend qu'il soit prêt.
window.LBX_NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
if (window.LBX_NATIVE || window.LBX_WEB || /[?&]native\b/.test(location.search)) window.lbxReady = new Promise(function (r) { window.lbxReadyResolve = r; });
