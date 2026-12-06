import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

import { KI_PREISSCHAETZUNG_LABEL, formatKiSpanne, leseKiSpanne } from './kiPreisschaetzung.ts'
import type { KaufCheckResult, VerkaufsCheckResult } from '../types.ts'

/**
 * Grobe KI-Preisschätzung (Frontend): defensive Auswertung, feste Kennzeichnung,
 * Anzeige in beiden Ergebnisansichten, Altberichte ohne Feld, kein Wertermittlungs-
 * versprechen im VerkaufsCheck. Die Serverprüfung der Grenzen ist im Backend getestet
 * (test_ki_preisschaetzung.py); hier wird zusätzlich verhindert, dass ein ungültiger
 * Wert die Ansicht beschädigt.
 */

const kaufDetails = readFileSync(new URL('./KaufCheckDetails.tsx', import.meta.url), 'utf8')
const verkauf = readFileSync(new URL('./VerkaufsCheckView.tsx', import.meta.url), 'utf8')
const karte = readFileSync(new URL('./KiPreisschaetzungKarte.tsx', import.meta.url), 'utf8')
const types = readFileSync(new URL('../types.ts', import.meta.url), 'utf8')

function ohneKommentare(q: string): string {
  // Nur JSX-Kommentare und Zeilenkommentare; ein generisches /* */ würde bei accept="image/*" matchen.
  return q.replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\/\*\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}

test('Label ist exakt die vorgegebene Kennzeichnung', () => {
  assert.equal(KI_PREISSCHAETZUNG_LABEL, 'Grobe KI-Preisschätzung · keine externen Vergleichsinserate')
})

test('gültige Spanne wird gelesen und formatiert', () => {
  const s = leseKiSpanne({ von_eur: 11000, bis_eur: 14500, label: 'egal', quelle: 'ki_schaetzung' })
  assert.deepEqual(s, { von: 11000, bis: 14500 })
  assert.equal(formatKiSpanne(s!), '11.000 € – 14.500 €')
  assert.equal(formatKiSpanne({ von: 900, bis: 1200 }), '900 € – 1.200 €')
})

test('ungültige oder fehlende Werte ergeben keine Anzeige', () => {
  const ungueltig: unknown[] = [
    undefined, null, 'x', 5, [], {},
    { von_eur: 11000 }, { bis_eur: 14000 },
    { von_eur: 0, bis_eur: 14000 }, { von_eur: -1, bis_eur: 14000 },
    { von_eur: 15000, bis_eur: 11000 }, { von_eur: 12000, bis_eur: 12000 },
    { von_eur: '11000', bis_eur: '14000' }, { von_eur: NaN, bis_eur: 14000 },
    { von_eur: 1000, bis_eur: Infinity },
  ]
  for (const u of ungueltig) assert.equal(leseKiSpanne(u), null, JSON.stringify(u))
})

test('die Karte zeigt das feste Label (nicht das des Servers) und nichts bei fehlender Spanne', () => {
  const k = ohneKommentare(karte)
  assert.ok(k.includes('KI_PREISSCHAETZUNG_LABEL'))
  assert.ok(!/schaetzung\.label|\.label/.test(k), 'Label darf nicht aus der Serverantwort kommen')
  assert.ok(/if \(!spanne\) return null/.test(k))
})

test('beide Ergebnisansichten rendern die Karte; im KaufCheck nur im No-Market-Zweig', () => {
  assert.ok(ohneKommentare(verkauf).includes('<KiPreisschaetzungKarte schaetzung={result.ki_preisschaetzung} />'))
  const k = ohneKommentare(kaufDetails)
  assert.ok(k.includes('<KiPreisschaetzungKarte schaetzung={result.ki_preisschaetzung} />'))
  const noMarketZweig = k.slice(k.indexOf('noMarket ? ('), k.indexOf(') : (', k.indexOf('noMarket ? (')))
  assert.ok(noMarketZweig.includes('KiPreisschaetzungKarte'))
})

test('die Schätzung erzeugt weder Urteil noch Marktpreis in der Ansicht', () => {
  const k = ohneKommentare(karte)
  // "kein Marktpreis" steht ausdrücklich als Abgrenzung im Text; alles andere Wertende ist verboten.
  assert.ok(/Sie ist kein\s+Marktpreis/.test(k))
  assert.ok(!/günstig|teuer|marktgerecht|preis_bewertung|price_assessment/i.test(k))
})

test('Altberichte ohne das Feld bleiben typ- und anzeigeseitig lesbar', () => {
  assert.ok(/ki_preisschaetzung\?: KiPreisschaetzung \| null/.test(types))
  const altKauf = { bericht: 'x', empfehlung: 'unbekannt', preis_bewertung: 'unbekannt', quelle: 'q',
    vertrauen: 'v', belege: [], research_status: 'completed_no_market' } as KaufCheckResult
  const altVerkauf = { bericht: 'x', quelle: 'q', vertrauen: 'v', belege: [] } as unknown as VerkaufsCheckResult
  assert.equal(leseKiSpanne(altKauf.ki_preisschaetzung), null)
  assert.equal(leseKiSpanne(altVerkauf.ki_preisschaetzung), null)
})

test('VerkaufsCheck verspricht keine Wertermittlung mehr (VK-02)', () => {
  const v = ohneKommentare(verkauf)
  assert.ok(!/wirklich wert|Verkaufswert ermitteln|Berechne Preisspanne/.test(v))
  assert.ok(/Verkauf vorbereiten/.test(v))
})
