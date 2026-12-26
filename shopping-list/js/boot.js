// Runs before the page is drawn: the opening screen gets the colours chosen in the
// settings (dark or light) right away, not a white flash first.
try {
  var theme = localStorage.getItem('appTheme');
  if (theme !== 'light' && theme !== 'dark') {
    theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.documentElement.setAttribute('data-theme', theme);
} catch (e) { /* storage blocked: the app sets the colours a moment later, as before */ }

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
