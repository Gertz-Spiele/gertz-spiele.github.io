/* =====================================================================
   TOR: gemeinsamer Code-Eingang aller Spiele
   Jede Spielseite ruft auf: Tor({ spiel, version, eigenesDesign })
   Nach richtigem Code wird das Paket entschlüsselt und gestartet. Alle .css
   und .js laufen in der Reihenfolge, in der sie im Paket stehen.
   eigenesDesign: Das Spiel bringt sein komplettes Aussehen selbst mit,
   das Aussehen der Code-Seite wird vorher entfernt.
   ===================================================================== */
function Tor({ spiel, version, eigenesDesign }) {
  const $ = i => document.getElementById(i), P = Zugang.speicher;
  const TEXT = { andere: 'Dieser Code gilt für ein anderes Spiel.', adminneu: 'Dieses Spiel ist neu. Öffne einmal den Admin-Bereich und komm dann hierher zurück.', unbekannt: 'Dieser Code passt nicht. Bitte prüfe die Schreibweise.', abgelaufen: 'Dieser Zugangscode ist abgelaufen. Ein neuer kommt auf Anfrage.', netz: 'Die Seite ist gerade nicht erreichbar. Bitte versuche es noch einmal.' };
  const sag = (t, f) => { $('hinweis').hidden = !t; $('hinweis').textContent = t || ''; $('hinweis').className = 'meldung' + (f ? ' fehler' : ''); };
  async function starte(k, sitz) {
    if (!k) throw Error(sitz ? 'adminneu' : 'andere');
    const roh = Zugang.vonB64(k), hol = async (p, frisch) => new Uint8Array(await (await Zugang.lade(spiel + '/' + p, frisch)).arrayBuffer());
    const [paket, stand, oeffentlich, entwuerfe] = await Promise.all([hol('inhalt/spiel.bin?v=' + version).then(b => Zugang.auf(roh, b)).then(Zugang.auspacken), hol('daten/stand.bin', true).then(b => Zugang.aufJson(roh, b)), Zugang.lade('daten/oeffentlich.json', true).then(r => r.json()),
      sitz ? hol('daten/entwuerfe.bin', true).then(b => Zugang.aufJson(Zugang.vonB64(sitz.a), b)) : []]);
    const adressen = {}, adr = (n, d) => adressen[n] ||= URL.createObjectURL(new Blob([d.b], { type: d.typ }));
    window.HS = {
      stand, entwuerfe, oeffentlich, bild: n => paket[n] ? adr(n, paket[n]) : '',
      material: async n => adressen[n] || adr(n, { b: await Zugang.auf(roh, await hol(`inhalt/${n}.bin?v=${version}`)), typ: 'application/pdf' }),
      abmelden() { P.setz(localStorage, 'hs-zugang', null); P.setz(sessionStorage, 'hs-zugang', null); location.replace(location.pathname); },
      admin: sitz?.token ? { speichern: aendern => Zugang.spielSpeichern(sitz, spiel, aendern) } : null
    };
    if (eigenesDesign) document.querySelectorAll('head style, head link[rel=stylesheet]').forEach(e => e.remove());
    for (const n in paket) if (n.endsWith('.css')) { const e = document.createElement('style'); e.textContent = Zugang.text(paket[n].b); document.head.append(e); }
    for (const n in paket) if (n.endsWith('.js')) { const e = document.createElement('script'); e.textContent = Zugang.text(paket[n].b); document.body.append(e); }
  }
  async function oeffne(abl, code) {
    const z = await Zugang.zugang(), a = abl || await Zugang.ableiten(code, z), i = await Zugang.oeffnen(a, z), k = i.spiele?.[spiel];
    if (!k) throw Error('andere');
    if (code) P.setz($('merken').checked ? localStorage : sessionStorage, 'hs-zugang', a);
    await starte(k);
  }
  $('f').onsubmit = async e => {
    e.preventDefault(); $('los').disabled = true; sag('Einen Moment, das Spiel wird geöffnet …');
    try { await oeffne(null, $('code').value); } catch (x) { console.warn(x); sag(TEXT[x.message] || TEXT.netz, true); $('los').disabled = false; }
  };
  (async () => {
    if (!crypto?.subtle) return sag('Dieser Browser ist zu alt für die Vorschau. Bitte einen aktuellen Browser verwenden.', true);
    const h = new URLSearchParams(location.hash.slice(1)).get('code');
    if (h) { history.replaceState(null, '', location.pathname); $('code').value = h; return $('f').requestSubmit(); }        // Einladungslink
    const s0 = P.lies(sessionStorage, 'hs-admin'), sitz = s0?.spiele ? s0 : null, a = P.lies(localStorage, 'hs-zugang') || P.lies(sessionStorage, 'hs-zugang');
    if (!sitz && !a) return;
    sag('Spiel wird geöffnet …');
    try { sitz ? await starte(sitz.spiele[spiel], sitz) : await oeffne(a); } catch (x) { console.warn(x); sag(TEXT[x.message] || TEXT.netz, true); if (['unbekannt', 'abgelaufen'].includes(x.message)) P.setz(localStorage, 'hs-zugang', null); }
  })();
}
