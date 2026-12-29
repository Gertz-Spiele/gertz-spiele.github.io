/* =====================================================================
   ADMIN-BEREICH
   Schritt 1: Admin-Code (öffnet die verschlüsselte Code-Liste)
   Schritt 2: GitHub-Schlüssel (darf nur in dieses eine Repository schreiben)
              Er bleibt verschlüsselt in diesem Browser und wird nie hochgeladen.
   ===================================================================== */
{
const Z = Zugang, P = Z.speicher, $ = i => document.getElementById(i), M = $('m');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const datum = d => d ? new Date(d + 'T12:00').toLocaleDateString('de-DE') : '';
let sitz = P.lies(sessionStorage, 'hs-admin'), D = null, zeit = 0;           // sitz = { a: Admin-Schlüssel, spiele: { id: Spiel-Schlüssel }, token }
const toast = t => { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(zeit); zeit = setTimeout(() => $('toast').hidden = true, 5000); };
const fehler = t => `<p class="meldung fehler" role="alert">${esc(t)}</p>`;
const adresse = new URL('..', location.href).href.split('#')[0];

/* Lädt den neuesten Stand direkt von GitHub (nicht erst nach dem Veröffentlichen) */
async function laden(melde = () => {}) {
  // Jeder Schritt meldet sich. So steht bei einem Fehler immer da, woran es lag.
  const schritt = async (text, f) => { melde(text); try { return await f(); } catch (e) { console.warn(text, e); throw Error(`${text}: ${e.message || 'Fehler ' + (e.name || 'unbekannt')}`); } };
  const zweig = await schritt('Schlüssel prüfen', () => Z.pruefeToken(sitz.token)), l = p => Z.lies(sitz.token, p, zweig);
  const codes = await schritt('Code-Liste öffnen', async () => Z.aufJson(Z.vonB64(sitz.a), await l('daten/codes.bin')));
  sitz.spiele = await schritt('Spiele öffnen', async () => Z.aufJson(Z.vonB64(sitz.a), await l('daten/schluessel.bin')));
  const oeff = await schritt('Texte laden', async () => JSON.parse(Z.text(await l('daten/oeffentlich.json'))));
  D = { codes, oeff };
}
async function speichern(text, arbeit, knopf) {
  if (knopf) knopf.disabled = true; toast('Wird gespeichert …');
  try { await Z.speichere(sitz.token, text, arbeit); await laden(); zeige(); toast('Gespeichert. In etwa einer Minute online.'); return true; }
  catch (e) { toast(e.message); if (knopf) knopf.disabled = false; return false; }
}

/* ---------- Anmelden ---------- */
function anmelden(f) {
  M.innerHTML = `<div class="schmal"><h1>Admin-Bereich</h1><p class="matt" style="margin:10px 0 28px">Hier verwaltest du deine Spiele und die Zugangscodes.</p>
    <form id="f"><label for="c">Admin-Code</label><input id="c" type="password" autocomplete="current-password" required><button class="gold">Anmelden</button>${f ? fehler(f) : ''}</form></div>`;
  $('f').onsubmit = async e => {
    e.preventDefault(); const b = e.target.querySelector('button'), code = $('c').value; b.disabled = true; b.textContent = 'Wird geprüft …';
    try {
      const z = await Z.zugang(), abl = await Z.ableiten(code, z), i = await Z.oeffnen(abl, z);
      if (!i.a) return anmelden('Das ist ein Zugangscode für Verlage, nicht der Admin-Code.');
      sitz = { a: i.a, spiele: {} };
      const v = P.lies(localStorage, 'hs-admin-token'); if (v) try { sitz.token = Z.text(await Z.auf(Z.vonB64(i.a), Z.vonB64(v))); } catch (x) {}
      weiter();
    } catch (x) { anmelden(x.message === 'unbekannt' ? 'Dieser Admin-Code passt nicht.' : 'Die Seite ist gerade nicht erreichbar.'); }
  };
}
async function weiter() {
  if (!sitz.token) return verbinden();
  M.innerHTML = '<h1>Verbindung wird geprüft</h1><p id="lauf" role="status" style="margin-top:14px"></p>';
  try {
    await laden(t => $('lauf').textContent = t + ' …');
    P.setz(sessionStorage, 'hs-admin', sitz); P.setz(localStorage, 'hs-admin-token', Z.zuB64(await Z.zu(Z.vonB64(sitz.a), Z.bytes(sitz.token))));
    zeige();
  } catch (e) { console.warn(e); delete sitz.token; verbinden(e.message || 'Unbekannter Fehler (' + e.name + ')'); }
}
function verbinden(f) {
  M.innerHTML = `<div style="max-width:720px"><h1>Mit GitHub verbinden</h1>${f ? `<div style="margin:16px 0">${fehler(f)}</div>` : ''}<p style="margin:10px 0 20px">Nur einmal pro Gerät nötig. Der Schlüssel darf ausschließlich in <b>${esc(Z.repo())}</b> schreiben und bleibt verschlüsselt in diesem Browser.</p>
    <ol><li><a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">Schlüssel bei GitHub anlegen</a>. Als Namen zum Beispiel „Hehlersache Admin“ eintragen.</li><li>Bei „Resource owner“ <b>${esc(Z.repo().split('/')[0])}</b> wählen, bei „Expiration“ die gewünschte Laufzeit.</li><li>Bei „Repository access“ auf „Only select repositories“ und <b>${esc(Z.repo().split('/')[1])}</b> wählen.</li><li>Bei „Permissions“ die Berechtigung „Contents“ auf „Read and write“ stellen.</li><li>„Generate token“ drücken, kopieren und hier einfügen.</li></ol>
    <form id="f" style="margin-top:24px"><label for="t">GitHub-Schlüssel</label><input id="t" type="password" autocomplete="off" required placeholder="github_pat_…"><div class="reihe"><button class="gold">Verbinden</button><button type="button" id="ab" class="leise">Abmelden</button></div></form></div>`;
  $('f').onsubmit = e => { e.preventDefault(); sitz.token = $('t').value.trim(); weiter(); }; $('ab').onclick = abmelden;
}
function abmelden() { P.setz(sessionStorage, 'hs-admin', null); sitz = null; anmelden(); }

/* ---------- Übersicht ---------- */
const titel = id => (D.oeff.spiele.find(s => s.id === id) || {}).titel || id;
const spielIds = () => D.oeff.spiele.map(s => s.id).filter(id => sitz.spiele[id]);
/* Päckchen für einen Code: nur die Schlüssel der freigegebenen Spiele */
const paeckchen = (ids, bis) => ({ spiele: Object.fromEntries(ids.map(id => [id, sitz.spiele[id]])), bis });
const wahl = (name, an) => `<div class="spielwahl">${spielIds().map(id => `<label class="an"><input type="checkbox" name="${name}" value="${esc(id)}" ${an.includes(id) ? 'checked' : ''}><b>${esc(titel(id))}</b></label>`).join('')}</div>`;
const gewaehlt = (f, name) => [...f.querySelectorAll(`[name="${name}"]:checked`)].map(x => x.value);

function zeige() {
  const { codes, oeff } = D, heute = new Date().toISOString().slice(0, 10), feld = (id, t, w, x = '') => `<div><label for="${id}">${t}</label><input id="${id}" value="${esc(w)}" ${x}></div>`;
  M.innerHTML = `<div class="kopf"><h1>Admin-Bereich</h1><div class="reihe"><a class="knopf" href="../">Startseite ansehen</a><button class="leise" id="ab">Abmelden</button></div></div>
  <nav class="sprung" aria-label="Bereiche"><a href="#s-codes">Zugangscodes</a><a href="#s-werk">Spielwerkstatt</a><a href="#s-texte">Startseite</a><a href="#s-imp">Impressum</a><a href="#s-code">Admin-Code</a></nav>
  ${oeff.anschrift && oeff.email ? '' : '<p class="meldung" style="margin-top:26px"><b>Noch offen:</b> Im Impressum fehlen Anschrift oder E-Mail-Adresse. Trag beides ein, bevor du Links verschickst.</p>'}
  <section id="s-codes"><h2>Zugangscodes</h2><p class="matt" style="margin-bottom:20px">Am besten bekommt jeder Verlag einen eigenen Code. So kannst du ihn einzeln wieder sperren.</p>
    <form id="neu" class="zwei"><div><label for="wer">Für wen?</label><input id="wer" required maxlength="40" placeholder="Name des Verlags"></div><div><label for="bis">Gültig bis (freiwillig)</label><input id="bis" type="date" min="${heute}"></div><div class="ganz"><b>Für welche Spiele?</b>${wahl('neu-spiel', spielIds().length === 1 ? spielIds() : [])}</div><div class="ganz reihe"><button class="gold">Code anlegen</button></div></form>
    <div style="margin-top:18px">${codes.map((c, i) => `<div class="code"><div><h3>${esc(c.name)}</h3><code>${esc(c.code)}</code><p class="matt">Angelegt am ${datum(c.seit)}${c.bis ? (c.bis < heute ? `, abgelaufen seit ${datum(c.bis)}` : `, gültig bis ${datum(c.bis)}`) : ', unbegrenzt gültig'}<br>Für: ${c.spiele.map(id => esc(titel(id))).join(', ') || 'kein Spiel'}</p></div><div class="reihe"><button data-kopie="link" data-i="${i}">Link kopieren</button><button data-kopie="text" data-i="${i}">Einladungstext kopieren</button>${spielIds().length > 1 ? `<button data-spiele="${i}">Spiele ändern</button>` : ''}<button class="gefahr" data-sperr="${i}">Sperren</button></div><form class="ganz" data-form="${i}" hidden>${wahl('c' + i, c.spiele)}<div><button>Freigabe speichern</button></div></form></div>`).join('') || '<p class="matt">Noch keine Codes angelegt.</p>'}</div></section>
  <section id="s-werk"><h2>Spielwerkstatt</h2><p class="matt" style="margin-bottom:20px">Wähle ein Spiel. Dort baust du Fassungen und schaltest sie unter „Freigabe“ für alle mit Code sichtbar. Die Werkstatt siehst nur du.</p>
    <div class="werke">${spielIds().map(id => { const s = oeff.spiele.find(x => x.id === id); return `<a class="werk" href="../${esc(id)}/#werkstatt" ${s.bild ? `style="background-image:linear-gradient(#0002,#000d),url(../${esc(s.bild)})"` : ''}><b>${esc(s.titel)}</b><span>Werkstatt öffnen</span></a>`; }).join('')}</div></section>
  <section id="s-texte"><h2>Startseite</h2><p class="matt" style="margin-bottom:16px">Diese Texte sind öffentlich zu sehen, auch ohne Code.</p>
    <form id="texte"><div class="ein"><label for="ueber">Über dich</label><textarea id="ueber" rows="4" maxlength="600">${esc(oeff.ueber)}</textarea></div>
    ${oeff.spiele.map((s, i) => `<fieldset class="zwei karte"><legend>${esc(s.titel)}</legend>${feld(`t${i}-titel`, 'Titel', s.titel, 'required maxlength="40"')}${feld(`t${i}-art`, 'Art', s.art, 'maxlength="60"')}${feld(`t${i}-personen`, 'Personen', s.personen, 'maxlength="30"')}${feld(`t${i}-dauer`, 'Dauer', s.dauer, 'maxlength="30"')}${feld(`t${i}-alter`, 'Alter', s.alter, 'maxlength="30"')}<div class="ganz"><label for="t${i}-kurz">Kurztext</label><textarea id="t${i}-kurz" rows="3" maxlength="500">${esc(s.kurz)}</textarea></div><label class="an ganz"><input type="checkbox" id="t${i}-sichtbar" ${s.sichtbar ? 'checked' : ''}><span><b>Auf der Startseite zeigen</b></span></label></fieldset>`).join('')}
    <div><button>Startseite speichern</button></div></form></section>
  <section id="s-imp"><h2>Impressum und Kontakt</h2><p class="matt" style="margin-bottom:16px">Gilt für alle Spiele und ist öffentlich zu sehen. Trag hier nie deine private Anschrift ein: GitHub merkt sich auch alte Fassungen.</p>
    <form id="imp" class="zwei"><div><label for="in">Name</label><input id="in" required value="${esc(oeff.name)}"></div><div><label for="ie">E-Mail-Adresse</label><input id="ie" type="email" required value="${esc(oeff.email)}"></div><div class="ganz"><label for="ia">Anschrift</label><textarea id="ia" rows="3" placeholder="c/o …&#10;Straße und Hausnummer&#10;PLZ Ort">${esc(oeff.anschrift)}</textarea></div><div class="ganz reihe"><button>Impressum speichern</button></div></form></section>
  <section id="s-code"><h2>Admin-Code</h2><p class="matt" style="margin-bottom:16px">Du bekommst einen neuen, sicheren Admin-Code. Der alte gilt danach nicht mehr.</p><button id="neuadmin">Neuen Admin-Code erzeugen</button><div id="acode"></div></section>`;
  $('ab').onclick = abmelden;
  // Öffentliche Texte ändern: immer auf dem neuesten Stand von GitHub aufsetzen
  const texte = (text, aendern, knopf) => speichern(text, async lies => { const o = JSON.parse(Z.text(await lies('daten/oeffentlich.json'))); aendern(o); return { 'daten/oeffentlich.json': Z.bytes(JSON.stringify(o, null, 1)) }; }, knopf);
  $('neu').onsubmit = async e => {
    e.preventDefault(); const name = $('wer').value.trim(), bis = $('bis').value, ids = gewaehlt(e.target, 'neu-spiel'), code = Z.neuerCode(name.split(/\s+/)[0]);
    if (!ids.length) return toast('Bitte wähle mindestens ein Spiel aus.');
    await speichern('Zugangscode angelegt', async lies => {
      const z = JSON.parse(Z.text(await lies('daten/zugang.json'))), l = await Z.aufJson(Z.vonB64(sitz.a), await lies('daten/codes.bin')), abl = await Z.ableiten(code, z);
      z.eintraege.push(await Z.eintrag(abl, paeckchen(ids, bis))); l.unshift({ name, code, bis, spiele: ids, id: abl.id, seit: heute });
      return { 'daten/zugang.json': Z.bytes(JSON.stringify(z, null, 1)), 'daten/codes.bin': await Z.zuJson(Z.vonB64(sitz.a), l) };
    }, e.submitter);
  };
  // Freigegebene Spiele eines vorhandenen Codes ändern: Päckchen neu verschließen, der Code bleibt gleich
  M.querySelectorAll('[data-form]').forEach(f => f.onsubmit = e => {
    e.preventDefault(); const c = D.codes[f.dataset.form], ids = gewaehlt(f, 'c' + f.dataset.form);
    speichern('Freigabe geändert', async lies => {
      const z = JSON.parse(Z.text(await lies('daten/zugang.json'))), l = await Z.aufJson(Z.vonB64(sitz.a), await lies('daten/codes.bin')), abl = await Z.ableiten(c.code, z), neu = await Z.eintrag(abl, paeckchen(ids, c.bis));
      z.eintraege = z.eintraege.map(x => x.id === c.id ? neu : x); l.find(x => x.id === c.id).spiele = ids;
      return { 'daten/zugang.json': Z.bytes(JSON.stringify(z, null, 1)), 'daten/codes.bin': await Z.zuJson(Z.vonB64(sitz.a), l) };
    }, e.submitter);
  });
  $('texte').onsubmit = e => { e.preventDefault(); const w = oeff.spiele.map((s, i) => [s.id, { ...Object.fromEntries(['titel', 'art', 'personen', 'dauer', 'alter', 'kurz'].map(k => [k, $(`t${i}-${k}`).value.trim()])), sichtbar: $(`t${i}-sichtbar`).checked }]), u = $('ueber').value.trim(); texte('Startseite geändert', o => { o.ueber = u; for (const [id, n] of w) Object.assign(o.spiele.find(s => s.id === id), n); }, e.submitter); };
  $('imp').onsubmit = e => { e.preventDefault(); const n = { name: $('in').value.trim(), anschrift: $('ia').value.trim(), email: $('ie').value.trim() }; texte('Impressum geändert', o => Object.assign(o, n), e.submitter); };
  $('neuadmin').onclick = async e => {
    if (!confirm('Neuen Admin-Code erzeugen? Der alte funktioniert dann nicht mehr.')) return; const code = Z.neuerCode('ADMIN', 4), alt = sitz.a;
    // Der neue Code wird erst angezeigt, wenn GitHub das Speichern bestätigt hat.
    const ok = await speichern('Admin-Code geändert', async lies => { const z = JSON.parse(Z.text(await lies('daten/zugang.json'))), abl = await Z.ableiten(code, z); z.eintraege = z.eintraege.filter(x => x.id !== z.admin); z.admin = abl.id; z.eintraege.push(await Z.eintrag(abl, { a: alt })); return { 'daten/zugang.json': Z.bytes(JSON.stringify(z, null, 1)) }; }, e.target);
    if (ok) { $('acode').innerHTML = `<p class="meldung" style="margin-top:16px">Dein neuer Admin-Code. Speichere ihn jetzt im Passwort-Manager, er wird nur einmal angezeigt:<br><b style="user-select:all;font-size:22px;color:var(--gold)">${code}</b></p>`; }
  };
}
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b || !D) return; const c = D.codes[b.dataset.i];
  if (b.dataset.kopie) {
    const links = c.spiele.map(id => [titel(id), `${adresse}${id}/#code=${c.code}`]), eins = links.length === 1;
    if (!links.length) return toast('Dieser Code ist für kein Spiel freigegeben.');
    const t = b.dataset.kopie === 'link' ? links.map(l => l[1]).join('\n') : `Hier finden Sie ${eins ? `mein Spiel „${links[0][0]}“` : 'meine Spiele'} zum Ausprobieren:\n${links.map(l => eins ? l[1] : `${l[0]}: ${l[1]}`).join('\n')}\n\n${eins ? 'Der Link öffnet das Spiel' : 'Die Links öffnen die Spiele'} direkt. Falls nach einem Code gefragt wird: ${c.code}${c.bis ? `\nDer Zugang ist bis zum ${datum(c.bis)} gültig.` : ''}\n\nSie können sofort im Browser spielen. Die Anleitung finden Sie auf derselben Seite.\n\n${D.oeff.name}`;
    try { await navigator.clipboard.writeText(t); toast('Kopiert.'); } catch (x) { prompt('Bitte kopieren:', t); }
  }
  if (b.dataset.spiele) { const f = M.querySelector(`[data-form="${b.dataset.spiele}"]`); f.hidden = !f.hidden; }
  if (b.dataset.sperr) {
    const x = D.codes[b.dataset.sperr]; if (!confirm(`Code für „${x.name}“ sperren?`)) return;
    speichern('Zugangscode gesperrt', async lies => { const z = JSON.parse(Z.text(await lies('daten/zugang.json'))), l = await Z.aufJson(Z.vonB64(sitz.a), await lies('daten/codes.bin')); z.eintraege = z.eintraege.filter(q => q.id !== x.id); return { 'daten/zugang.json': Z.bytes(JSON.stringify(z, null, 1)), 'daten/codes.bin': await Z.zuJson(Z.vonB64(sitz.a), l.filter(q => q.id !== x.id)) }; }, b);
  }
});
sitz ? weiter() : anmelden();
}
