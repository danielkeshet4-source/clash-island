// Change your name or your password, from the lobby.
(() => {
  'use strict';
  const T = {
    en: {
      open: 'Change name or password', title: 'MY ACCOUNT', close: 'Close', name: 'CHANGE NAME', newName: 'New name', rule: '3 to 16 letters, numbers or _ (no spaces). Not your real name.',
      free: 'The first change is free. After that it costs Pearls.', cost: p => `This change costs ${p} Pearls. You have `, goFree: 'CHANGE FOR FREE', goPay: p => `CHANGE FOR ${p} PEARLS`, sure: p => `PRESS AGAIN TO PAY ${p} PEARLS`,
      named: n => `Done! Your name is now ${n}. Log in with it from now on.`, pass: 'CHANGE PASSWORD', old: 'Current password', next: 'New password (at least 4 characters)', again: 'New password again', show: 'Show passwords', goPass: 'CHANGE PASSWORD',
      passed: 'Done! Your password was changed. Other devices need to log in again.', match: 'The two new passwords do not match.', short: 'Use a password with at least 4 characters.', samePass: 'That is already your password.', loading: 'One moment...',
      lobby: 'Leave the match first.',
      errors: { signed_out: 'Log out and log in once, then try again.', taken: 'That name is taken. Try another one.', invalid: 'Names use 3 to 16 letters, numbers or _ (no spaces).', same: 'That is already your name.', pearls: 'Not enough Pearls. Win matches to earn more.', price: 'The price has changed. Look again and press once more.', password: 'The current password is wrong.', slow_down: 'Too many attempts. Wait a minute.', unavailable: 'Could not reach the server. Nothing was changed.' }
    },
    he: {
      open: 'שינוי שם או סיסמה', title: 'החשבון שלי', close: 'סגירה', name: 'שינוי שם', newName: 'שם חדש', rule: '3 עד 16 אותיות, מספרים או _ (בלי רווחים). לא השם האמיתי.',
      free: 'השינוי הראשון חינם. אחר כך זה עולה פנינים.', cost: p => `השינוי הזה עולה ${p} פנינים. יש לך `, goFree: 'שינוי בחינם', goPay: p => `שינוי ב-${p} פנינים`, sure: p => `לחצו שוב כדי לשלם ${p} פנינים`,
      named: n => `השם שונה ל-${n}. מעכשיו מתחברים איתו.`, pass: 'שינוי סיסמה', old: 'הסיסמה הנוכחית', next: 'סיסמה חדשה (לפחות 4 תווים)', again: 'שוב הסיסמה החדשה', show: 'הצגת הסיסמאות', goPass: 'שינוי הסיסמה',
      passed: 'הסיסמה שונתה. במכשירים אחרים צריך להתחבר מחדש.', match: 'שתי הסיסמאות החדשות לא זהות.', short: 'צריך סיסמה של לפחות 4 תווים.', samePass: 'זו כבר הסיסמה שלך.', loading: 'רק רגע...',
      lobby: 'צריך לצאת מהמשחק קודם.',
      errors: { signed_out: 'צריך להתנתק ולהתחבר פעם אחת, ואז לנסות שוב.', taken: 'השם הזה תפוס. נסו שם אחר.', invalid: 'שם הוא 3 עד 16 אותיות, מספרים או _ (בלי רווחים).', same: 'זה כבר השם שלך.', pearls: 'אין לך מספיק פנינים. מנצחים במשחקים ומקבלים עוד.', price: 'המחיר השתנה. בדקו ולחצו שוב.', password: 'הסיסמה הנוכחית שגויה.', slow_down: 'יותר מדי ניסיונות. חכו דקה.', unavailable: 'אין חיבור לשרת. שום דבר לא השתנה.' }
    }
  };
  const t = () => T[quickLanguage] || T.en;
  const css = document.createElement('style'); css.textContent = `
.lobby .me #acOpen{width:30px;height:30px;min-width:0;padding:0;margin-inline-start:6px;vertical-align:middle;display:inline-grid;place-items:center;border-radius:9px;border:1px solid #ffffff33;background:#ffffff1f;color:#ffd23f;cursor:pointer}.lobby .me #acOpen:hover{background:#ffffff38}
@media (max-height:560px){.lobby .me #acOpen{position:absolute;top:-12px;inset-inline-end:-8px;background:#2b3a72}}
#acOpen svg{width:15px;height:15px;pointer-events:none}
#acWrap{position:fixed;inset:0;z-index:2147482100;display:flex;padding:12px;overflow:auto;background:#050a1ccc;backdrop-filter:blur(6px)}#acWrap[hidden]{display:none}
#acCard{width:min(440px,100%);margin:auto;border-radius:20px;overflow:hidden;border:1px solid #8f7bff55;background:linear-gradient(165deg,#17214a,#0b1128);color:#eef4ff;font:500 14px/1.45 Rubik,sans-serif;box-shadow:0 30px 80px #000b}
#acCard header{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:12px 18px;background:linear-gradient(100deg,#6d35d9,#1f8f8a)}#acCard h2{margin:0;font:24px 'Lilita One',Rubik,sans-serif}
#acCard form{display:flex;flex-direction:column;gap:9px;padding:14px 18px 16px}#acCard form+form{border-top:1px solid #ffffff1f}
#acCard h3{margin:0;font:18px 'Lilita One',Rubik,sans-serif;color:#ffd23f}#acCard p{margin:0;color:#b9c8f0}#acCard p b{color:#fff}
#acCard label{display:flex;flex-direction:column;gap:4px;font-weight:700;font-size:13px}#acCard label.acShow{flex-direction:row;align-items:center;gap:8px;font-weight:500;min-height:30px;cursor:pointer}
#acCard input:not([type=checkbox]){width:100%;min-height:42px;padding:0 12px;border-radius:10px;border:1px solid #ffffff44;background:#0007;color:#fff;font:500 16px Rubik,sans-serif}#acCard input[type=checkbox]{width:18px;height:18px;accent-color:#ffd23f}
#acCard button{font:800 14px Rubik,sans-serif;min-height:42px;padding:0 14px;border-radius:10px;border:1px solid #ffffff33;background:#ffffff1f;color:#fff;cursor:pointer}#acCard form button{background:#ffd23f;border-color:#ffd23f;color:#1a1438}#acCard form button.sure{background:#ff8a3d;border-color:#ff8a3d}#acCard button:disabled{opacity:.5;cursor:default}
#acCard button:focus-visible,#acCard input:focus-visible,#acOpen:focus-visible{outline:3px solid #ffd23f;outline-offset:2px}
#acCard [role=status]{color:#ff9d8a;font-weight:700}#acCard [role=status].ok{color:#6ff0ad}#acCard [role=status]:empty{display:none}`;
  document.head.append(css);

  const wrap = document.createElement('div'); wrap.id = 'acWrap'; wrap.hidden = true;
  wrap.innerHTML = `<div id="acCard" role="dialog" aria-modal="true" aria-labelledby="acTitle" tabindex="-1">
<header><h2 id="acTitle"></h2><button type="button" id="acClose"></button></header>
<form id="acNameForm" novalidate><h3 id="acNameHead"></h3><p id="acPrice"></p><label><span id="acNewLabel"></span><input id="acNew" maxlength="16" autocomplete="off" spellcheck="false" autocapitalize="off" dir="auto"></label><p id="acRule"></p><button id="acNameGo"></button><div id="acNameMsg" role="status"></div></form>
<form id="acPassForm" novalidate><h3 id="acPassHead"></h3><input id="acUser" autocomplete="username" hidden><label><span id="acOldLabel"></span><input type="password" id="acOld" maxlength="64" autocomplete="current-password"></label><label><span id="acNextLabel"></span><input type="password" id="acNext" maxlength="64" autocomplete="new-password"></label><label><span id="acAgainLabel"></span><input type="password" id="acAgain" maxlength="64" autocomplete="new-password"></label><label class="acShow"><input type="checkbox" id="acShow"><span id="acShowLabel"></span></label><button id="acPassGo"></button><div id="acPassMsg" role="status"></div></form></div>`;
  document.body.append(wrap);
  // Typing here must not move the character or press the lobby's keys.
  for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'keydown', 'keyup', 'wheel']) wrap.addEventListener(type, e => e.stopPropagation());

  const pencil = $('acOpen');
  pencil.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-5L16.5 3.5a2.1 2.1 0 0 1 3 0l1 1a2.1 2.1 0 0 1 0 3L9 19z"/></svg>';
  const row = document.createElement('div'); row.className = 'qs-row'; row.innerHTML = '<button type="button" id="acSettings" style="background:none;border:0;color:#ffd23f;font:inherit;text-decoration:underline;cursor:pointer;padding:8px 0"></button>';
  $('accountPrivacy').before(row);

  let price = null, armed = false, busy = false, back = null;
  const say = (id, text, ok) => { $(id).textContent = text || ''; $(id).classList.toggle('ok', !!ok); };
  const why = code => t().errors[code] || t().errors.unavailable;
  function label() {
    const x = t(); wrap.dir = quickLanguage === 'he' ? 'rtl' : 'ltr';
    for (const [id, text] of [['acTitle', x.title], ['acClose', x.close], ['acNameHead', x.name], ['acNewLabel', x.newName], ['acRule', x.rule], ['acPassHead', x.pass], ['acOldLabel', x.old], ['acNextLabel', x.next], ['acAgainLabel', x.again], ['acShowLabel', x.show], ['acPassGo', x.goPass], ['acSettings', x.open]]) $(id).textContent = text;
    pencil.title = x.open; pencil.setAttribute('aria-label', x.open);
    drawPrice();
  }
  function drawPrice() {
    const x = t(), u = acct && users()[acct], box = $('acPrice'), go = $('acNameGo');
    box.textContent = price === null ? x.loading : price ? x.cost(price) : x.free;
    if (price) { const b = document.createElement('b'); b.textContent = String((u && Number(u.kbucks)) || 0); box.append(b, '.'); }
    go.textContent = price ? (armed ? x.sure(price) : x.goPay(price)) : x.goFree;
    go.classList.toggle('sure', armed); go.disabled = busy || price === null;
  }
  async function loadPrice() {
    price = null; armed = false; drawPrice();
    const r = await icCloud.renamePrice();
    if (r.error) { $('acPrice').textContent = ''; return say('acNameMsg', why(r.error)); }
    price = r.price; drawPrice();
  }
  function show(on) {
    if (!on) { wrap.hidden = true; for (const id of ['acOld', 'acNext', 'acAgain']) $(id).value = ''; if (back && back.isConnected) back.focus(); return; }
    if (mode !== 'lobby') return toast(t().lobby);
    if (!acct || !users()[acct]) return;
    back = document.activeElement; closeQuickSettings(false);
    for (const id of ['acNew', 'acOld', 'acNext', 'acAgain']) $(id).value = '';
    $('acUser').value = users()[acct].name; $('acShow').checked = false; $('acShow').onchange();
    say('acNameMsg'); say('acPassMsg'); label();
    wrap.hidden = false; $('acCard').focus(); loadPrice();
  }
  $('acShow').onchange = () => { for (const id of ['acOld', 'acNext', 'acAgain']) $(id).type = $('acShow').checked ? 'text' : 'password'; };
  $('acNew').oninput = () => { if (armed) { armed = false; drawPrice(); } say('acNameMsg'); };
  $('acNameForm').onsubmit = async e => {
    e.preventDefault(); if (busy || price === null) return;
    const x = t(), name = $('acNew').value.trim().normalize('NFC'), u = users()[acct];
    if (!u) return say('acNameMsg', why('signed_out'));
    if (!NAME_RE.test(name)) return say('acNameMsg', why('invalid'));
    if (name === u.name) return say('acNameMsg', why('same'));
    if ((Number(u.kbucks) || 0) < price) return say('acNameMsg', why('pearls'));
    if (price && !armed) { armed = true; say('acNameMsg'); return drawPrice(); }
    busy = true; armed = false; drawPrice(); say('acNameMsg', x.loading, true);
    const r = await icCloud.rename(name, price).catch(() => ({ error: 'unavailable' }));
    busy = false;
    if (r.ok) { $('acNew').value = ''; $('acUser').value = name; await loadPrice(); return say('acNameMsg', t().named(name), true); }
    if (r.error === 'price') { price = Number(r.price) || 0; }
    drawPrice(); say('acNameMsg', why(r.error));
  };
  $('acPassForm').onsubmit = async e => {
    e.preventDefault(); if (busy) return;
    const x = t(), old = $('acOld').value, next = $('acNext').value;
    if (!old) return say('acPassMsg', why('password'));
    if (next.length < 4) return say('acPassMsg', x.short);
    if (next !== $('acAgain').value) return say('acPassMsg', x.match);
    if (next === old) return say('acPassMsg', x.samePass);
    busy = true; $('acPassGo').disabled = true; say('acPassMsg', x.loading, true);
    const r = await icCloud.changePassword(old, next).catch(() => ({ error: 'unavailable' }));
    busy = false; $('acPassGo').disabled = false; drawPrice();
    if (!r.ok) return say('acPassMsg', why(r.error));
    for (const id of ['acOld', 'acNext', 'acAgain']) $(id).value = '';
    say('acPassMsg', t().passed, true);
  };
  pencil.onclick = $('acSettings').onclick = () => show(true);
  $('acClose').onclick = () => show(false);
  wrap.addEventListener('pointerdown', e => { if (e.target === wrap) show(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !wrap.hidden) { e.stopImmediatePropagation(); show(false); } }, true);
  $('quickLanguage').addEventListener('change', label); label();
})();
