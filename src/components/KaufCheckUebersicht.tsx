import {
  AlertOctagon, AlertTriangle, Info, FileText, Database, Globe, ShieldQuestion, CircleDashed,
  MessageCircle, Search, Car, ArrowRight, ChevronDown,
} from 'lucide-react'
import EvidenceWhy from './EvidenceWhy'
import { APPLICABILITY_CLS, applicabilityLabel } from './kaufcheckEvidence'
import { offenePunkte, GRUNDLAGE_LABEL, type Grundlage, type OffenerPunkt } from './kaufcheckOffenePunkte'
import type { Insight, Kaufaktionen } from '../types'

/** Übersicht des KaufCheck-Ergebnisses: offene Punkte und Sprünge in die Prüflisten. */

const KARTE = 'bg-white border border-[#e6e1da] rounded-2xl p-5 sm:p-6 shadow-[0_16px_36px_-24px_rgba(40,25,10,0.28)]'
const HAUPTPUNKTE = 5

const PRIORITAET = {
  kritisch: { text: 'Kritisch', cls: 'bg-red-100 text-red-800', Icon: AlertOctagon },
  hoch: { text: 'Wichtig', cls: 'bg-amber-100 text-amber-800', Icon: AlertTriangle },
  mittel: { text: 'Beachten', cls: 'bg-gray-100 text-gray-700', Icon: Info },
} as const

const GRUNDLAGE_ICON: Record<Grundlage, typeof FileText> = {
  inserat: FileText,
  inserat_datenbank: FileText,
  inserat_web: FileText,
  kba: ShieldQuestion,
  datenbank: Database,
  web: Globe,
  datenbank_web: Database,
  unklar: Info,
}

function PrioritaetZeichen({ prioritaet }: { prioritaet: string }) {
  const p = PRIORITAET[prioritaet.toLowerCase() as keyof typeof PRIORITAET] ?? PRIORITAET.mittel
  return (
    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-semibold ${p.cls}`}>
      <p.Icon size={11} aria-hidden="true" /> {p.text}
    </span>
  )
}

function BelegStatus({ punkt }: { punkt: OffenerPunkt }) {
  const Icon = GRUNDLAGE_ICON[punkt.grundlage]
  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-600">
      <span className="inline-flex items-center gap-1">
        <Icon size={12} aria-hidden="true" /> Grundlage: {GRUNDLAGE_LABEL[punkt.grundlage]}
      </span>
      <span className="inline-flex items-center gap-1">
        <CircleDashed size={12} aria-hidden="true" /> Am Fahrzeug nicht belegt
      </span>
    </p>
  )
}

function Punkt({ punkt }: { punkt: OffenerPunkt }) {
  const { aktion, insights } = punkt
  const rueckruf = insights.find((i) => i.kategorie === 'rueckruf')
  const betroffenheit = rueckruf ? applicabilityLabel(rueckruf) : null
  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-1.5">
        <PrioritaetZeichen prioritaet={aktion.prioritaet} />
        {betroffenheit && (
          <span className={`px-1.5 py-0.5 rounded text-[11px] font-medium ${APPLICABILITY_CLS[rueckruf!.applicability!.toLowerCase()] ?? 'bg-gray-100 text-gray-700'}`}>
            {betroffenheit}
          </span>
        )}
      </div>
      <h3 className="mt-1.5 text-[15px] font-semibold leading-snug text-gray-900">{aktion.titel}</h3>
      {/* Warnhinweise bleiben ohne Aufklappen sichtbar. */}
      {aktion.hinweis && <p className="mt-1 text-xs leading-relaxed text-amber-800">{aktion.hinweis}</p>}
      <BelegStatus punkt={punkt} />
      {(aktion.aktion || aktion.kostenhinweis) && (
        <details className="group mt-2">
          <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 rounded py-0.5 text-sm font-medium text-blue-700 hover:text-blue-900">
            <ChevronDown size={15} aria-hidden="true" className="-rotate-90 transition-transform group-open:rotate-0" />
            So klärst du das
          </summary>
          {aktion.aktion && (
            <p className="mt-1 text-sm leading-relaxed text-gray-700 whitespace-pre-line">{aktion.aktion}</p>
          )}
          {aktion.kostenhinweis && <p className="mt-1 text-xs text-gray-600">Kostenhinweis: {aktion.kostenhinweis}</p>}
        </details>
      )}
      {insights.length > 0 && (
        <div className="mt-2">
          <EvidenceWhy label="Belege anzeigen" insights={insights} />
        </div>
      )}
    </li>
  )
}

export function VorDemKaufKlaeren({
  kaufaktionen,
  insights,
}: {
  kaufaktionen?: Kaufaktionen
  insights: Insight[] | undefined
}) {
  const punkte = offenePunkte(kaufaktionen, insights)
  const haupt = punkte.slice(0, HAUPTPUNKTE)
  const weitere = punkte.slice(HAUPTPUNKTE)
  return (
    <section aria-labelledby="kc-klaeren-titel" className={KARTE}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="kc-klaeren-titel" className="text-lg font-bold tracking-[-0.01em] text-gray-900">Vor dem Kauf klären</h2>
        {punkte.length > 0 && (
          <p className="text-xs text-gray-600">{punkte.length} {punkte.length === 1 ? 'offener Punkt' : 'offene Punkte'} zu diesem Fahrzeug</p>
        )}
      </div>

      {punkte.length === 0 ? (
        <p className="mt-3 text-sm leading-relaxed text-gray-700">
          {kaufaktionen
            ? 'Zu diesem Fahrzeug liegen keine eigenen Punkte vor. Die allgemeinen Prüfpunkte stehen in den Prüflisten.'
            : 'Dieser Bericht enthält keine Prüflisten. Offene Punkte lassen sich daraus nicht ableiten.'}
        </p>
      ) : (
        <>
          <ol className="mt-3 divide-y divide-gray-100">
            {haupt.map((p) => <Punkt key={p.aktion.id} punkt={p} />)}
          </ol>
          {weitere.length > 0 && (
            <div className="mt-4 border-t border-gray-100 pt-3">
              <p className="text-xs font-semibold text-gray-700">Außerdem offen</p>
              <ul className="mt-1 space-y-1.5">
                {weitere.map((p) => (
                  <li key={p.aktion.id} className="text-sm leading-snug text-gray-700">
                    {p.aktion.titel}
                    <span className="text-xs text-gray-500"> · {GRUNDLAGE_LABEL[p.grundlage]}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="mt-4 rounded-lg bg-[#faf8f5] border border-[#eee7dd] px-3 py-2 text-xs leading-relaxed text-gray-700">
            Inseratangaben und Datenbankabgleich sind kein Nachweis am Fahrzeug. ENFAL liegen keine Rechnungen,
            Servicehefte oder FIN-Prüfungen vor. Diese Unterlagen selbst ansehen.
          </p>
        </>
      )}
    </section>
  )
}

const SPRUNGZIELE = [
  { bereich: 'verkaeuferfragen', label: 'Verkäuferfragen', Icon: MessageCircle },
  { bereich: 'dokumente', label: 'Unterlagen', Icon: FileText },
  { bereich: 'besichtigung', label: 'Besichtigung', Icon: Search },
  { bereich: 'probefahrt', label: 'Probefahrt', Icon: Car },
] as const

export function springeZuId(id: string) {
  const ziel = document.getElementById(id)
  if (!ziel) return
  const ruhig = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ziel.scrollIntoView({ behavior: ruhig ? 'auto' : 'smooth', block: 'start' })
  ziel.focus({ preventScroll: true })
}

export function PruefSpruenge({ kaufaktionen }: { kaufaktionen?: Kaufaktionen }) {
  if (!kaufaktionen) return null
  const ziele = SPRUNGZIELE.filter(({ bereich }) => {
    const l = kaufaktionen[bereich]
    return (l?.fahrzeugspezifisch?.length ?? 0) + (l?.basis?.length ?? 0) > 0
  })
  if (ziele.length === 0) return null
  return (
    <nav aria-label="Zu den Prüflisten" className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      {ziele.map(({ bereich, label, Icon }) => {
        // KCR-08: verdrängte fahrzeugbezogene Punkte (in `basis`, eigene Kategorie) zählen mit.
        const eigene = (kaufaktionen[bereich].fahrzeugspezifisch?.length ?? 0)
          + (kaufaktionen[bereich].basis ?? []).filter((a) => a.kategorie && a.kategorie !== 'basis').length
        return (
          <button
            key={bereich}
            type="button"
            onClick={() => springeZuId(`kc-liste-${bereich}`)}
            className="flex min-w-0 flex-col items-start gap-1 rounded-xl border border-[#e6e1da] bg-white px-3 py-3 text-left transition-colors hover:border-blue-300"
          >
            <span className="flex w-full items-center justify-between gap-1 text-blue-600">
              <Icon size={16} aria-hidden="true" />
              <ArrowRight size={13} aria-hidden="true" />
            </span>
            <span className="text-sm font-semibold leading-tight text-gray-900 [overflow-wrap:anywhere]">{label}</span>
            <span className="text-xs text-gray-600">
              {eigene > 0 ? `${eigene} zum Fahrzeug` : 'nur allgemeine'}
            </span>
          </button>
        )
      })}
    </nav>
  )
}
