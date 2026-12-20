import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

import {
  angenommeneWerte, anzeigeWert, dataUrlBytes, pruefeBildDatei, sprachFehlerText, textAnhaengen,
  vorschlaegeAusAntwort, zielMasse, zuGanzzahl, zuZahl, SPRACHE_NICHT_UNTERSTUETZT,
} from './eingabeLogik.ts'
import {
  AUTOFINDER_FELDER, AUTOKOSTEN_FELDER, KAUFCHECK_FELDER, VERKAUFSCHECK_FELDER,
  autofinderUebernehmen, autokostenUebernehmen, kaufcheckUebernehmen, verkaufscheckUebernehmen,
} from './formularFelder.ts'

const lies = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')

// ── Bilddatei ───────────────────────────────────────────────────────────────
test('Bild: erlaubte Typen und Größen, verständliche Ablehnung', () => {
  assert.equal(pruefeBildDatei('image/jpeg', 1000), null)
  assert.equal(pruefeBildDatei('image/heic', 1000), null)
  assert.equal(pruefeBildDatei('', 1000), null, 'leerer Typ (HEIC in manchen Browsern) wird über die Endung geprüft')
  assert.match(pruefeBildDatei('image/gif', 1000) ?? '', /JPG, PNG, WebP oder HEIC/)
  assert.match(pruefeBildDatei('application/pdf', 1000) ?? '', /JPG/)
  assert.match(pruefeBildDatei('image/png', 30 * 1024 * 1024) ?? '', /zu groß/)
  assert.match(pruefeBildDatei('image/png', 0) ?? '', /leer/)
})

test('Bild: Verkleinern behält das Seitenverhältnis, kleine Bilder bleiben unverändert', () => {
  assert.deepEqual(zielMasse(4000, 3000), { breite: 1600, hoehe: 1200 })
  assert.deepEqual(zielMasse(1170, 2532), { breite: 739, hoehe: 1600 })
  assert.deepEqual(zielMasse(800, 600), { breite: 800, hoehe: 600 })
  assert.equal(dataUrlBytes('data:image/png;base64,' + Buffer.from('hallo').toString('base64')), 5)
})

// ── Sprache ─────────────────────────────────────────────────────────────────
test('Sprache: jeder Fehlercode hat einen verständlichen Text mit Ausweg', () => {
  assert.match(sprachFehlerText('not-allowed'), /nicht freigegeben.*tippe/)
  assert.match(sprachFehlerText('service-not-allowed'), /nicht freigegeben/)
  assert.match(sprachFehlerText('audio-capture'), /kein Mikrofon/)
  assert.match(sprachFehlerText('no-speech'), /nichts Gesprochenes/)
  assert.match(sprachFehlerText('network'), /Internetverbindung/)
  assert.equal(sprachFehlerText('aborted'), '', 'eigener Abbruch ist kein Fehler')
  assert.match(sprachFehlerText('irgendwas'), /tippe/)
  assert.match(SPRACHE_NICHT_UNTERSTUETZT, /Diktierfunktion deiner Tastatur/)
})

test('Sprache: erkannter Text wird angehängt, bestehende Eingabe bleibt', () => {
  assert.equal(textAnhaengen('', ' BMW 320d '), 'BMW 320d')
  assert.equal(textAnhaengen('BMW 320d ', 'Baujahr 2016'), 'BMW 320d Baujahr 2016')
  assert.equal(textAnhaengen('BMW', '   '), 'BMW')
})

// ── Vorschläge ──────────────────────────────────────────────────────────────
test('Vorschläge: nur bekannte Felder mit passenden Werten, Unbekanntes bleibt offen', () => {
  const v = vorschlaegeAusAntwort(KAUFCHECK_FELDER, {
    marke: 'BMW', baujahr: 2016, kraftstoff: 'diesel', getriebe: 'cvt', kennzeichen: 'M-AB 1', preis: 14990,
  })
  assert.deepEqual(v.map((x) => x.spez.key), ['marke', 'baujahr', 'kraftstoff', 'preis'])
  assert.ok(v.every((x) => x.an), 'alle zunächst angehakt')
  assert.equal(anzeigeWert(v[2]), 'Diesel')
  assert.deepEqual(vorschlaegeAusAntwort(KAUFCHECK_FELDER, null), [])
})

test('Vorschläge: Dezimalzahl in deutscher Schreibweise, Liste nur erlaubte Werte', () => {
  const k = vorschlaegeAusAntwort(AUTOKOSTEN_FELDER, { verbrauch: 6.4 })
  assert.equal(k[0].wert, '6,4')
  const a = vorschlaegeAusAntwort(AUTOFINDER_FELDER, { karosserie: ['kombi', 'raumschiff'], kraftstoff: 'Diesel' })
  assert.deepEqual(a.map((x) => x.wert), [['kombi'], ['Diesel']])
})

test('Vorschläge: abgewählte und geleerte Werte werden nicht übernommen', () => {
  const v = vorschlaegeAusAntwort(KAUFCHECK_FELDER, { marke: 'Opel', modell: 'Astra', motor: '1.4 Turbo' })
  v[1].an = false
  v[2].wert = '   '
  assert.deepEqual(angenommeneWerte(v), { marke: 'Opel' })
})

test('Zahlen: deutsche Schreibweise, Tausenderpunkte, Einheiten', () => {
  assert.equal(zuZahl('12.500'), 12500)
  assert.equal(zuZahl('6,5'), 6.5)
  assert.equal(zuZahl('14.990 €'), 14990)
  assert.equal(zuZahl('128 500 km'), 128500)
  assert.equal(zuZahl('abc'), null)
  assert.equal(zuGanzzahl('190,4'), 190)
})

// ── Übernahme in die Formulare ─────────────────────────────────────────────
const KC = {
  marke: 'Alt', modell: 'Alt', baujahr: 2023, kilometerstand: 0, motor: '', kraftstoff: '', leistungPs: '',
  getriebe: '', ausstattung: '', preis: 0, beschreibung: 'eigener Text', unfallfrei: '', vorbesitzer: '', tuevBis: '',
  verkaeuferart: '', servicehistorie: '',
} as never

test('KaufCheck: Werte typgerecht übernommen, Nicht-Übernommenes bleibt unverändert', () => {
  const f = kaufcheckUebernehmen(KC, {
    marke: 'BMW', baujahr: '2016', kilometerstand: '128.500', preis: '14.990', leistungPs: '190',
    kraftstoff: 'diesel', getriebe: 'automatik', tuevBis: '03/2027', vorbesitzer: '2',
  }) as Record<string, unknown>
  assert.equal(f.marke, 'BMW')
  assert.equal(f.modell, 'Alt', 'nicht erkannt → bleibt')
  assert.equal(f.beschreibung, 'eigener Text', 'nicht erkannt → eigener Text bleibt')
  assert.equal(f.baujahr, 2016)
  assert.equal(f.kilometerstand, 128500)
  assert.equal(f.preis, 14990)
  assert.equal(f.leistungPs, 190)
  assert.equal(f.kraftstoff, 'diesel')
  assert.equal(f.vorbesitzer, 2)
  const g = kaufcheckUebernehmen(KC, { baujahr: 'unlesbar' }) as Record<string, unknown>
  assert.equal(g.baujahr, 2023, 'ungültige Zahl überschreibt nichts')
})

test('VerkaufsCheck, AutoFinder, Autokosten: Übernahme in die jeweilige Formularform', () => {
  const vk = verkaufscheckUebernehmen({ marke: '', kilometerstand: 0, preisVorstellung: '' } as never,
    { marke: 'VW', kilometerstand: '95000', preisVorstellung: '12.000', getriebe: 'Schaltgetriebe' }) as Record<string, unknown>
  assert.deepEqual([vk.marke, vk.kilometerstand, vk.preisVorstellung, vk.getriebe], ['VW', 95000, 12000, 'Schaltgetriebe'])
  const af = autofinderUebernehmen({ budget_max: '', karosserie: [], nutzung: '' } as never,
    { budget_max: '20.000', karosserie: ['kombi', 'suv'], nutzung: 'langstrecke' }) as Record<string, unknown>
  assert.deepEqual([af.budget_max, af.karosserie, af.nutzung], ['20000', ['kombi', 'suv'], 'langstrecke'])
  const ak = autokostenUebernehmen({ kaufpreis: '', kraftstoff: 'benzin', verbrauch: '' } as never,
    { kaufpreis: '18.000', kraftstoff: 'diesel', verbrauch: '5,8' }) as Record<string, unknown>
  assert.deepEqual([ak.kaufpreis, ak.kraftstoff, ak.verbrauch], ['18000', 'diesel', '5,8'])
})

test('Feldlisten entsprechen dem Backend-Vertrag (Schlüssel und Auswahlwerte)', () => {
  const kc = new Set(KAUFCHECK_FELDER.map((f) => f.key))
  for (const k of ['marke', 'modell', 'baujahr', 'kilometerstand', 'kraftstoff', 'leistungPs', 'getriebe', 'preis', 'tuevBis']) assert.ok(kc.has(k), k)
  assert.deepEqual(KAUFCHECK_FELDER.find((f) => f.key === 'kraftstoff')?.optionen?.map((o) => o.value),
    ['benzin', 'diesel', 'hybrid', 'elektro', 'cng', 'lpg', 'gas'])
  assert.deepEqual(VERKAUFSCHECK_FELDER.find((f) => f.key === 'getriebe')?.optionen?.map((o) => o.value), ['Automatik', 'Schaltgetriebe'])
})

// ── Einbindung ──────────────────────────────────────────────────────────────
test('Einbindung: alle vier Formulare haben „Schnell ausfüllen“, nur für neue Prüfungen', () => {
  assert.match(lies('../KaufCheckView.tsx'), /!savedCheck && \(\s*<SchnellErfassung ziel="kaufcheck"/)
  assert.match(lies('../VerkaufsCheckView.tsx'), /!savedCheck && \(\s*<SchnellErfassung ziel="verkaufscheck"/)
  assert.match(lies('../autofinder/AutoFinderView.tsx'), /<SchnellErfassung ziel="autofinder"/)
  assert.match(lies('../autokosten/AutokostenView.tsx'), /<SchnellErfassung ziel="autokosten"/)
})

test('Prüfschritt: Übernahme erst nach Klick, nichts wird automatisch abgeschickt', () => {
  const s = lies('./SchnellErfassung.tsx')
  assert.match(s, /onClick=\{uebernehmen\}/)
  assert.doesNotMatch(s, /requestSubmit|\.submit\(\)/)
  assert.match(s, /PRUEF_HINWEIS/)
  assert.match(s, /Nicht erkannte Angaben bleiben offen/)
  assert.match(s, /Melde dich an/)
})

test('Chat: Bild anhängen und Diktat, Bild nur für die nächste Frage, Eingabe bleibt bearbeitbar', () => {
  const c = lies('../ChatView.tsx')
  assert.match(c, /Bild anhängen/)
  assert.match(c, /useSpracheingabe\(/)
  assert.match(c, /setInput\(\(alt\) => textAnhaengen\(alt, t\)\)/, 'Diktat landet im Eingabefeld, nicht direkt im Versand')
  assert.match(c, /setBild\(null\)/)
  assert.match(c, /gilt nur für deine nächste Frage und wird nicht gespeichert/)
  const client = lies('../../api/client.ts')
  assert.match(client, /bild_base64: bild \|\| undefined/)
})

test('Mikrofon: Permissions-Policy erlaubt es nur der eigenen Seite, Kamera bleibt gesperrt', () => {
  const h = lies('../../../nginx-security-headers.conf')
  assert.match(h, /microphone=\(self\)/)
  assert.match(h, /camera=\(\)/)
  assert.match(h, /geolocation=\(\)/)
})
