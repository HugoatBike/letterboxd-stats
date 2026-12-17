// Langue de l'interface : français ou anglais.
// Le choix est gardé dans localStorage (lbx-lang) ; au premier lancement, l'appli suit la langue de l'appareil
// (français si l'appareil est en français, anglais sinon). Changer de langue recharge la page.
// Dans le code, chaque texte est écrit dans les deux langues : L('Fermer', 'Close').
// Dans index.html, l'anglais est dans data-en (contenu) et data-en-<attribut> (title, placeholder, aria-label…).
(function () {
  var saved = null;
  try { saved = localStorage.getItem('lbx-lang'); } catch (e) { }
  var lang = saved === 'fr' || saved === 'en' ? saved : /^fr\b/i.test(navigator.language || '') ? 'fr' : 'en';
  window.LANG = lang;
  window.EN = lang === 'en';
  window.L = function (fr, en) { return window.EN ? en : fr; };
  window.LOCALE = window.EN ? 'en-US' : 'fr-FR';
  window.DEC = window.EN ? '.' : ','; // séparateur décimal
  document.documentElement.lang = lang;
  window.i18nApply = function (root) {
    if (!window.EN) return;
    (root || document).querySelectorAll('*').forEach(function (el) {
      for (var i = 0; i < el.attributes.length; i++) {
        var a = el.attributes[i];
        if (a.name === 'data-en') el.innerHTML = a.value;
        else if (a.name.indexOf('data-en-') === 0) el.setAttribute(a.name.slice(8), a.value);
      }
    });
  };
})();
