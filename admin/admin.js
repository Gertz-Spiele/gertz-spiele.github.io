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
let sitz = P.lies(sessionStorage, 'hs-admin'), D = null, zeit = 0;           // sitz = { k: Inhaltsschlüssel, a: Admin-Schlüssel, token }
const toast = t => { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(zeit); zeit = setTimeout(() => $('toast').hidden = true, 5000); };
const fehler = t => `<p class="meldung fehler" role="alert">${esc(t)}</p>`;
const adresse = new URL('..', location.href).href.split('#')[0];

/* Lädt den neuesten Stand direkt von GitHub (nicht erst nach dem Veröffentlichen) */
async function laden(melde = () => {}) {
  // Jeder Schritt meldet sich. So steht bei einem Fehler immer da, woran es lag.
  const schritt = async (text, f) => { melde(text); try { return await f(); } catch (e) { console.warn(text, e); throw Error(`${text}: ${e.message || 'Fehler ' + (e.name || 'unbekannt')}`); } };
  const zweig = await schritt('Schlüssel prüfen', () => Z.pruefeToken(sitz.token)), l = p => Z.lies(sitz.token, p, zweig);
  const codes = await schritt('Code-Liste öffnen', async () => Z.aufJson(Z.vonB64(sitz.a), await l('daten/codes.bin')));
  const stand = await schritt('Spiel-Einstellungen öffnen', async () => Z.aufJson(Z.vonB64(sitz.k), await l('daten/stand.bin')));
  const oeff = await schritt('Impressum laden', async () => JSON.parse(Z.text(await l('daten/oeffentlich.json'))));
  D = { codes, stand, oeff };
}
async function speichern(text, arbeit, knopf) {
  if (knopf) knopf.disabled = true; toast('Wird gespeichert …');
  try { await Z.speichere(sitz.token, text, arbeit); await laden(); zeige(); toast('Gespeichert. In etwa einer Minute online.'); return true; }
  catch (e) { toast(e.message); if (knopf) knopf.disabled = false; return false; }
}

/* ---------- Anmelden ---------- */
function anmelden(f) {
  M.innerHTML = `<div class="schmal"><h1>Admin-Bereich</h1><p class="matt" style="margin:10px 0 28px">Hier verwaltest du die Zugangscodes für Verlage.</p>
    <form id="f"><label for="c">Admin-Code</label><input id="c" type="password" autocomplete="current-password" required><button class="gold">Anmelden</button>${f ? fehler(f) : ''}</form></div>`;
  $('f').onsubmit = async e => {
    e.preventDefault(); const b = e.target.querySelector('button'), code = $('c').value; b.disabled = true; b.textContent = 'Wird geprüft …';
    try {
      const z = await Z.zugang(), abl = await Z.ableiten(code, z), i = await Z.oeffnen(abl, z);
      if (!i.a) return anmelden('Das ist ein Zugangscode für Verlage, nicht der Admin-Code.');
      sitz = { k: i.k, a: i.a };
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
function zeige() {
  const { codes, stand, oeff } = D, m = stand.module || {}, heute = new Date().toISOString().slice(0, 10);
  const haken = (k, t, s) => `<label class="an"><input type="checkbox" name="${k}" ${m[k] ? 'checked' : ''}><span><b>${t}</b><span class="matt">${s}</span></span></label>`;
  M.innerHTML = `<div class="kopf"><h1>Admin-Bereich</h1><div class="reihe"><a class="knopf" href="../">Vorschau ansehen</a><button class="leise" id="ab">Abmelden</button></div></div>
  ${oeff.anschrift && oeff.email ? '' : '<p class="meldung" style="margin-top:22px"><b>Vor dem Verschicken:</b> Trage unten bei „Impressum und Kontakt“ deine Anschrift und E-Mail-Adresse ein.</p>'}
  <section><h2>Zugangscodes</h2><p class="matt" style="margin-bottom:20px">Am besten bekommt jeder Verlag einen eigenen Code. So kannst du ihn einzeln wieder sperren.</p>
    <form id="neu" class="zwei"><div><label for="wer">Für wen?</label><input id="wer" required maxlength="40" placeholder="Name des Verlags"></div><div><label for="bis">Gültig bis (freiwillig)</label><input id="bis" type="date" min="${heute}"></div><div class="ganz reihe"><button class="gold">Code anlegen</button></div></form>
    <div style="margin-top:18px">${codes.map((c, i) => `<div class="code"><div><h3>${esc(c.name)}</h3><code>${esc(c.code)}</code><p class="matt">Angelegt am ${datum(c.seit)}${c.bis ? (c.bis < heute ? `, abgelaufen seit ${datum(c.bis)}` : `, gültig bis ${datum(c.bis)}`) : ', unbegrenzt gültig'}</p></div><div class="reihe"><button data-kopie="link" data-i="${i}">Link kopieren</button><button data-kopie="text" data-i="${i}">Einladungstext kopieren</button><button class="gefahr" data-sperr="${i}">Sperren</button></div></div>`).join('') || '<p class="matt">Noch keine Codes angelegt.</p>'}</div></section>
  <section><h2>Das Spiel verändern</h2><p class="matt" style="margin-bottom:16px">In der Werkstatt änderst du Verteilung, Waren, Steinchen und Regeln und speicherst die Fassung für alle.</p><a class="knopf gold" href="../#werkstatt">Spielwerkstatt öffnen</a>
    <form id="spiel" style="margin-top:28px"><div style="display:grid;gap:6px;max-width:460px"><label for="std">Welche Fassung ist vorausgewählt?</label><select id="std"><option value="original">Original</option>${(stand.varianten || []).map(v => `<option value="${v.id}" ${stand.standard === v.id ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select></div>
    <div><b>Zusatzmodule, die Verlage sehen</b>${haken('reihen5', '5 statt 6 Reihen', 'Weniger Platz im Beute-Lager')}${haken('ereignisse', 'Ereigniskarten', 'Jede Runde eine Karte, die Hälfte ist leer')}${haken('quests', 'Hehler-Quests', '3 offene Ziele pro Partie')}</div><div><button>Spiel-Einstellungen speichern</button></div></form></section>
  <section><h2>Impressum und Kontakt</h2><p class="matt" style="margin-bottom:16px">Diese Angaben sind öffentlich zu sehen, auch ohne Code.</p>
    <form id="imp" class="zwei"><div><label for="in">Name</label><input id="in" required value="${esc(oeff.name)}"></div><div><label for="ie">E-Mail-Adresse</label><input id="ie" type="email" required value="${esc(oeff.email)}"></div><div class="ganz"><label for="ia">Anschrift</label><textarea id="ia" rows="3" required placeholder="Straße und Hausnummer&#10;PLZ Ort">${esc(oeff.anschrift)}</textarea></div><div class="ganz reihe"><button>Impressum speichern</button></div></form></section>
  <section><h2>Admin-Code</h2><p class="matt" style="margin-bottom:16px">Du bekommst einen neuen, sicheren Admin-Code. Der alte gilt danach nicht mehr.</p><button id="neuadmin">Neuen Admin-Code erzeugen</button><div id="acode"></div></section>`;
  $('ab').onclick = abmelden;
  $('neu').onsubmit = async e => {
    e.preventDefault(); const name = $('wer').value.trim(), bis = $('bis').value, code = Z.neuerCode(name.split(/\s+/)[0]);
    await speichern('Zugangscode angelegt', async lies => {
      const z = JSON.parse(Z.text(await lies('daten/zugang.json'))), l = await Z.aufJson(Z.vonB64(sitz.a), await lies('daten/codes.bin')), abl = await Z.ableiten(code, z);
      z.eintraege.push(await Z.eintrag(abl, { k: sitz.k, bis })); l.unshift({ name, code, bis, id: abl.id, seit: heute });
      return { 'daten/zugang.json': Z.bytes(JSON.stringify(z, null, 1)), 'daten/codes.bin': await Z.zuJson(Z.vonB64(sitz.a), l) };
    }, e.submitter);
  };
  $('spiel').onsubmit = e => { e.preventDefault(); const f = e.target; speichern('Spiel-Einstellungen geändert', async lies => { const s = await Z.aufJson(Z.vonB64(sitz.k), await lies('daten/stand.bin')); s.standard = $('std').value; s.module = Object.fromEntries(['reihen5', 'ereignisse', 'quests'].map(k => [k, f[k].checked])); return { 'daten/stand.bin': await Z.zuJson(Z.vonB64(sitz.k), s) }; }, e.submitter); };
  $('imp').onsubmit = e => { e.preventDefault(); const o = { name: $('in').value.trim(), anschrift: $('ia').value.trim(), email: $('ie').value.trim() }; speichern('Impressum geändert', async () => ({ 'daten/oeffentlich.json': Z.bytes(JSON.stringify(o, null, 1)) }), e.submitter); };
  $('neuadmin').onclick = async e => {
    if (!confirm('Neuen Admin-Code erzeugen? Der alte funktioniert dann nicht mehr.')) return; const code = Z.neuerCode('ADMIN', 4), alt = sitz.a;
    // Der neue Code wird erst angezeigt, wenn GitHub das Speichern bestätigt hat.
    const ok = await speichern('Admin-Code geändert', async lies => { const z = JSON.parse(Z.text(await lies('daten/zugang.json'))), abl = await Z.ableiten(code, z); z.eintraege = z.eintraege.filter(x => x.id !== z.admin); z.admin = abl.id; z.eintraege.push(await Z.eintrag(abl, { k: sitz.k, a: alt })); return { 'daten/zugang.json': Z.bytes(JSON.stringify(z, null, 1)) }; }, e.target);
    if (ok) { $('acode').innerHTML = `<p class="meldung" style="margin-top:16px">Dein neuer Admin-Code. Speichere ihn jetzt im Passwort-Manager, er wird nur einmal angezeigt:<br><b style="user-select:all;font-size:22px;color:var(--gold)">${code}</b></p>`; }
  };
}
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b || !D) return; const c = D.codes[b.dataset.i];
  if (b.dataset.kopie) {
    const link = `${adresse}#code=${c.code}`, t = b.dataset.kopie === 'link' ? link : `Hier finden Sie die spielbare Vorschau von „Hehlersache“, einem Duellspiel für 2 Personen:\n${link}\n\nDer Link öffnet die Vorschau direkt. Falls nach einem Code gefragt wird: ${c.code}${c.bis ? `\nDer Zugang ist bis zum ${datum(c.bis)} gültig.` : ''}\n\nSie können gegen den Computer oder zu zweit an einem Gerät spielen. Spielregel und Sellsheet liegen unter „Material“.\n\n${D.oeff.name}`;
    try { await navigator.clipboard.writeText(t); toast('Kopiert.'); } catch (x) { prompt('Bitte kopieren:', t); }
  }
  if (b.dataset.sperr) {
    const x = D.codes[b.dataset.sperr]; if (!confirm(`Code für „${x.name}“ sperren?`)) return;
    speichern('Zugangscode gesperrt', async lies => { const z = JSON.parse(Z.text(await lies('daten/zugang.json'))), l = await Z.aufJson(Z.vonB64(sitz.a), await lies('daten/codes.bin')); z.eintraege = z.eintraege.filter(q => q.id !== x.id); return { 'daten/zugang.json': Z.bytes(JSON.stringify(z, null, 1)), 'daten/codes.bin': await Z.zuJson(Z.vonB64(sitz.a), l.filter(q => q.id !== x.id)) }; }, b);
  }
});
sitz ? weiter() : anmelden();
}
