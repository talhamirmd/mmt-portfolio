/*
 * Runs before the first paint and only decides which version of the page to show:
 *   (no class)  plain page, also used when JavaScript is off
 *   js gl       the 3D journey
 *   intro-on    the terminal intro is about to play
 *   reduced     the visitor asked their device for less motion
 * If the 3D version has not started after 15 seconds, the plain page comes back.
 */
(function () {
  var root = document.documentElement;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var seen = true;
  try { seen = sessionStorage.getItem('intro-seen') === '1'; } catch (e) { /* storage blocked: skip the intro */ }

  root.classList.add('js');
  if (reduced) root.classList.add('reduced');
  if (!window.WebGL2RenderingContext) return;

  root.classList.add('gl');
  if (!reduced && !seen && !location.hash) root.classList.add('intro-on');

  /* "Skip intro" works from the first moment, even while the 3D code is still loading. */
  document.addEventListener('click', function (event) {
    if (event.target.id === 'intro-skip') root.classList.remove('intro-on');
  });

  setTimeout(function () {
    if (!root.classList.contains('ready')) root.classList.remove('gl', 'intro-on');
  }, 15000);
})();
