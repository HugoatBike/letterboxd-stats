// PC : la fenêtre de l'appli tourne dans Edge ou Chrome, qui garderait les liens pour lui.
// On demande donc au serveur local de les ouvrir dans le navigateur par défaut de Windows.
// (Android : c'est native.mjs qui s'en occupe.)
if (!window.LBX_NATIVE && !window.lbxReady) {
  const openLink = e => {
    if (e.type === 'auxclick' && e.button !== 1) return; // clic du milieu seulement
    const a = e.target.closest?.('a[href^="http"]');
    if (!a || a.origin === location.origin || a.hasAttribute('download')) return;
    e.preventDefault();
    fetch('/api/open-link', { method: 'POST', body: JSON.stringify({ url: a.href }) })
      .then(r => { if (!r.ok) throw 0; })
      .catch(() => window.open(a.href, '_blank', 'noopener'));
  };
  document.addEventListener('click', openLink, true);
  document.addEventListener('auxclick', openLink, true);
}
