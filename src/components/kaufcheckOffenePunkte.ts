import type { Insight, Kaufaktion, Kaufaktionen } from '../types.ts'

/**
 * "Vor dem Kauf klären": reine Anordnung der fahrzeugspezifischen Punkte, die das
 * Backend bereits in den vier Prüflisten liefert. KEINE neuen Aussagen, keine eigene
 * Bewertung: Reihenfolge = `rang` des Backends, Texte = Wortlaut des ranghöchsten
 * Eintrags. Zusammengefasst wird nur, was nachweislich denselben Beleg (evidence_ids)
 * oder dasselbe Thema (Aktions-ID ohne Listenpräfix) hat.
 */
export type Grundlage =
  'inserat' | 'inserat_datenbank' | 'inserat_web' | 'kba' | 'datenbank' | 'web' | 'datenbank_web' | 'unklar'

export const GRUNDLAGE_LABEL: Record<Grundlage, string> = {
  inserat: 'Inseratangaben',
  inserat_datenbank: 'Inseratangabe und Datenbankabgleich',
  inserat_web: 'Inseratangabe und Webquellen',
  kba: 'KBA-Abgleich',
  datenbank: 'Datenbankabgleich',
  web: 'Webquellen',
  datenbank_web: 'Datenbank und Webquellen',
  unklar: 'Herkunft nicht angegeben',
}

export interface OffenerPunkt {
  aktion: Kaufaktion
  grundlage: Grundlage
  insights: Insight[]
}

// Fragen zuerst: bei gleichem Rang ist die Frage an den Verkäufer der nächste Schritt.
const BEREICHE = ['verkaeuferfragen', 'dokumente', 'besichtigung', 'probefahrt'] as const

function thema(id: string): string {
  return 'thema:' + id.replace(/^(besichtigung|probefahrt|frage|dokument)-/, '')
}

function grundlageVon(aktion: Kaufaktion, insights: Insight[]): Grundlage {
  if (aktion.kategorie === 'inserat') return 'inserat'
  if (aktion.kategorie === 'rueckruf') return 'kba'
  const typen = new Set(insights.flatMap((i) => i.quellen_typen ?? []))
  // UI-03: Belege der technischen Webrecherche tragen "web_technik", nicht "web"; eine Web-Aktion
  // (kategorie "web_…") ist auch ohne mitgelieferten Beleg ein Webpunkt.
  const web = [...typen].some((t) => t === 'web' || t.startsWith('web_'))
    || (aktion.kategorie ?? '').startsWith('web_')
  const db = typen.has('datenbank') || typen.has('motorvarianten')
  // UI-03: Titel/Text beruhen auf einer Inseratangabe, der Punkt hängt aber an einem Datenbank-/Webbeleg.
  if (aktion.inseratangabe) return db ? 'inserat_datenbank' : web ? 'inserat_web' : 'inserat'
  if (web && db) return 'datenbank_web'
  if (web) return 'web'
  if (db) return 'datenbank'
  return 'unklar'
}

export function offenePunkte(
  kaufaktionen: Kaufaktionen | undefined,
  insights: Insight[] | undefined,
): OffenerPunkt[] {
  if (!kaufaktionen) return []
  const kandidaten = BEREICHE
    .flatMap((b, bi) => (kaufaktionen[b]?.fahrzeugspezifisch ?? []).map((a, i) => ({ a, bi, i })))
    .sort((x, y) => y.a.rang - x.a.rang || x.bi - y.bi || x.i - y.i)

  const gruppen: { kopf: Kaufaktion; schluessel: Set<string>; belege: Set<string> }[] = []
  for (const { a } of kandidaten) {
    const schluessel = [...(a.evidence_ids ?? []), thema(a.id)]
    const gruppe = gruppen.find((g) => schluessel.some((s) => g.schluessel.has(s)))
    if (gruppe) {
      schluessel.forEach((s) => gruppe.schluessel.add(s))
      ;(a.evidence_ids ?? []).forEach((e) => gruppe.belege.add(e))
    } else {
      gruppen.push({ kopf: a, schluessel: new Set(schluessel), belege: new Set(a.evidence_ids ?? []) })
    }
  }

  return gruppen.map((g) => {
    const belege = (insights ?? []).filter((i) => g.belege.has(i.id))
    return { aktion: g.kopf, grundlage: grundlageVon(g.kopf, belege), insights: belege }
  })
}

/** Empfehlungen, die erst unter Bedingungen gelten. */
export function istBedingteEmpfehlung(empfehlung: string | undefined): boolean {
  return ['kaufen_nach_besichtigung', 'nur_mit_werkstattpruefung', 'preis_nachverhandeln']
    .includes((empfehlung ?? '').toLowerCase())
}

/**
 * Kurzsatz zum ranghöchsten offenen Punkt für die Empfehlungskarte. Es entsteht keine
 * neue Aussage: Bei offenen Rückrufen kürzt er den Prüfschritt des Backends
 * ("Betroffenheit über die FIN klären"), sonst gilt dessen Titel. Ohne Prüfschritt: null.
 */
export function wichtigsterSchritt(punkte: OffenerPunkt[]): string | null {
  const p = punkte[0]
  if (!p?.aktion.aktion) return null
  const { kategorie, titel } = p.aktion
  const rueckruf = kategorie === 'rueckruf' || kategorie === 'web_rueckruf'
  const bestaetigt = p.insights.some((i) => i.applicability?.toLowerCase() === 'confirmed_by_vin')
  if (!rueckruf || bestaetigt) return titel
  // Ausstattungsabhängige Rückrufe bleiben bedingt ("Falls … vorhanden: ").
  const falls = titel.match(/^Falls [^:]+: /)?.[0] ?? ''
  return `${falls}Rückrufstatus per FIN klären`
}

/**
 * Bedingung, die aus der Empfehlung selbst folgt. Sie steht in der Empfehlungskarte vor
 * dem ranghöchsten offenen Punkt. null: die Bedingung ergibt sich erst aus den Punkten.
 */
export function empfehlungsBedingung(empfehlung: string | undefined): { art: 'werkstatt' | 'preis'; titel: string; wort: RegExp } | null {
  switch ((empfehlung ?? '').toLowerCase()) {
    case 'nur_mit_werkstattpruefung':
      return { art: 'werkstatt', titel: 'Werkstattprüfung vor dem Kauf', wort: /werkstattprüfung/i }
    case 'preis_nachverhandeln':
      return { art: 'preis', titel: 'Vor dem Kauf Preis nachverhandeln', wort: /nachverhand/i }
    default:
      return null
  }
}
