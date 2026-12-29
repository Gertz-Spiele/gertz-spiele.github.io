/* =====================================================================
   ZUGANG: Codes prüfen, Inhalte entschlüsseln, Änderungen speichern
   So funktioniert der Schutz: Alle Spieldateien liegen nur verschlüsselt
   im Repository (AES-256). Der Schlüssel steckt in daten/zugang.json,
   einmal pro Zugangscode verpackt. Ohne gültigen Code ist er wertlos.
   ===================================================================== */
const Zugang = (() => {
  const S = crypto.subtle, enc = new TextEncoder(), dec = new TextDecoder();
  const zuB64 = b => { b = new Uint8Array(b); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
  const vonB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const zufall = n => crypto.getRandomValues(new Uint8Array(n));
  const aes = roh => S.importKey('raw', roh, 'AES-GCM', false, ['encrypt', 'decrypt']);
  async function zu(roh, daten) { const iv = zufall(12), c = await S.encrypt({ name: 'AES-GCM', iv }, await aes(roh), daten), o = new Uint8Array(12 + c.byteLength); o.set(iv); o.set(new Uint8Array(c), 12); return o; }
  async function auf(roh, b) { b = new Uint8Array(b); return new Uint8Array(await S.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, await aes(roh), b.subarray(12))); }
  const zuJson = (roh, o) => zu(roh, enc.encode(JSON.stringify(o))), aufJson = async (roh, b) => JSON.parse(dec.decode(await auf(roh, b)));

  /* Aus dem Code entstehen eine Kennung (zum Finden) und ein Schlüssel (zum Öffnen) */
  const sauber = c => c.toUpperCase().replace(/[^A-Z0-9]/g, '');
  async function ableiten(code, z) {
    const k = await S.importKey('raw', enc.encode(sauber(code)), 'PBKDF2', false, ['deriveBits']);
    const b = new Uint8Array(await S.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: vonB64(z.salz), iterations: z.runden }, k, 384));
    return { id: [...b.subarray(0, 16)].map(x => x.toString(16).padStart(2, '0')).join(''), k: zuB64(b.subarray(16)) };
  }
  const eintrag = async (abl, inhalt) => ({ id: abl.id, d: zuB64(await zuJson(vonB64(abl.k), inhalt)) });
  const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';        // ohne leicht verwechselbare Zeichen
  function neuerCode(vorn, bloecke = 3) {
    const z = []; while (z.length < bloecke * 4) for (const b of zufall(32)) if (b < 248 && z.length < bloecke * 4) z.push(ALPHABET[b % 31]);
    return [sauber(vorn.replace(/ä/gi, 'ae').replace(/ö/gi, 'oe').replace(/ü/gi, 'ue').replace(/ß/g, 'ss').normalize('NFD')).slice(0, 12), ...Array.from({ length: bloecke }, (_, i) => z.slice(i * 4, i * 4 + 4).join(''))].filter(Boolean).join('-');
  }

  let basis = new URL('.', document.currentScript.src).href;
  const lade = async (p, frisch) => { const r = await fetch(basis + p, frisch ? { cache: 'no-store' } : {}); if (!r.ok) throw Error('netz'); return r; };
  const zugang = async () => (await lade('daten/zugang.json', true)).json();
  /* Öffnet einen Eintrag. Fehler: 'unbekannt' oder 'abgelaufen' */
  async function oeffnen(abl, z) {
    const e = z.eintraege.find(x => x.id === abl.id); if (!e) throw Error('unbekannt');
    const i = await aufJson(vonB64(abl.k), vonB64(e.d));
    if (i.bis && new Date(i.bis + 'T23:59:59') < new Date()) throw Error('abgelaufen');
    return i;
  }

  /* ---------- GitHub: Dateien lesen und gemeinsam in einem Schritt speichern ---------- */
  function repo() {
    if (window.REPO) return window.REPO;                        // eigene Domain: siehe einstellung.js
    const u = new URL(basis), n = u.hostname.replace('.github.io', ''), p = u.pathname.split('/').filter(Boolean)[0];
    return `${n}/${p || u.hostname}`;
  }
  async function gh(token, pfad, opt = {}) {
    const { roh, ...o } = opt; let r;                           // roh: Datei unverändert statt als JSON holen
    try { r = await fetch(`https://api.github.com/repos/${repo()}${pfad}`, { ...o, cache: 'no-store', headers: { Authorization: 'Bearer ' + token, Accept: roh ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' }, body: o.body && JSON.stringify(o.body) }); }
    catch (e) { throw Error(`Keine Verbindung zu api.github.com. Blockiert vielleicht ein Werbeblocker oder Virenschutz die Seite? (${e.message || e.name})`); }
    if (r.status === 401) throw Error('GitHub nimmt den Schlüssel nicht an. Vielleicht ist er abgelaufen.');
    if (r.status === 404 && !pfad) throw Error(`GitHub findet ${repo()} mit diesem Schlüssel nicht. Stimmen „Resource owner“ und das ausgewählte Repository?`);
    if (r.status === 403 || r.status === 404) throw Error('Der GitHub-Schlüssel hat kein Schreibrecht für dieses Repository.');
    if (r.status === 409 || r.status === 422) throw Error('Gleichzeitig wurde etwas anderes gespeichert. Bitte noch einmal versuchen.');
    if (!r.ok) throw Error('GitHub antwortet gerade nicht. Bitte später noch einmal versuchen. (Fehler ' + r.status + ')');
    return roh ? new Uint8Array(await r.arrayBuffer()) : r.json();
  }
  const pruefeToken = async t => { const r = await gh(t, ''); if (!r.permissions?.push) throw Error('Der GitHub-Schlüssel hat kein Schreibrecht für dieses Repository.'); return r.default_branch; };
  /* Datei lesen: normaler Weg als JSON, sonst unverändert als Rohdatei */
  async function lies(t, p, ref) {
    try { const b = vonB64((await gh(t, `/contents/${p}?ref=${ref}`)).content.replace(/\s/g, '')); if (b.length) return b; } catch (e) { console.warn('Zweiter Weg für', p, e); }
    return gh(t, `/contents/${p}?ref=${ref}`, { roh: true });
  }
  /* arbeit(lies) liefert { pfad: Bytes }. Alles landet in einem einzigen Commit. */
  async function speichere(t, text, arbeit) {
    const zweig = (await gh(t, '')).default_branch, kopf = (await gh(t, `/git/ref/heads/${zweig}`)).object.sha, c = await gh(t, `/git/commits/${kopf}`);
    const dateien = await arbeit(p => lies(t, p, kopf)), tree = [];
    for (const p in dateien) tree.push({ path: p, mode: '100644', type: 'blob', sha: (await gh(t, '/git/blobs', { method: 'POST', body: { content: zuB64(dateien[p]), encoding: 'base64' } })).sha });
    const baum = await gh(t, '/git/trees', { method: 'POST', body: { base_tree: c.tree.sha, tree } }), neu = await gh(t, '/git/commits', { method: 'POST', body: { message: text, tree: baum.sha, parents: [kopf] } });
    await gh(t, `/git/refs/heads/${zweig}`, { method: 'PATCH', body: { sha: neu.sha } });
  }
  const standSpeichern = (sitz, aendern) => { let st; return speichere(sitz.token, 'Spiel-Einstellungen geändert', async lies => { st = await aufJson(vonB64(sitz.k), await lies('daten/stand.bin')); aendern(st); return { 'daten/stand.bin': await zuJson(vonB64(sitz.k), st) }; }).then(() => st); };

  /* Paket: 4 Byte Länge, Verzeichnis als JSON, danach alle Dateien hintereinander */
  function auspacken(b) { const n = new DataView(b.buffer, b.byteOffset).getUint32(0), v = JSON.parse(dec.decode(b.subarray(4, 4 + n))), o = {}; let p = 4 + n; for (const d of v) { o[d.n] = { typ: d.typ, b: b.subarray(p, p + d.l) }; p += d.l; } return o; }
  const speicher = { lies: (s, k) => { try { return JSON.parse(s.getItem(k)); } catch (e) { return null; } }, setz: (s, k, v) => { try { v == null ? s.removeItem(k) : s.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  return { zuB64, vonB64, zufall, zu, auf, zuJson, aufJson, ableiten, eintrag, neuerCode, sauber, lade, zugang, oeffnen, repo, pruefeToken, lies, speichere, standSpeichern, auspacken, speicher, text: b => dec.decode(b), bytes: s => enc.encode(s) };
})();
