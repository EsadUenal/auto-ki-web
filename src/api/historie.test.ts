// HIST-1 — ehrliche Lade- und Speicherzustände.
//
//     npm run test:historie
//
// Gemockter Fetch, keine Provider, keine Produktionskonten, kein Netzwerk.
// Die Oberfläche selbst hat im Repo keine DOM-Testumgebung; Aussagen darüber
// werden deshalb strukturell am Quelltext OHNE Kommentare geprüft.

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

import {
  SpeicherFehler,
  eintragEntfernen,
  ladeEinzel,
  ladeFehlerText,
  ladeListe,
  ladenBeginnt,
  ladenErgebnis,
  leereListe,
  speichere,
  speicherHinweis,
  type ListenErgebnis,
} from './historie.ts'

const antwort = (status: number, body: unknown = null, rohText?: string): Response =>
  new Response(rohText ?? (body === null ? null : JSON.stringify(body)), { status })

const eintrag = (id: number) => ({ id, typ: 'kauf' as const, titel: `Check ${id}`, created_at: '2026-11-01 10:00:00' })
type Eintrag = ReturnType<typeof eintrag>

// ── Listen laden ─────────────────────────────────────────────────────────────

test('leere Liste ist "ok" und NICHT "Fehler"', async () => {
  const e = await ladeListe(async () => antwort(200, []))
  assert.deepEqual(e, { ok: true, items: [] })
})

test('gefüllte Liste wird unverändert übernommen', async () => {
  const e = await ladeListe(async () => antwort(200, [eintrag(1), eintrag(2)]))
  assert.equal(e.ok, true)
  assert.equal(e.ok && e.items.length, 2)
})

test('401 und 403 sind "anmeldung", nicht "leer"', async () => {
  for (const s of [401, 403]) {
    const e = await ladeListe(async () => antwort(s, { fehler: 'x' }))
    assert.deepEqual(e, { ok: false, fehler: 'anmeldung' })
  }
})

test('5xx und andere Fehlerstatus sind "server", nicht "leer"', async () => {
  for (const s of [500, 502, 503, 404]) {
    const e = await ladeListe(async () => antwort(s))
    assert.deepEqual(e, { ok: false, fehler: 'server' })
  }
})

test('Netzfehler ist "netz", nicht "leer"', async () => {
  const e = await ladeListe(async () => { throw new TypeError('Failed to fetch') })
  assert.deepEqual(e, { ok: false, fehler: 'netz' })
})

test('200 mit unlesbarem oder falschem Inhalt ist "server", nicht "leer"', async () => {
  assert.deepEqual(await ladeListe(async () => antwort(200, null, '<html>')), { ok: false, fehler: 'server' })
  assert.deepEqual(await ladeListe(async () => antwort(200, { a: 1 })), { ok: false, fehler: 'server' })
})

test('Einzelobjekt (Nachrichten einer Unterhaltung): Fehler ist nicht "keine Nachrichten"', async () => {
  assert.equal((await ladeEinzel(async () => antwort(200, { id: 1, messages: [] }))).ok, true)
  assert.deepEqual(await ladeEinzel(async () => antwort(401)), { ok: false, fehler: 'anmeldung' })
  assert.deepEqual(await ladeEinzel(async () => antwort(500)), { ok: false, fehler: 'server' })
  assert.deepEqual(await ladeEinzel(async () => { throw new Error('x') }), { ok: false, fehler: 'netz' })
})

test('Fehlertexte sagen, dass Einträge nicht gelöscht sind, und nennen keinen Verlust', () => {
  for (const art of ['anmeldung', 'netz', 'server'] as const) {
    const text = ladeFehlerText(art, 'Die Check-Historie konnte')
    assert.match(text, /nicht gelöscht/)
    assert.doesNotMatch(text, /verloren/i)
  }
})

// ── Zustand: Erhalt, Retry, Konto- und Anfragebindung ────────────────────────

test('fehlgeschlagene Aktualisierung erhält vorhandene Einträge desselben Kontos', () => {
  let z = leereListe<Eintrag>(7)
  z = ladenBeginnt(z, 7)
  z = ladenErgebnis(z, 7, z.anfrage, { ok: true, items: [eintrag(1), eintrag(2)] })
  assert.equal(z.phase, 'ok')
  z = ladenBeginnt(z, 7)
  assert.equal(z.phase, 'laedt')
  assert.equal(z.items.length, 2, 'während des Ladens bleiben Einträge sichtbar')
  z = ladenErgebnis(z, 7, z.anfrage, { ok: false, fehler: 'server' })
  assert.equal(z.phase, 'fehler')
  assert.equal(z.fehler, 'server')
  assert.equal(z.items.length, 2, 'Einträge bleiben nach Fehler erhalten')
})

test('erfolgreicher Lade-Retry löscht den Fehler und übernimmt die Liste', () => {
  let z = ladenBeginnt(leereListe<Eintrag>(7), 7)
  z = ladenErgebnis(z, 7, z.anfrage, { ok: false, fehler: 'netz' })
  assert.equal(z.phase, 'fehler')
  assert.equal(z.items.length, 0)
  z = ladenBeginnt(z, 7)
  z = ladenErgebnis(z, 7, z.anfrage, { ok: true, items: [eintrag(3)] })
  assert.equal(z.phase, 'ok')
  assert.equal(z.fehler, null)
  assert.deepEqual(z.items.map((i) => i.id), [3])
})

test('Kontowechsel verwirft Einträge des anderen Kontos', () => {
  let z = ladenBeginnt(leereListe<Eintrag>(1), 1)
  z = ladenErgebnis(z, 1, z.anfrage, { ok: true, items: [eintrag(10)] })
  z = ladenBeginnt(z, 2)
  assert.equal(z.items.length, 0)
  assert.equal(z.konto, 2)
})

test('späte Antwort eines anderen Kontos oder Logouts ändert nichts', () => {
  let z = ladenBeginnt(leereListe<Eintrag>(1), 1)
  const alteAnfrage = z.anfrage
  // Logout: der Zustand wird auf "niemand angemeldet" zurückgesetzt.
  z = leereListe<Eintrag>(null)
  const nachLogout = ladenErgebnis(z, 1, alteAnfrage, { ok: true, items: [eintrag(99)] })
  assert.equal(nachLogout, z, 'Konto 1 darf den abgemeldeten Zustand nicht füllen')
  // Anderes Konto meldet sich an; die späte Antwort von Konto 1 kommt danach.
  const z2 = ladenBeginnt(z, 2)
  const spaet = ladenErgebnis(z2, 1, alteAnfrage, { ok: true, items: [eintrag(98)] })
  assert.equal(spaet, z2)
  assert.equal(z2.items.length, 0)
})

test('späte Antwort einer älteren Anfrage überschreibt die neuere nicht', () => {
  let z = ladenBeginnt(leereListe<Eintrag>(5), 5)
  const erste = z.anfrage
  z = ladenBeginnt(z, 5)
  const zweite = z.anfrage
  z = ladenErgebnis(z, 5, zweite, { ok: true, items: [eintrag(2)] })
  const ergebnisErste: ListenErgebnis<Eintrag> = { ok: false, fehler: 'netz' }
  const nachSpaeter = ladenErgebnis(z, 5, erste, ergebnisErste)
  assert.equal(nachSpaeter, z)
  assert.equal(nachSpaeter.phase, 'ok')
})

test('Eintrag lokal entfernen ändert weder Phase noch Konto', () => {
  let z = ladenBeginnt(leereListe<Eintrag>(5), 5)
  z = ladenErgebnis(z, 5, z.anfrage, { ok: true, items: [eintrag(1), eintrag(2)] })
  const n = eintragEntfernen(z, 1)
  assert.deepEqual(n.items.map((i) => i.id), [2])
  assert.equal(n.phase, 'ok')
  assert.equal(n.konto, 5)
})

// ── Speichern ────────────────────────────────────────────────────────────────

test('normale Speicherung liefert das gespeicherte Objekt, genau ein Request', async () => {
  let aufrufe = 0
  const r = await speichere<{ id: number }>(async () => { aufrufe += 1; return antwort(201, { id: 42 }) })
  assert.deepEqual(r, { id: 42 })
  assert.equal(aufrufe, 1)
})

test('Speicherfehler werden klassifiziert und es gibt keinen automatischen Retry', async () => {
  const faelle: Array<[() => Promise<Response>, string]> = [
    [async () => antwort(401), 'anmeldung'],
    [async () => antwort(403), 'anmeldung'],
    [async () => antwort(413), 'abgelehnt'],
    [async () => antwort(422), 'abgelehnt'],
    [async () => antwort(500), 'server'],
    [async () => antwort(503), 'server'],
    [async () => { throw new TypeError('Failed to fetch') }, 'netz'],
    [async () => antwort(201, null, 'kein json'), 'server'],
  ]
  for (const [anfrage, art] of faelle) {
    let aufrufe = 0
    await assert.rejects(
      speichere(async () => { aufrufe += 1; return anfrage() }),
      (e: unknown) => e instanceof SpeicherFehler && e.art === art,
      `Art ${art}`,
    )
    assert.equal(aufrufe, 1, `kein zweiter Versuch bei ${art}`)
  }
})

test('Speicherhinweise: Ergebnis bleibt sichtbar, kein Verlust, keine Erstattungszusage', () => {
  for (const art of ['anmeldung', 'abgelehnt', 'netz', 'server'] as const) {
    for (const objekt of ['check', 'nachricht', 'rueckfrage'] as const) {
      const text = speicherHinweis(art, objekt)
      assert.match(text, /sichtbar/, `${art}/${objekt}`)
      assert.doesNotMatch(text, /verloren|gelöscht|Kontingent|Guthaben|erstattet|zurückgebucht/i)
    }
  }
  assert.match(speicherHinweis('anmeldung', 'check'), /nicht erneut ausgeführt/)
})

test('bei unklarem Ausgang (Netz/Server) wird KEIN Speicher-Retry angeboten', () => {
  for (const art of ['netz', 'server'] as const) {
    const text = speicherHinweis(art, 'check')
    assert.match(text, /bieten wir nicht an/)
    assert.match(text, /doppelten Einträge/)
  }
})

// ── Quelltext (ohne Kommentare) ──────────────────────────────────────────────

const HIER = dirname(fileURLToPath(import.meta.url))
const roh = (p: string) => readFileSync(join(HIER, p), 'utf8')
function nurCode(text: string): string {
  return text
    .replace(/\r?\n/g, '\n')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .split('\n')
    .map((z) => z.replace(/(^|[^:])\/\/.*$/, '$1'))
    .join('\n')
}
const CLIENT = nurCode(roh('client.ts'))
const APP = nurCode(roh('../App.tsx'))
const KAUF = nurCode(roh('../components/KaufCheckView.tsx'))
const VERKAUF = nurCode(roh('../components/VerkaufsCheckView.tsx'))
const FRAGE = nurCode(roh('../components/AnalyseFrageChat.tsx'))
const SIDEBAR = nurCode(roh('../components/Sidebar.tsx'))

test('client: Listen und Unterhaltung liefern bei Fehler nicht mehr []', () => {
  assert.doesNotMatch(CLIENT, /apiListChecks|apiListConversations|apiGetConversation\b/)
  assert.match(CLIENT, /apiLadeChecks[\s\S]{0,160}ladeListe/)
  assert.match(CLIENT, /apiLadeKonversationen[\s\S]{0,160}ladeListe/)
  assert.match(CLIENT, /apiLadeKonversation\([\s\S]{0,200}ladeEinzel/)
})

test('client: Speichern läuft über speichere() statt res.ok mit allgemeinem Error', () => {
  assert.match(CLIENT, /apiSaveCheck[\s\S]{0,1200}speichere<ApiCheckDetail>/)
  assert.match(CLIENT, /apiAddMessage[\s\S]{0,500}speichere<ApiMessage>/)
  assert.match(CLIENT, /apiCreateConversation[\s\S]{0,300}speichere<ApiConversation>/)
  assert.match(CLIENT, /apiSaveCheckFrage[\s\S]{0,400}speichere<unknown>/)
})

test('KaufCheck/VerkaufsCheck: Speicherfehler wird gemeldet, kein stilles catch, kein neuer Lauf', () => {
  for (const q of [KAUF, VERKAUF]) {
    assert.doesNotMatch(q, /\.catch\(\(\) => \{\}\)/)
    assert.match(q, /setSpeicherFehler\(e instanceof SpeicherFehler/)
    assert.match(q, /HistorieHinweis/)
    assert.match(q, /speicherLaufRef\.current !== meinLauf/, 'späte Antwort eines älteren Laufs wird ignoriert')
    // Der Speicherpfad startet keine Analyse: runKaufCheck/runVerkaufsCheck kommen je genau einmal vor.
    assert.equal((q.match(/\brun(Kauf|Verkaufs)Check\(/g) ?? []).length, 1)
  }
})

test('App: Chat-Speichern ohne stilles catch, Fehler pro Unterhaltung, Antwort erst nach bestätigter Frage', () => {
  assert.doesNotMatch(APP, /apiAddMessage\([^)]*\)\.catch\(\(\) => \{\}\)/)
  assert.match(APP, /setSpeicherFehlerChat/)
  assert.match(APP, /await apiAddMessage\(backendId, 'user', userText\)\s*\n\s*await apiAddMessage\(backendId, 'assistant', assistantText\)/)
})

test('App: Listen werden konto- und anfragegebunden geladen, Nachrichten pro lokaler ID', () => {
  assert.match(APP, /ladenErgebnis\(checksRef\.current, konto, nr, erg\)/)
  assert.match(APP, /kontoRef\.current !== konto/)
  assert.match(APP, /c\.id === localId && c\.messages\.length === 0/)
  assert.doesNotMatch(APP, /setMyChecks|apiListChecks|apiListConversations/)
})

test('Rückfragen: ein fehlgeschlagenes Speichern wird nicht still wiederholt', () => {
  assert.doesNotMatch(FRAGE, /beim nächsten flush erneut/)
  assert.match(FRAGE, /setSpeicherFehler\(e instanceof SpeicherFehler/)
  // Im Fehlerfall wird das Paar aus der Warteschlange genommen (kein zweiter Versuch) und der Fehler gemeldet.
  assert.match(FRAGE, /catch \(e\) \{[\s\S]{0,400}pendingRef\.current\.shift\(\)[\s\S]{0,700}setSpeicherFehler\(e instanceof SpeicherFehler/)
  assert.equal((FRAGE.match(/apiSaveCheckFrage\(/g) ?? []).length, 1, 'genau eine Aufrufstelle, kein Retry')
})

test('Sidebar: Ladefehler mit "Erneut laden" für Checks und Chats, nicht bei abgelaufener Anmeldung', () => {
  assert.match(SIDEBAR, /renderLadeHinweis\('Der Chat-Verlauf'/)
  assert.match(SIDEBAR, /renderLadeHinweis\('Die Check-Historie'/)
  assert.match(SIDEBAR, /fehler === 'anmeldung' \? null/)
})

test('App: beim ersten Login bleibt die Unterhaltung, nur ein ANDERES Konto setzt zurück (Regression)', () => {
  assert.match(APP, /vorherigesKonto !== null && vorherigesKonto !== user\.id/)
  // Beim Zurücksetzen muss die aktive Unterhaltung mit ersetzt werden, sonst zeigt activeId ins Leere.
  assert.match(APP, /setConversations\(neu\)\s*\n\s*setActiveId\(neu\[0\]\.id\)/)
})

test('Rückfragen: das nicht bestätigte Paar bleibt sichtbar und im Folgekontext, nur sein Status wird markiert', () => {
  assert.match(FRAGE, /speicher: 'unbestaetigt'/)
  assert.match(FRAGE, /Speicherung im Verlauf nicht bestätigt/)
  // Der Verlauf für Folgefragen filtert nur fehlerhafte/unvollständige Paare, nicht den Speicherstatus.
  assert.match(FRAGE, /qas\.filter\(\(qa\) => !qa\.status\)/)
  assert.doesNotMatch(FRAGE, /filter\(\(qa\) => !qa\.speicher/)
})

// ── HIST-2A: Laufkennung, Status, sichere Folgeschritte ──────────────────────

import {
  istAusgangUnklar, ladeLaufStatus, laufHinweis, neueLaufId, schrittNachStatus, statusText,
} from './lauf.ts'

test('HIST-2A: Laufkennung hat das Serverformat (32 Hex), jede ist neu', () => {
  const a = neueLaufId()
  const b = neueLaufId()
  assert.match(a, /^[0-9a-f]{32}$/)
  assert.notEqual(a, b)
})

test('HIST-2A: nur fehlende Antwort bzw. Gateway-Fehler gelten als unklarer Ausgang', () => {
  assert.equal(istAusgangUnklar(502), true)
  assert.equal(istAusgangUnklar(504), true)
  for (const s of [200, 400, 402, 422, 500, 503]) assert.equal(istAusgangUnklar(s), false, String(s))
})

test('HIST-2A: Statusabfrage unterscheidet nicht gestartet, Fehler und Ergebnis', async () => {
  assert.deepEqual(await ladeLaufStatus(async () => antwort(404)), { ok: false, fehler: 'nicht_gestartet' })
  assert.deepEqual(await ladeLaufStatus(async () => antwort(500)), { ok: false, fehler: 'server' })
  assert.deepEqual(await ladeLaufStatus(async () => antwort(401)), { ok: false, fehler: 'anmeldung' })
  assert.deepEqual(await ladeLaufStatus(async () => { throw new Error('x') }), { ok: false, fehler: 'netz' })
  const ok = await ladeLaufStatus(async () => antwort(200, { lauf_id: 'a', typ: 'kauf', status: 'abgeschlossen', check_id: 7 }))
  assert.equal(ok.ok && ok.wert.check_id, 7)
})

test('HIST-2A: Folgeschritt nach Status startet nie eine neue Analyse', () => {
  assert.equal(schrittNachStatus({ status: 'abgeschlossen', check_id: 3 }), 'oeffnen')
  assert.equal(schrittNachStatus({ status: 'ergebnis', check_id: null }), 'speichern')
  assert.equal(schrittNachStatus({ status: 'laufend', check_id: null }), 'warten')
  assert.equal(schrittNachStatus({ status: 'erstattet', check_id: null }), 'nicht_berechnet')
  assert.equal(schrittNachStatus({ status: 'geloescht', check_id: null }), 'geloescht')
  assert.match(statusText('geloescht'), /gelöscht/)
  assert.equal(schrittNachStatus({ status: 'irgendwas', check_id: null }), 'unbekannt')
})

test('HIST-2A: Hinweise sagen nur Bestätigtes und versprechen keine neue Analyse', () => {
  for (const z of ['ausstehend', 'fehlgeschlagen', 'unklar'] as const) {
    const t = laufHinweis(z)
    assert.doesNotMatch(t, /verloren|gelöscht/i)
    assert.match(t, /ohne neue Analyse|keine neue Analyse/)
  }
  assert.match(laufHinweis('ausstehend'), /auf dem Server gesichert/)
  assert.doesNotMatch(laufHinweis('fehlgeschlagen'), /gespeichert\./)
  assert.match(statusText('nicht_berechnet'), /nicht berechnet/)
  assert.match(statusText('nicht_gestartet'), /nichts berechnet/)
})

const SPEICHERHINWEIS = nurCode(roh('../components/CheckSpeicherHinweis.tsx'))

test('HIST-2A: Ansichten übernehmen die Server-check_id, kein zweiter Request im Normalfall', () => {
  for (const q of [KAUF, VERKAUF]) {
    assert.match(q, /const laufId = neueLaufId\(\)/)
    assert.match(q, /run(Kauf|Verkaufs)Check\([^)]*laufId\)/)
    // check_id vom Server -> sofort übernehmen und zurück, BEVOR ein apiSaveCheck kommt.
    assert.match(q, /if \(res\.check_id != null\) \{[\s\S]{0,160}setFreshCheckId\(res\.check_id\)[\s\S]{0,80}return\s*\n\s*\}[\s\S]*apiSaveCheck\(/)
    assert.match(q, /err instanceof LaufUnklarError[\s\S]{0,200}zustand: 'unklar'/)
  }
})

test('HIST-2A: Speicherhinweis bietet nur sichere Schritte (idempotentes Speichern, Status), keine Analyse', () => {
  assert.doesNotMatch(SPEICHERHINWEIS, /run(Kauf|Verkaufs)Check/)
  assert.match(SPEICHERHINWEIS, /apiSaveCheck\([\s\S]{0,200}laufId\)/)
  assert.match(SPEICHERHINWEIS, /apiLaufStatus\(laufId\)/)
})
