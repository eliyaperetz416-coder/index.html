// The opening screen (eliya, 2026-12-04): the logo stays until the first real screen is
// ready (the list with its items, the welcome screen, or sign-in), then fades away in
// 0.3 seconds, instead of half-drawn screens jumping into each other.
const FADE_MS = 300;
const LONGEST_WAIT_MS = 6000;
let done = false;

export function splashDone() {
  if (done) return;
  done = true;
  const splash = document.getElementById('splash');
  if (!splash) return;
  // Two frames: the screen underneath is drawn before the logo starts to fade.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    splash.classList.add('leaving');
    setTimeout(() => splash.remove(), FADE_MS + 50);
  }));
}

// Never stuck on the logo: after a few seconds whatever is there shows anyway.
setTimeout(splashDone, LONGEST_WAIT_MS);
