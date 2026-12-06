// Grobe KI-Preisschätzung (optionale Von-bis-Spanne) — reine Logik, ohne React,
// damit sie isoliert getestet werden kann (src/components/kiPreisschaetzung.test.ts).
//
// Das Backend liefert `ki_preisschaetzung` nur, wenn eine serverseitig geprüfte
// Spanne vorliegt (sonst null; ältere Berichte kennen das Feld gar nicht). Es ist
// KEIN Marktpreis und löst kein "günstig/teuer"-Urteil aus. Das Label ist hier fest
// verdrahtet und kommt NICHT aus der Serverantwort: die Kennzeichnung darf nicht
// fehlen oder abweichen.

export const KI_PREISSCHAETZUNG_LABEL = 'Grobe KI-Preisschätzung · keine externen Vergleichsinserate'

export interface KiPreisschaetzung {
  von_eur: number
  bis_eur: number
  label?: string
  quelle?: string
}

export interface KiSpanne {
  von: number
  bis: number
}

function istPositiveZahl(w: unknown): w is number {
  return typeof w === 'number' && Number.isFinite(w) && w > 0
}

/** Prüft die Antwort defensiv: alles Unklare (fehlend, nicht positiv, vertauscht,
 *  gleich, kein Objekt) ergibt null und damit keine Anzeige. */
export function leseKiSpanne(roh: unknown): KiSpanne | null {
  if (!roh || typeof roh !== 'object') return null
  const { von_eur, bis_eur } = roh as Record<string, unknown>
  if (!istPositiveZahl(von_eur) || !istPositiveZahl(bis_eur)) return null
  if (von_eur >= bis_eur) return null
  return { von: Math.round(von_eur), bis: Math.round(bis_eur) }
}

function euro(n: number): string {
  return `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} €`
}

/** "11.000 € – 14.500 €" */
export function formatKiSpanne(s: KiSpanne): string {
  return `${euro(s.von)} – ${euro(s.bis)}`
}
