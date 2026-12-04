// Runs before the page is drawn (eliya, 2026-12-04): someone who was signed in last time
// sees only the logo while sign-in is checked, not the sign-in button flashing for a moment.
// js/auth.js keeps the hint up to date and takes the class off once it knows.
try {
  if (localStorage.getItem('signedInBefore') === '1') document.documentElement.classList.add('returning');
} catch (e) { /* storage blocked: show the sign-in screen as before */ }
