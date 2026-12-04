// Runs before the page is drawn (eliya, 2026-12-04): someone who was signed in last time
// sees only the logo while sign-in is checked, not the sign-in button flashing for a moment.
// js/auth.js keeps the hint up to date and takes the class off once it knows.
try {
  if (localStorage.getItem('signedInBefore') === '1') document.documentElement.classList.add('returning');
} catch (e) { /* storage blocked: show the sign-in screen as before */ }

// The words of a language other than Hebrew are asked for now too, not after the code.
try {
  var lang = localStorage.getItem('appLang');
  if (lang && lang !== 'he' && /^[a-z]{2}$/.test(lang)) {
    ['i18n/' + lang + '.js', 'js/words/' + lang + '.js'].forEach(function (href) {
      var link = document.createElement('link');
      link.rel = 'modulepreload';
      link.href = href;
      document.head.appendChild(link);
    });
  }
} catch (e) { /* storage blocked: they load a moment later, as before */ }
