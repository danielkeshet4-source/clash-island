// Trial version: no account, no server, one player against bots. Shows how fast the device draws.
{
  const css = document.createElement('style'); css.textContent = '#partyBtn,#chooseMode,#lgo,#auth,#chatBtn{display:none!important}#rate{position:fixed;z-index:9;left:calc(8px + env(safe-area-inset-left));top:calc(50px + env(safe-area-inset-top));font:700 13px Rubik,sans-serif;color:#fff;background:#0b1a26b0;border-radius:9px;padding:3px 9px;pointer-events:none;direction:rtl}#rateBig{direction:rtl;margin-top:10px;font:700 18px Rubik,sans-serif;color:#ffe08a}'; document.head.append(css);
  const badge = document.createElement('div'); badge.id = 'rate'; document.body.append(badge); let n = 0, from = performance.now(), all = [], low = 99;
  const frame = () => { requestAnimationFrame(frame); n++; const now = performance.now(); if (now - from < 1000) return; const v = n * 1000 / (now - from); n = 0; from = now; if (mode === 'play' && ph !== 'bus') { all.push(v); low = Math.min(low, v); } badge.textContent = Math.round(v) + ' תמונות בשנייה'; }; requestAnimationFrame(frame);
  window.icQueueSelectedMode = () => { if (M.duel) M = MD[0]; all = []; low = 99; start(); };
  const finish = end; end = win => { finish(win); let q = document.getElementById('rateBig'); if (!q) { q = document.createElement('div'); q.id = 'rateBig'; $('em').after(q); } const avg = all.reduce((a, b) => a + b, 0) / (all.length || 1); q.textContent = 'ממוצע: ' + Math.round(avg) + ' תמונות בשנייה · הכי נמוך: ' + Math.round(low === 99 ? 0 : low); };
  if (!acct) { $('an').value = 'PLAYER' + Math.floor(100 + Math.random() * 900); $('ap').value = $('ap2').value = 'trial' + Math.random().toString(36).slice(2); setAM(0); clashIslandSubmitAuth(); }
}
