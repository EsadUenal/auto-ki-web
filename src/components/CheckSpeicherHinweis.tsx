import { useState } from 'react'
import { AlertTriangle, Loader2 } from 'lucide-react'
import { apiLaufStatus, apiSaveCheck } from '../api/client'
import { SpeicherFehler, speicherHinweis } from '../api/historie'
import { laufHinweis, schrittNachStatus, statusText, type SpeicherZustand } from '../api/lauf'

/**
 * HIST-2A — Speicherzustand eines bezahlten Laufs, wenn der Server den Check NICHT
 * bestätigt gespeichert hat. Bietet nur sichere Schritte an:
 *  - "Im Verlauf speichern": POST /checks mit derselben Laufkennung. Der Server
 *    speichert idempotent (Unique-Index), aus SEINEM Ergebnis — Wiederholen ist sicher.
 *  - "Status prüfen": GET /checks/lauf/{id}. Startet nie eine neue Analyse.
 */
export default function CheckSpeicherHinweis({
  typ, laufId, zustand: start, titel, formular, ergebnis, onGespeichert, onCheckOeffnen, onSchliessen,
}: {
  typ: 'kauf' | 'verkauf'
  laufId: string
  zustand: SpeicherZustand
  titel: string
  formular: object
  /** Angezeigtes Ergebnis (bei "unklar" gibt es keins). Der Server nutzt sein eigenes. */
  ergebnis: object | null
  onGespeichert: (checkId: number) => void
  onCheckOeffnen: (checkId: number) => void
  onSchliessen: () => void
}) {
  const [zustand, setZustand] = useState<SpeicherZustand>(start)
  const [meldung, setMeldung] = useState<string | null>(null)
  const [arbeitet, setArbeitet] = useState(false)

  async function speichern() {
    setArbeitet(true)
    setMeldung(null)
    try {
      const gespeichert = await apiSaveCheck(typ, titel || (typ === 'kauf' ? 'KaufCheck' : 'VerkaufsCheck'),
        formular, ergebnis ?? {}, laufId)
      onGespeichert(gespeichert.id)
    } catch (e) {
      // Sicher wiederholbar: der Server legt zu dieser Kennung höchstens einen Check an.
      setMeldung(e instanceof SpeicherFehler && e.art === 'anmeldung'
        ? speicherHinweis('anmeldung', 'check')
        : 'Das Speichern hat gerade nicht geklappt. Du kannst es gefahrlos erneut versuchen, es entsteht kein doppelter Eintrag.')
    } finally {
      setArbeitet(false)
    }
  }

  async function statusPruefen() {
    setArbeitet(true)
    setMeldung(null)
    try {
      const abfrage = await apiLaufStatus(laufId)
      if (!abfrage.ok) {
        setMeldung(statusText(abfrage.fehler === 'nicht_gestartet' ? 'nicht_gestartet' : 'fehler'))
        return
      }
      const schritt = schrittNachStatus(abfrage.wert)
      if (schritt === 'oeffnen' && abfrage.wert.check_id != null) {
        onCheckOeffnen(abfrage.wert.check_id)
        return
      }
      if (schritt === 'speichern') {
        setZustand('ausstehend')
        return
      }
      setMeldung(statusText(schritt))
    } finally {
      setArbeitet(false)
    }
  }

  return (
    <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900">
      <div className="flex items-start gap-2">
        <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-1.5">
          <p>{laufHinweis(zustand)}</p>
          {meldung && <p className="font-medium">{meldung}</p>}
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-2 pl-5">
        {zustand === 'ausstehend' ? (
          <button type="button" onClick={speichern} disabled={arbeitet}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 font-medium text-amber-900 ring-1 ring-amber-300 hover:bg-amber-100 disabled:opacity-50">
            {arbeitet && <Loader2 size={12} className="animate-spin" />} Im Verlauf speichern
          </button>
        ) : (
          <button type="button" onClick={statusPruefen} disabled={arbeitet}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 font-medium text-amber-900 ring-1 ring-amber-300 hover:bg-amber-100 disabled:opacity-50">
            {arbeitet && <Loader2 size={12} className="animate-spin" />} Status prüfen
          </button>
        )}
        <button type="button" onClick={onSchliessen}
          className="rounded-lg px-2.5 py-1 font-medium text-amber-800 hover:bg-amber-100">
          Ausblenden
        </button>
      </div>
    </div>
  )
}
