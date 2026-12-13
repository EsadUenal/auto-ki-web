import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Search, Car, MessageCircle, FileText, Gauge, Printer, ChevronDown, CircleSlash, BadgeEuro } from 'lucide-react'
import EvidenceWhy, { insightsByIds, Quelle } from './EvidenceWhy'
import { MarketMetrics } from './ResultSummary'
import { fahrzeugTitel } from './fahrzeugTitel'
import { istTechnikEingeschraenkt } from './empfehlungsBox'
import { KiPreisschaetzungKarte } from './KiPreisschaetzungKarte'
import { TECHNICAL_COVERAGE_LABEL, baueVehicleIdentityFelder } from './kaufcheckEvidence'
import type {
  KaufCheckResult, Kaufaktion, Pruefliste, Kaufaktionen, KaufCheckForm,
  Fahrzeugkontext, Laufleistungskontext, WebVehicleIdentity, VehicleIdentity, Marktanalyse, Insight,
  TechnicalCoverage, Wartungshinweis,
} from '../types'

/**
 * KaufCheck-Backend-Freeze — UI-Umbau (kaufcheck-ui-final).
 *
 * Reine, KaufCheck-spezifische Darstellungs-Bausteine für die Backend-Felder, die
 * bislang komplett ungenutzt waren: kaufaktionen (P1-3, die vier Prüflisten),
 * fahrzeugkontext (P1-4), laufleistungskontext (P2-5), technical_coverage,
 * web_identitaet. KEINE neuen Fakten, KEINE eigene Bewertung — nur Anordnung
 * bereits vorhandener, deterministisch abgeleiteter Backend-Daten.
 *
 * Bewusst NICHT in ResultSummary.tsx: dort liegt der mit VerkaufsCheck GETEILTE
 * Code (marktanalyseOf, VerkaufMarketMetrics, NextSteps, CollapsibleReport,
 * ResearchFailedCard, DeepeningStatus) — dieser Block ist reines KaufCheck.
 */

// ── Preis-Label (aus KaufCheckView hierher verschoben — jetzt vom Marktpreis-
// Modul UND vom Decision-Header gemeinsam gebraucht) ────────────────────────

export const PREIS_LABEL: Record<string, string> = {
  extrem_guenstig: 'Extrem günstig',
  guenstig: 'Günstig',
  marktgerecht: 'Marktgerecht',
  teuer: 'Teuer',
  extrem_teuer: 'Extrem teuer',
  unbekannt: 'Unbekannt',
}

// Falls das Backend einen von PREIS_LABEL nicht erfassten Wert liefert, nie den
// rohen Snake-Case-Schlüssel anzeigen, sondern eine lesbare Notlösung.
export function formatUnbekannterPreiswert(wert: string): string {
  const lesbar = wert.replace(/_/g, ' ')
  return lesbar.charAt(0).toUpperCase() + lesbar.slice(1)
}

// ── Fahrzeug-Titelzeile für den Decision-Header ──────────────────────────────
// Ausgelagert nach ./fahrzeugTitel.ts (wie huEingabe.ts / kaufcheckFelder.ts),
// damit sich die Zusammensetzung isoliert testen lässt. Re-Export, damit
// bestehende Importe von hier unverändert funktionieren.
export { fahrzeugTitel }

// ── Datenbasis-Zeile (§3, §9) — dezent, keine Rohwerte ───────────────────────

export function DatenbasisZeile({ datenbasis }: { datenbasis?: string[] }) {
  if (!datenbasis?.length) return null
  return <p className="text-xs text-gray-600 mt-1.5">Datenbasis: {datenbasis.join(' · ')}</p>
}

// ── Marktpreis — eigenes Modul (§10) ──────────────────────────────────────────
// MIT belastbaren Marktdaten: bestehende MarketMetrics wiederverwenden.
// OHNE (completed_no_market): neutrale Karte, kein Error-Look, keine rote
// Warnung, kein "Preis: Unbekannt"-Badge. Legacy "research_failed" wird NICHT
// hier behandelt — das bleibt der bestehende, eigenständige ResearchFailedCard-
// Zweig auf oberster Ebene (KaufCheckView), unverändert.

// Root-Cause-Fix (Lexus-RC-F-Forensik, Frontend-Anteil): dieser Block behauptete
// bisher unbedingt "Der technische KaufCheck und die Prüflisten sind davon
// unabhängig vollständig" — eine reine UI-Erfindung, an kein Backend-Feld
// gebunden, unabhängig vom tatsächlichen Rechercheergebnis. `technical_coverage`
// sagt NICHTS über die Vollständigkeit der Prüflisten aus (das ist eine andere
// Achse, siehe app/models.py), sondern nur, woher die technischen Felder
// stammen (DB/Web/teilweise) — genau das und nur das wird hier jetzt gezeigt.
// Fehlt das Feld (sehr alter Check), wird gar keine Herkunftsaussage gemacht
// statt eine falsche Vollständigkeit zu behaupten. Label-Tabelle siehe
// ./kaufcheckEvidence.ts (isoliert testbar, wie fahrzeugTitel.ts).
export function NoMarketCard({ technicalCoverage }: { technicalCoverage?: TechnicalCoverage }) {
  const coverageHinweis = technicalCoverage ? TECHNICAL_COVERAGE_LABEL[technicalCoverage] : null
  return (
    <div className="bg-[#faf8f5] border border-[#e6e1da] rounded-xl p-4">
      <p className="text-sm text-gray-700 leading-relaxed">
        Für dieses Fahrzeug liegt aktuell keine belastbare Marktpreisbewertung vor.
      </p>
      {coverageHinweis && (
        <p className="mt-1 text-xs text-gray-500 leading-relaxed">{coverageHinweis}</p>
      )}
    </div>
  )
}

/** Stand der Marktpreisbewertung für Karte und Preisübersicht. null = nicht bewertbar.
 *  Die grobe KI-Spanne fließt bewusst nicht ein. */
export function marktpreisStatus(result: KaufCheckResult): string | null {
  if (result.research_status === 'completed_no_market') return null
  if (result.price_assessment && result.price_assessment.verdict !== 'unbekannt') return result.price_assessment.label
  const preisKey = result.preis_bewertung?.toLowerCase()
  return preisKey && preisKey !== 'unbekannt' ? (PREIS_LABEL[preisKey] ?? formatUnbekannterPreiswert(preisKey)) : null
}

export function MarktpreisModul({
  result,
  marktanalyse,
  angebotspreis,
}: {
  result: KaufCheckResult
  marktanalyse?: Marktanalyse
  angebotspreis?: number
}) {
  const noMarket = result.research_status === 'completed_no_market'
  const hatMarktdaten =
    result.marktpreis_min != null || result.marktpreis_max != null || marktanalyse?.median_eur != null

  // Drei Werte, jeder mit eigener Herkunft. Was fehlt, bleibt als fehlend stehen.
  const preisLabel = marktpreisStatus(result)
  const status = preisLabel ?? 'Nicht bewertbar'
  return (
    <section id="kc-preis" tabIndex={-1} aria-label="Preis" className="scroll-mt-4 bg-white border border-[#e6e1da] rounded-2xl p-5 sm:p-6 shadow-[0_16px_36px_-24px_rgba(40,25,10,0.28)]">
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="min-w-0">
          <dt className="text-xs font-medium text-gray-600">Angebotspreis</dt>
          <dd className="mt-0.5 text-lg font-bold text-gray-900">
            {angebotspreis ? `${angebotspreis.toLocaleString('de-DE')} €` : 'Nicht angegeben'}
          </dd>
          {angebotspreis ? <dd className="text-xs text-gray-500">Deine Angabe zum Inserat</dd> : null}
        </div>
        <div className="min-w-0">
          <dt className="text-xs font-medium text-gray-600">Marktpreisbewertung</dt>
          <dd className="mt-0.5 flex items-center gap-1.5 text-lg font-bold text-gray-900">
            {!preisLabel ? <CircleSlash size={16} aria-hidden="true" /> : <BadgeEuro size={16} aria-hidden="true" />}
            {status}
          </dd>
        </div>
      </dl>
      {noMarket ? (
        <div className="mt-3 space-y-3">
          <NoMarketCard technicalCoverage={result.technical_coverage} />
          {/* Optionale grobe KI-Schätzung: eigener Block mit fester Kennzeichnung,
              kein Marktpreis und kein Einfluss auf Urteil oder Statusfelder. */}
          <KiPreisschaetzungKarte schaetzung={result.ki_preisschaetzung} />
        </div>
      ) : (
        hatMarktdaten && <MarketMetrics
          marktpreisMin={result.marktpreis_min}
          marktpreisMax={result.marktpreis_max}
          marktanalyse={marktanalyse}
        />
      )}
    </section>
  )
}

// ── Laufleistung & Wartung (§5, P2-5) ─────────────────────────────────────────
// km/Jahr wird NIE qualitativ bewertet (kein "niedrig/hoch/gut/schlecht") — nur
// die Zahl. Wartungshinweise zeigen ausschließlich den bereits P2-5-konformen
// Backend-Wortlaut (`hinweis`) — die Komponente fügt selbst KEINE Bewertung,
// KEIN "fällig"/"überfällig" hinzu.

function MiniMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-medium uppercase tracking-wide text-gray-400">{label}</p>
      <p className="text-sm font-semibold mt-0.5 text-gray-900 break-words">{value}</p>
    </div>
  )
}

const WARTUNG_STATUS_LABEL: Record<string, { text: string; cls: string }> = {
  naehert_sich: { text: 'Nähert sich', cls: 'bg-gray-100 text-gray-600' },
  im_bereich: { text: 'Im Bereich', cls: 'bg-amber-100 text-amber-700' },
  // "darueber" heißt NICHT "überfällig" — nur, dass ein Nachweis sinnvoll ist.
  darueber: { text: 'Nachweis prüfen', cls: 'bg-amber-100 text-amber-700' },
  // Nur für eine reine ZEITregel mit unbekanntem Alter / Altersgrenze (siehe Auswahl unten); der Kilometer-Fall
  // "entfernt" bekommt kein Badge.
  entfernt: { text: 'Zeitfrage offen', cls: 'bg-gray-100 text-gray-600' },
}

// N21 — Kilometer und Zeit sind ZWEI Dimensionen mit eigener Grundlage. Die Chips benennen sie getrennt
// ("Kilometer: im Bereich", "Zeit: Schwelle rechnerisch erreicht"); ein alleinstehendes "Im Bereich" kann so keinen
// erreichten oder ungeklärten Zeitstatus verdecken. "erreicht" heißt NUR rechnerisch überschritten: kein Versäumnis.
const KM_CHIP: Record<string, { text: string; cls: string }> = {
  naehert_sich: { text: 'nähert sich', cls: 'bg-gray-100 text-gray-600' },
  im_bereich: { text: 'im Bereich', cls: 'bg-amber-100 text-amber-700' },
  darueber: { text: 'Erstpunkt rechnerisch erreicht', cls: 'bg-amber-100 text-amber-700' },
  entfernt: { text: 'weit entfernt', cls: 'bg-gray-100 text-gray-600' },
  bedingt: { text: 'nur bedingt, nicht bewertet', cls: 'bg-gray-100 text-gray-600' },
}
const ZEIT_CHIP: Record<string, { text: string; cls: string }> = {
  erreicht: { text: 'Schwelle rechnerisch erreicht', cls: 'bg-amber-100 text-amber-700' },
  grenzwertig: { text: 'an der Altersgrenze, offen', cls: 'bg-gray-100 text-gray-600' },
  unbekannt: { text: 'ohne Baujahr nicht bestimmbar', cls: 'bg-gray-100 text-gray-600' },
  nicht_erreicht: { text: 'noch nicht erreicht', cls: 'bg-gray-100 text-gray-600' },
  bedingt: { text: 'nur bedingt, nicht bewertet', cls: 'bg-gray-100 text-gray-600' },
  uneindeutig: { text: 'uneindeutig', cls: 'bg-gray-100 text-gray-600' },
}

// N22 — wiederkehrende Regel ("alle 60.000 km oder 4 Jahre"): kein "Erstpunkt", nur "mindestens einmal erreicht".
const KM_CHIP_WIEDERKEHREND_DARUEBER = { text: 'Intervall rechnerisch mindestens einmal erreicht', cls: KM_CHIP.darueber.cls }

function WartungsHinweisKarte({ w }: { w: Wartungshinweis }) {
  // Neue Antwort: Kurzansicht + erreichbare Details. Ältere Antwort (ohne `kurz`): bisherige Darstellung, kein
  // erfundener Zeitstatus.
  if (w.kurz) {
    const kmChip = w.km_status === 'darueber' && w.wiederkehrend
      ? KM_CHIP_WIEDERKEHREND_DARUEBER
      : w.km_status ? (KM_CHIP[w.km_status] ?? null) : null
    const zeitChip = w.zeit_status ? (ZEIT_CHIP[w.zeit_status] ?? null) : null
    return (
      <div className="rounded-lg bg-[#faf8f5] border border-[#eee7dd] p-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-sm font-medium text-gray-800 mr-1">{w.bauteil}</span>
          {kmChip && (
            <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${kmChip.cls}`}>Kilometer: {kmChip.text}</span>
          )}
          {zeitChip && (
            <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${zeitChip.cls}`}>Zeit: {zeitChip.text}</span>
          )}
        </div>
        <p className="mt-1 text-xs text-gray-700 leading-relaxed">{w.intervall_kurz || w.kurz}</p>
        {w.handlung && <p className="mt-1 text-xs text-gray-600 leading-relaxed">{w.handlung}</p>}
        {w.grenzen && w.grenzen.length > 0 && (
          <ul className="mt-1 text-[11px] text-gray-500 leading-relaxed list-disc pl-4">
            {w.grenzen.map((g, k) => <li key={k}>{g}</li>)}
          </ul>
        )}
        <details className="mt-1.5 text-[11px] text-gray-500">
          <summary className="cursor-pointer text-gray-500 hover:text-gray-700">Details, Regeln und Quellen</summary>
          {(w.km_text || w.zeit_text) && (
            <ul className="mt-1 text-xs text-gray-600 leading-relaxed list-disc pl-4">
              {w.km_text && <li>Kilometer: {w.km_text}</li>}
              {w.zeit_text && <li>Zeit: {w.zeit_text}</li>}
            </ul>
          )}
          <p className="mt-1 text-xs text-gray-600 leading-relaxed">{w.hinweis}</p>
          {w.regeln && w.regeln.length > 0 && (
            <ul className="mt-1.5 space-y-1">
              {w.regeln.map((r, k) => (
                <li key={k} className="leading-relaxed">
                  <span className="font-medium text-gray-600">{r.art === 'bedingt' ? 'Bedingte Regel (Voraussetzung ungeklärt)' : 'Regel'}:</span>{' '}
                  {r.erstintervall
                    ? (r.wiederkehrend ? `alle ${r.erstintervall}` : `Erstintervall ${r.erstintervall}`)
                    : 'kein auswertbares Erstintervall'}
                  {r.folgeintervall ? `, danach ${r.folgeintervall}` : r.folge_genannt ? ', Folgeintervall genannt (siehe Wortlaut)' : ''}
                  <span className="block text-gray-400">Wortlaut: {r.wortlaut}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-1 text-gray-400">Hinterlegtes Intervall: {w.intervall_text}</p>
          {w.quellen && w.quellen.length > 0 && (
            <p className="mt-1">
              <span className="text-gray-400">Quelle: </span>
              {w.quellen.map((q, k) => (
                <span key={k}>{k > 0 && ', '}<Quelle q={q} /></span>
              ))}
            </p>
          )}
        </details>
      </div>
    )
  }
  // "entfernt" ist zunächst ein KILOMETERstatus (der Riemen-Fall: Kilometerpunkt weit entfernt, Zeitgrenze aber
  // sicher erreicht). "Zeitfrage offen" gilt nur für eine reine Zeitregel (punkt_km null); sonst kein Badge.
  const status = w.status === 'entfernt'
    ? (w.punkt_km == null ? WARTUNG_STATUS_LABEL.entfernt : null)
    : (WARTUNG_STATUS_LABEL[w.status] ?? null)
  return (
    <div className="rounded-lg bg-[#faf8f5] border border-[#eee7dd] p-3">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-sm font-medium text-gray-800">{w.bauteil}</span>
        {status && (
          <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${status.cls}`}>{status.text}</span>
        )}
      </div>
      <p className="mt-1 text-xs text-gray-600 leading-relaxed">{w.hinweis}</p>
      <p className="mt-0.5 text-[11px] text-gray-400">Hinterlegtes Intervall: {w.intervall_text}</p>
    </div>
  )
}

export function LaufleistungKarte({ kontext }: { kontext?: Laufleistungskontext | null }) {
  if (!kontext) return null
  const hatZahlen = kontext.kilometerstand != null || kontext.fahrzeugalter_jahre != null || kontext.km_pro_jahr != null
  const hinweise = kontext.wartungshinweise ?? []
  if (!hatZahlen && hinweise.length === 0) return null

  return (
    <div className="bg-white border border-[#e6e1da] rounded-2xl p-5 sm:p-6 shadow-[0_16px_36px_-24px_rgba(40,25,10,0.28)]">
      <p className="text-[11px] font-bold tracking-[0.22em] uppercase text-[#a49c92] mb-3">Laufleistung &amp; Wartung</p>

      {hatZahlen && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {kontext.kilometerstand != null && (
            <MiniMetric label="Kilometerstand" value={`${kontext.kilometerstand.toLocaleString('de-DE')} km`} />
          )}
          {kontext.fahrzeugalter_jahre != null && (
            <MiniMetric label="Fahrzeugalter" value={`ca. ${kontext.fahrzeugalter_jahre} Jahre`} />
          )}
          {kontext.km_pro_jahr != null && (
            <MiniMetric label="Ø km/Jahr" value={`${kontext.km_pro_jahr.toLocaleString('de-DE')} km`} />
          )}
        </div>
      )}

      {hinweise.length > 0 && (
        <div className={hatZahlen ? 'mt-4 pt-4 border-t border-black/5 space-y-2.5' : 'space-y-2.5'}>
          {hinweise.map((w, i) => <WartungsHinweisKarte key={`${w.evidence_id}-${i}`} w={w} />)}
        </div>
      )}
    </div>
  )
}

// ── Fahrzeugprofil / Zum Fahrzeug (§11, §12) ─────────────────────────────────
// Informativ, keine Bewertung. Bevorzugt fahrzeugkontext (DB); fällt bei
// DB-Miss + bestätigter Web-Identität auf web_identitaet zurück — dem Nutzer
// als ganz normale Fahrzeugdarstellung, ohne den internen Begriff.

// B: "Antriebsart" und "Antrieb" klangen für Endnutzer fast gleich, meinten aber
// zwei verschiedene Achsen (Backend `app/technical_research.py`: `powertrain` =
// Elektrifizierungsgrad/Motor-Energieart — Verbrenner/Hybrid/Plug-in-Hybrid/BEV;
// `drivetrain` = Radantrieb — Front/Heck/Allrad). Labels eindeutig an die
// vorhandene Backend-Semantik angeglichen, ohne Backend-Code zu ändern.
//
// D: field_evidence existiert bereits im Vertrag (`VehicleIdentity.field_evidence`)
// und wird laut Backend (`app/vehicle_identity.py::_feld_eintrag`) für jedes
// kanonische Feld gesetzt — `status`/`provenance` claim-gebunden pro Feld, nicht
// pauschal fürs ganze Fahrzeug. Fehlt ein Eintrag oder ist er "unknown", wird
// NICHTS erfunden. Label-Tabellen + `herkunftLabel` siehe ./kaufcheckEvidence.ts.

export function FahrzeugprofilKarte({
  fahrzeugkontext,
  webIdentitaet,
  vehicleIdentity,
}: {
  fahrzeugkontext?: Fahrzeugkontext | null
  webIdentitaet?: WebVehicleIdentity | null
  vehicleIdentity?: VehicleIdentity | null
}) {
  const felder: { label: string; value: string; herkunft?: string }[] = baueVehicleIdentityFelder(vehicleIdentity)

  if (!vehicleIdentity && fahrzeugkontext?.generation) felder.push({ label: 'Generation', value: fahrzeugkontext.generation })
  if (fahrzeugkontext?.segment) felder.push({ label: 'Segment', value: fahrzeugkontext.segment })
  if (fahrzeugkontext?.erkennung_generation) {
    felder.push({ label: 'Erkennungsmerkmale', value: fahrzeugkontext.erkennung_generation })
  }
  if (fahrzeugkontext?.facelift_merkmale) felder.push({ label: 'Facelift', value: fahrzeugkontext.facelift_merkmale })
  if (fahrzeugkontext?.vorgaenger) felder.push({ label: 'Vorgängermodell', value: fahrzeugkontext.vorgaenger })
  // RC1: Der km-Wert ist ein Richtwert aus der Datenbank. Rechnet der Hersteller
  // das Intervall fahrzeugabhängig (z. B. BMW Condition Based Service), wäre
  // "Ölwechsel-Intervall (Hersteller): 25.000 km" eine falsche starre Vorgabe.
  if (fahrzeugkontext?.wartung_system) {
    felder.push({ label: 'Service', value: `${fahrzeugkontext.wartung_system}: aktuelle Fälligkeit im Service-Menü des Fahrzeugs prüfen` })
  }
  if (fahrzeugkontext?.wartung_oel_km) {
    felder.push({
      label: 'Ölwechsel-Richtwert (Datenbank)',
      value: `${fahrzeugkontext.wartung_oel_km.toLocaleString('de-DE')} km${fahrzeugkontext.wartung_system ? ' (nur Orientierung)' : ''}`,
    })
  }
  if (fahrzeugkontext?.wartung_hu_intervall) {
    felder.push({ label: 'HU-Intervall', value: fahrzeugkontext.wartung_hu_intervall })
  }

  // DB-Miss, aber Web-Identität bestätigt (§12): reales Fahrzeug normal zeigen.
  if (felder.length === 0 && webIdentitaet?.belegt) {
    const titel = [webIdentitaet.marke, webIdentitaet.modell].filter(Boolean).join(' ')
    if (titel) felder.push({ label: 'Fahrzeug', value: titel })
    if (webIdentitaet.generation) felder.push({ label: 'Generation', value: webIdentitaet.generation })
    if (webIdentitaet.bauzeitraum_von) {
      const bis = webIdentitaet.bauzeitraum_bis ? `–${webIdentitaet.bauzeitraum_bis}` : ' – heute'
      felder.push({ label: 'Bauzeitraum', value: `${webIdentitaet.bauzeitraum_von}${bis}` })
    }
    if (webIdentitaet.motor) felder.push({ label: 'Motor', value: webIdentitaet.motor })
  }

  if (felder.length === 0) return null

  return (
    <div className="bg-white border border-[#e6e1da] rounded-2xl p-5 sm:p-6 shadow-[0_16px_36px_-24px_rgba(40,25,10,0.28)]">
      <p className="text-[11px] font-bold tracking-[0.22em] uppercase text-[#a49c92] mb-3">Zum Fahrzeug</p>
      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
        {felder.map((f) => (
          <div key={f.label} className="min-w-0">
            <dt className="text-[10px] font-medium uppercase tracking-wide text-gray-400">{f.label}</dt>
            <dd className="text-sm text-gray-800 mt-0.5 leading-relaxed">
              {f.value}
              {f.herkunft && <span className="ml-1.5 text-xs text-gray-400">· {f.herkunft}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

// ── Vier Prüflisten — Kernfeature (§6, §7, §8) ───────────────────────────────

// §7 Checkbox-State: KEINE Backend-Änderung. Solange keine stabile Check-ID
// vorliegt (frischer, noch nicht gespeicherter Check), lebt der Zustand rein in
// React-State — bleibt während der aktuellen Nutzung erhalten, geht aber beim
// Verlassen der Seite verloren (bewusst dokumentiert, siehe Abschlussbericht).
// Sobald eine ID eintrifft (Speichern abgeschlossen ODER gespeicherten Check
// geladen), wird ab da in localStorage persistiert — key pro Check, damit
// verschiedene Checks sich nicht überschreiben. Bereits während der Session
// angehakte Punkte gehen beim späten Eintreffen der ID NICHT verloren: sie
// werden unter der neuen ID nachträglich gespeichert statt überschrieben.
function useChecklistState(checkId: number | undefined) {
  const storageKey = checkId != null ? `vira_kaufcheck_checklist_${checkId}` : null

  const [checked, setChecked] = useState<Set<string>>(() => {
    if (!storageKey) return new Set()
    try {
      const raw = localStorage.getItem(storageKey)
      return raw ? new Set(JSON.parse(raw) as string[]) : new Set()
    } catch {
      return new Set()
    }
  })

  useEffect(() => {
    if (!storageKey) return
    try {
      const raw = localStorage.getItem(storageKey)
      if (raw) {
        setChecked(new Set(JSON.parse(raw) as string[]))
      } else {
        // Frischer Check: die ID kam erst nachträglich an. Bereits in dieser
        // Session angehakte Punkte nicht verwerfen, sondern jetzt persistieren.
        setChecked((prev) => {
          if (prev.size > 0) {
            try { localStorage.setItem(storageKey, JSON.stringify([...prev])) } catch { /* Speicher voll o.ä. — Session-State bleibt gültig */ }
          }
          return prev
        })
      }
    } catch { /* localStorage nicht verfügbar — Session-State bleibt gültig */ }
    // Nur bei ID-Wechsel neu einlesen, nicht bei jedem Render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey])

  function toggle(bereich: string, aktionId: string) {
    const key = `${bereich}:${aktionId}`
    setChecked((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      if (storageKey) {
        try { localStorage.setItem(storageKey, JSON.stringify([...next])) } catch { /* ignore */ }
      }
      return next
    })
  }

  return { checked, toggle }
}

// ── Einzel-Export je Prüfbereich (Print/PDF, §Checkliste-Export) ────────────
// Bewusst KEIN kombinierter Export: jeder Button druckt genau EINEN Bereich.
// Technik: React-Portal mit dem Print-Inhalt direkt an document.body gehängt,
// dann window.print(). So muss das bestehende, verschachtelte Bildschirm-Layout
// (Sidebar, andere Karten, Chat) für den Druck nicht "weggerechnet" werden —
// @media print blendet stattdessen einfach #root komplett aus und zeigt nur
// den Portal-Inhalt. Keine neue Library, kein serverseitiges Rendering.

type FahrzeugHeaderDaten = Pick<KaufCheckForm, 'marke' | 'modell' | 'motor' | 'baujahr' | 'kilometerstand'>

function useBereichPrint() {
  const [printing, setPrinting] = useState<string | null>(null)

  // Reset NACH dem Druckdialog (egal ob gedruckt, als PDF gespeichert oder
  // abgebrochen) — unabhängig vom Ausgang schließt afterprint zuverlässig.
  useEffect(() => {
    function onAfterPrint() { setPrinting(null) }
    window.addEventListener('afterprint', onAfterPrint)
    return () => window.removeEventListener('afterprint', onAfterPrint)
  }, [])

  useEffect(() => {
    if (!printing) {
      document.body.classList.remove('kc-printing')
      return
    }
    document.body.classList.add('kc-printing')
    window.print()
  }, [printing])

  return { printing, requestPrint: setPrinting }
}

function PrintChecklist({
  liste,
  fahrzeug,
  checked,
}: {
  liste: Pruefliste
  fahrzeug: FahrzeugHeaderDaten
  checked: Set<string>
}) {
  const punkte = [...(liste.fahrzeugspezifisch ?? []), ...(liste.basis ?? [])]
  const fahrzeugFelder: { label: string; value: string }[] = []
  if (fahrzeug.marke) fahrzeugFelder.push({ label: 'Marke', value: fahrzeug.marke })
  if (fahrzeug.modell) fahrzeugFelder.push({ label: 'Modell', value: fahrzeug.modell })
  if (fahrzeug.motor) fahrzeugFelder.push({ label: 'Motorisierung', value: fahrzeug.motor })
  if (fahrzeug.baujahr) fahrzeugFelder.push({ label: 'Baujahr', value: String(fahrzeug.baujahr) })
  if (fahrzeug.kilometerstand) {
    fahrzeugFelder.push({ label: 'Kilometerstand', value: `${fahrzeug.kilometerstand.toLocaleString('de-DE')} km` })
  }

  return (
    <div className="kc-print-portal">
      <div className="kc-print-page">
        <header className="kc-print-header">
          <p className="kc-print-brand">ENFAL · KaufCheck</p>
          <h1>{liste.export_title}</h1>
          {fahrzeugFelder.length > 0 && (
            <dl className="kc-print-vehicle">
              {fahrzeugFelder.map((f) => (
                <div key={f.label}>
                  <dt>{f.label}</dt>
                  <dd>{f.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </header>
        <ul className="kc-print-list">
          {punkte.map((a) => (
            <li key={a.id} className="kc-print-item">
              <input type="checkbox" checked={checked.has(`${liste.bereich}:${a.id}`)} readOnly aria-hidden="true" />
              <div>
                <p className="kc-print-item-title">{a.titel}</p>
                {a.aktion && <p className="kc-print-item-note" style={{ whiteSpace: 'pre-line' }}>{a.aktion}</p>}
                {a.hinweis && <p className="kc-print-item-hint">{a.hinweis}</p>}
              </div>
            </li>
          ))}
        </ul>
        <p className="kc-print-footer">Stand des KaufChecks zum Zeitpunkt des Exports.</p>
      </div>
    </div>
  )
}

function PrioritaetBadge({ prioritaet }: { prioritaet: string }) {
  const p = prioritaet.toLowerCase()
  if (p === 'kritisch') return <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-red-100 text-red-700">Kritisch</span>
  if (p === 'hoch') return <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-100 text-amber-700">Wichtig</span>
  if (p === 'mittel') return <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-gray-100 text-gray-600">Beachten</span>
  return null // "basis" — bewusst kein Badge, siehe Gruppen-Label darüber (§6: Basisliste nicht abwerten)
}

function PruefpunktItem({
  aktion,
  insights,
  checked,
  onToggle,
}: {
  aktion: Kaufaktion
  insights: Insight[] | undefined
  checked: boolean
  onToggle: () => void
}) {
  const evidenceInsights = insightsByIds(insights, aktion.evidence_ids)
  return (
    <li className="flex items-start gap-3 py-2.5">
      <input
        type="checkbox"
        checked={checked}
        onChange={onToggle}
        className="mt-0.5 shrink-0 w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-2 focus:ring-blue-200 cursor-pointer"
        aria-label={aktion.titel}
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`text-sm font-medium ${checked ? 'text-gray-400 line-through' : 'text-gray-800'}`}>
            {aktion.titel}
          </span>
          <PrioritaetBadge prioritaet={aktion.prioritaet} />
        </div>
        <p className={`mt-0.5 text-xs leading-relaxed whitespace-pre-line ${checked ? 'text-gray-300' : 'text-gray-600'}`}>
          {aktion.aktion}
        </p>
        {aktion.hinweis && (
          <p className="mt-1.5 inline-block text-[11px] text-amber-700 bg-amber-50/70 rounded px-2 py-1">
            {aktion.hinweis}
          </p>
        )}
        {aktion.kostenhinweis && (
          <p className="mt-1 text-[11px] text-gray-500">Kostenhinweis: {aktion.kostenhinweis}</p>
        )}
        {evidenceInsights.length > 0 && (
          <div className="mt-1.5">
            <EvidenceWhy label="Warum?" insights={evidenceInsights} />
          </div>
        )}
      </div>
    </li>
  )
}

const BEREICH_ICON: Record<string, React.ReactNode> = {
  besichtigung: <Search size={16} className="text-blue-600" />,
  probefahrt: <Car size={16} className="text-blue-600" />,
  verkaeuferfragen: <MessageCircle size={16} className="text-blue-600" />,
  dokumente: <FileText size={16} className="text-blue-600" />,
}

function PrueflisteCard({
  liste,
  insights,
  checked,
  onToggle,
  onExport,
}: {
  liste: Pruefliste
  insights: Insight[] | undefined
  checked: Set<string>
  onToggle: (bereich: string, aktionId: string) => void
  onExport: () => void
}) {
  const spezifisch = liste.fahrzeugspezifisch ?? []
  // KCR-08: Fahrzeugbezogene Punkte, die das Sechserlimit verdrängt (Rückrufe, Inseratangaben, Problemfragen),
  // liefert das Backend unverändert in `basis`, aber mit eigener Kategorie. Sie gehören sichtbar zum Fahrzeug,
  // nicht in die eingeklappten allgemeinen Prüfpunkte.
  const weitere = (liste.basis ?? []).filter((a) => a.kategorie && a.kategorie !== 'basis')
  const basis = (liste.basis ?? []).filter((a) => !a.kategorie || a.kategorie === 'basis')
  if (spezifisch.length === 0 && weitere.length === 0 && basis.length === 0) return null

  return (
    <section
      id={`kc-liste-${liste.bereich}`}
      tabIndex={-1}
      aria-labelledby={`kc-liste-${liste.bereich}-titel`}
      className="min-w-0 scroll-mt-4 bg-white border border-[#e6e1da] rounded-2xl p-5 shadow-[0_16px_36px_-24px_rgba(40,25,10,0.28)]"
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          {BEREICH_ICON[liste.bereich] ?? null}
          <h3 id={`kc-liste-${liste.bereich}-titel`} className="text-sm font-semibold text-gray-800">{liste.export_title}</h3>
        </div>
        <button
          type="button"
          onClick={onExport}
          className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors shrink-0"
          aria-label={`${liste.export_title} drucken oder als PDF speichern`}
          title="Drucken / als PDF speichern"
        >
          <Printer size={16} />
        </button>
      </div>

      {spezifisch.length > 0 && (
        <div className={basis.length > 0 || weitere.length > 0 ? 'mb-4' : ''}>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-blue-600 mb-0.5">
            Bei diesem Fahrzeug wichtig
          </p>
          <ul className="divide-y divide-gray-100">
            {spezifisch.map((a) => (
              <PruefpunktItem
                key={a.id}
                aktion={a}
                insights={insights}
                checked={checked.has(`${liste.bereich}:${a.id}`)}
                onToggle={() => onToggle(liste.bereich, a.id)}
              />
            ))}
          </ul>
        </div>
      )}

      {weitere.length > 0 && (
        <div className={basis.length > 0 ? 'mb-4' : ''}>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-blue-600 mb-0.5">
            Weitere Punkte zu diesem Fahrzeug
          </p>
          <ul className="divide-y divide-gray-100">
            {weitere.map((a) => (
              <PruefpunktItem
                key={a.id}
                aktion={a}
                insights={insights}
                checked={checked.has(`${liste.bereich}:${a.id}`)}
                onToggle={() => onToggle(liste.bereich, a.id)}
              />
            ))}
          </ul>
        </div>
      )}

      {spezifisch.length === 0 && weitere.length === 0 && (
        <p className="mb-2 text-xs text-gray-600">Keine eigenen Punkte zu diesem Fahrzeug.</p>
      )}

      {basis.length > 0 && (
        <details className="group border-t border-gray-100 pt-2">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded py-1 text-sm font-medium text-gray-700 hover:text-gray-900">
            <ChevronDown size={15} aria-hidden="true" className="shrink-0 -rotate-90 transition-transform group-open:rotate-0" />
            Allgemeine Prüfpunkte ({basis.length})
          </summary>
          <ul className="divide-y divide-gray-100">
            {basis.map((a) => (
              <PruefpunktItem
                key={a.id}
                aktion={a}
                insights={insights}
                checked={checked.has(`${liste.bereich}:${a.id}`)}
                onToggle={() => onToggle(liste.bereich, a.id)}
              />
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}

export function PruefplanBereich({
  kaufaktionen,
  insights,
  checkId,
  fahrzeug,
}: {
  kaufaktionen?: Kaufaktionen
  insights: Insight[] | undefined
  checkId?: number
  fahrzeug: FahrzeugHeaderDaten
}) {
  const { checked, toggle } = useChecklistState(checkId)
  const { printing, requestPrint } = useBereichPrint()
  if (!kaufaktionen) return null

  const listen = [
    kaufaktionen.verkaeuferfragen,
    kaufaktionen.dokumente,
    kaufaktionen.besichtigung,
    kaufaktionen.probefahrt,
  ].filter((l) => l && ((l.fahrzeugspezifisch?.length ?? 0) > 0 || (l.basis?.length ?? 0) > 0))

  if (listen.length === 0) return null

  // Der aktuell gedruckte Bereich — exakt derselbe `checked`-State wie auf dem
  // Bildschirm, kein erneutes Laden aus dem (u.U. veralteten) Backend-Stand.
  const druckListe = printing ? listen.find((l) => l.bereich === printing) : null

  return (
    <div className="space-y-2.5">
      <p className="text-[11px] font-bold tracking-[0.22em] uppercase text-[#a49c92]">Prüflisten</p>
      <div className="grid grid-cols-1 lg:grid-cols-2 items-start gap-3">
        {listen.map((l) => (
          <PrueflisteCard
            key={l.bereich}
            liste={l}
            insights={insights}
            checked={checked}
            onToggle={toggle}
            onExport={() => requestPrint(l.bereich)}
          />
        ))}
      </div>
      {druckListe && createPortal(
        <PrintChecklist liste={druckListe} fahrzeug={fahrzeug} checked={checked} />,
        document.body,
      )}
    </div>
  )
}

// ── Loading-Sequenz (§16) — KaufCheck-spezifisch, NICHT der geteilte
// DeepeningStatus aus ResultSummary.tsx (der bleibt für VerkaufsCheck
// unverändert, wo Marktpreis tatsächlich das Kernprodukt ist). ─────────────

const KAUF_LOADING_MESSAGES = [
  'Fahrzeug wird identifiziert …',
  'Motorisierung und technische Daten werden geprüft …',
  'Bekannte Schwachstellen werden ausgewertet …',
  'Rückrufe und Wartungshinweise werden geprüft …',
  'Besichtigungs- und Probefahrtplan wird erstellt …',
  'Marktinformationen werden geprüft, falls verfügbar …',
]

export function KaufLoadingStatus() {
  const [i, setI] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setI((n) => (n + 1) % KAUF_LOADING_MESSAGES.length), 2600)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="mt-6 flex items-center gap-2.5 text-sm text-gray-500" aria-live="polite">
      <Gauge size={15} className="shrink-0 animate-pulse text-gray-400" />
      <span className="transition-opacity">{KAUF_LOADING_MESSAGES[i]}</span>
    </div>
  )
}

/**
 * RC1: Kaufempfehlung und Preisbewertung sind zwei Dimensionen. Ohne belastbare
 * Marktbasis darf "KAUFEN NACH BESICHTIGUNG" nicht so wirken, als sei der
 * Angebotspreis damit bestätigt — die Zeile sagt das ausdrücklich.
 */
export function PreisDimensionZeile({ result }: { result: KaufCheckResult }) {
  const ohneMarkt = result.research_status === 'completed_no_market'
    || (result.preis_bewertung ?? 'unbekannt') === 'unbekannt'
  // N20: bei technik_datenluecke (graue N18-Box) steht hier KEINE "Technische Einschätzung":
  // zu Schwachstellen und Wartung liegt keine belegte Aussage vor. Die Preisgrenze bleibt sichtbar.
  const technikEingeschraenkt = istTechnikEingeschraenkt(result)
  return (
    <p className="mt-1.5 text-xs text-gray-600">
      {!technikEingeschraenkt && <>Technische Einschätzung · </>}
      {ohneMarkt
        ? <>Preis: <span className="font-medium">nicht bewertbar</span> (keine belastbare Marktpreisbasis)</>
        : <>Preis separat bewertet (siehe Marktpreis)</>}
    </p>
  )
}

/** RC1: "Warum diese Empfehlung?" — eigene Begründung, nicht die Risikoliste. */
export function EmpfehlungsGruende({ gruende }: { gruende: string[] }) {
  if (!gruende.length) return null
  return (
    <div className="rounded-xl border border-[#ece7e0] bg-white/70 px-4 py-3">
      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gray-500 mb-2">
        Warum diese Empfehlung?
      </p>
      <ul className="space-y-1.5 text-sm text-gray-700 list-disc pl-5">
        {gruende.map((g) => <li key={g}>{g}</li>)}
      </ul>
    </div>
  )
}
