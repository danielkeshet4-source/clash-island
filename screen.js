/* Full screen on tablets and phones, and no accidental zoom while playing. */
(() => {
  const root = document.documentElement, $ = id => document.getElementById(id);
  const enterFn = root.requestFullscreen || root.webkitRequestFullscreen, exitFn = document.exitFullscreen || document.webkitExitFullscreen;
  const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  const installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches && !isFull();
  const touch = matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 1;
  const he = () => localStorage.getItem('icLanguage') === 'he', L = (h, e) => (he() ? h : e);
  const wanted = () => localStorage.getItem('icFullscreen') !== 'off';

  // ---- no zoom ----
  // Safari on iPad ignores "user-scalable=no", so the pinch itself is refused here.
  // Pointer events still arrive, so moving, aiming and shooting together work as before.
  const stop = e => { if (e.cancelable) e.preventDefault(); };
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(type, stop, { passive: false });
  document.addEventListener('touchmove', e => { if (e.touches.length > 1 || e.scale && e.scale !== 1) stop(e); }, { passive: false });
  document.addEventListener('dblclick', e => { if (touch) stop(e); }, { passive: false });
  // If the page is zoomed anyway, it goes back to its normal size.
  const view = window.visualViewport, meta = document.querySelector('meta[name=viewport]');
  if (view && touch) { const base = meta.content; let t = 0; view.addEventListener('resize', () => { if (view.scale > 1.02 && !t) { meta.content = base + ', minimum-scale=1'; t = setTimeout(() => { meta.content = base; scrollTo(0, 0); t = 0; }, 300); } }); }

  // ---- full screen ----
  async function enter() {
    if (!enterFn || isFull()) return;
    try { await enterFn.call(root, { navigationUI: 'hide' }); } catch { return; }
    try { await screen.orientation.lock('landscape'); } catch { /* iPad turns by itself */ }
  }
  function toggle() {
    if (!enterFn) return help(true);
    if (isFull()) { localStorage.setItem('icFullscreen', 'off'); exitFn.call(document); } else { localStorage.removeItem('icFullscreen'); enter(); }
  }

  const css = document.createElement('style');
  css.textContent = `
@media (pointer:coarse),(max-width:900px){:where(body *){touch-action:pan-x pan-y}}
#scBtn{position:fixed;z-index:7;width:46px;height:46px;padding:0;border:1px solid #ffffff99;border-radius:12px;background:#102448cc;color:#fff;display:grid;place-items:center;cursor:pointer;touch-action:manipulation}
#scBtn[hidden],#scHelp[hidden],.qs-row[hidden]{display:none!important}#scBtn svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}
#scBtn{left:calc(12px + env(safe-area-inset-left,0px));top:calc(96px + env(safe-area-inset-top,0px))}body.play #scBtn{left:calc(188px + env(safe-area-inset-left,0px));top:calc(8px + env(safe-area-inset-top,0px));height:36px;border-radius:10px}
@media (max-height:560px){body:not(.play) #scBtn{left:calc(214px + env(safe-area-inset-left,0px));top:calc(84px + env(safe-area-inset-top,0px))}}
@media (orientation:portrait) and (max-width:700px){body:not(.play) #scBtn{left:auto;right:12px;top:calc(122px + env(safe-area-inset-top,0px))}body.play #scBtn{left:calc(8px + env(safe-area-inset-left,0px));top:calc(134px + env(safe-area-inset-top,0px));width:54px}}
body.overlay #scBtn{display:none}body:not(.play):has(.lobby nav .tab.on:not([data-t=play])) #scBtn{display:none}
#scHelp{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:18px;background:#030618d9}#scHelp div{max-width:420px;background:#14204a;color:#fff;border:1px solid #9fb4ff66;border-radius:16px;padding:20px 22px;font:500 17px/1.5 Rubik,sans-serif}#scHelp b{font-size:21px}#scHelp ol{margin:10px 0 16px;padding-inline-start:22px}#scHelp button,#screenGo{min-height:44px;padding:0 20px;border:0;border-radius:10px;background:#ffd23f;color:#132238;font:800 16px Rubik,sans-serif;cursor:pointer}`;
  document.head.append(css);

  const btn = document.createElement('button'); btn.id = 'scBtn'; btn.type = 'button';
  btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>';
  btn.onclick = toggle; for (const type of ['pointerdown', 'mousedown']) btn.addEventListener(type, e => e.stopPropagation()); document.body.append(btn);

  // iPhones have no full screen button in the browser. Opening from the Home Screen does the same.
  const box = document.createElement('div'); box.id = 'scHelp'; box.hidden = true; box.setAttribute('role', 'dialog'); document.body.append(box);
  function help(show) {
    box.hidden = !show; if (!show) return; box.dir = he() ? 'rtl' : 'ltr';
    box.innerHTML = `<div><b>${L('מסך מלא באייפון', 'Full screen on iPhone')}</b><ol><li>${L('לוחצים על כפתור השיתוף בדפדפן', 'Tap the Share button in the browser')}</li><li>${L('בוחרים "הוספה למסך הבית"', 'Choose "Add to Home Screen"')}</li><li>${L('פותחים את המשחק מהסמל החדש ונכנסים לחשבון', 'Open the game from the new icon and sign in')}</li></ol><button type="button">${L('הבנתי', 'Got it')}</button></div>`;
    box.querySelector('button').onclick = () => help(false);
  }

  const go = $('screenGo');
  function draw() {
    const on = isFull(), playing = document.body.classList.contains('play'); btn.hidden = !touch || installed || on || playing && !enterFn;
    btn.setAttribute('aria-label', L('מסך מלא', 'Full screen')); go.textContent = on ? L('לצאת', 'Exit') : L('להפעיל', 'Turn on'); go.closest('.qs-row').hidden = installed || !touch;
  }
  go.onclick = toggle; $('quickLanguage').addEventListener('change', draw); $('quickReset').addEventListener('click', () => setTimeout(draw));
  for (const type of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(type, () => { draw(); if (typeof fit === 'function') { fit(); setTimeout(fit, 350); } });
  new MutationObserver(draw).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  // On touch screens a match starts in full screen, unless the player turned it off.
  $('play').addEventListener('click', () => { if (touch && wanted()) enter(); });
  draw();
})();
