import { AlertTriangle } from 'lucide-react'

/**
 * HIST-1 — ruhiger Hinweis für Lade- und Speicherzustände des Verlaufs.
 * Bewusst KEIN Analysefehler: Die Anzeige darunter bleibt gültig.
 * `onWiederholen` nur für Laden anbieten; Speichern wird nie blind wiederholt.
 */
export default function HistorieHinweis({
  text, onWiederholen, onSchliessen, kompakt = false,
}: {
  text: string
  onWiederholen?: () => void
  onSchliessen?: () => void
  kompakt?: boolean
}) {
  return (
    <div
      role="status"
      className={`rounded-xl border border-amber-200 bg-amber-50 text-amber-900 ${kompakt ? 'px-3 py-2 text-[11px]' : 'px-4 py-3 text-xs'} leading-relaxed`}
    >
      <div className="flex items-start gap-2">
        <AlertTriangle size={kompakt ? 12 : 14} className="mt-0.5 shrink-0" aria-hidden="true" />
        <p className="min-w-0 flex-1">{text}</p>
      </div>
      {(onWiederholen || onSchliessen) && (
        <div className="mt-2 flex flex-wrap gap-2 pl-5">
          {onWiederholen && (
            <button type="button" onClick={onWiederholen}
              className="rounded-lg bg-white px-2.5 py-1 font-medium text-amber-900 ring-1 ring-amber-300 hover:bg-amber-100">
              Erneut laden
            </button>
          )}
          {onSchliessen && (
            <button type="button" onClick={onSchliessen}
              className="rounded-lg px-2.5 py-1 font-medium text-amber-800 hover:bg-amber-100">
              Verstanden
            </button>
          )}
        </div>
      )}
    </div>
  )
}
