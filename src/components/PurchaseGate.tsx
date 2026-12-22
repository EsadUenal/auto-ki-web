import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Lock, Loader2 } from 'lucide-react'
import { apiKaufeCheck, apiKaufePlus, apiPaymentStatus } from '../api/client'
import type { CheckProdukt } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { PREIS } from './angebot'

/**
 * Kauf-Gate für einen einzelnen Check.
 *
 * GRUNDREGEL
 * ----------
 * Diese Komponente schaltet NICHTS frei. Sie zeigt nur an, was der Server
 * sagt, und schickt den Nutzer zum serverseitig erzeugten Stripe-Checkout.
 * Weder die Success-URL noch ein Query-Parameter noch irgendein lokaler Zustand
 * erzeugt eine Berechtigung — die entsteht ausschliesslich serverseitig nach
 * einem verifizierten Zahlungsereignis.
 *
 * NACH DER RÜCKKEHR VON STRIPE
 * ----------------------------
 * `?payment=success` bedeutet nur „der Kunde ist zurück", nicht „bezahlt".
 * Deshalb wird der Kontingentstand beim Server nachgefragt und kurz gepollt,
 * solange der Webhook noch unterwegs sein kann. Kommt in dieser Zeit nichts an,
 * endet die Anzeige in einem verständlichen Zustand — nicht in einem
 * endlosen Spinner.
 */

export const PRODUKT_INFO: Record<CheckProdukt, { titel: string; preis: string; route: string }> = {
  kaufcheck:     { titel: 'KaufCheck',     preis: PREIS.kaufcheck, route: '/kaufcheck' },
  verkaufscheck: { titel: 'VerkaufsCheck', preis: PREIS.verkaufscheck, route: '/verkaufscheck' },
}

/** Wie lange nach der Rückkehr auf den Webhook gewartet wird. */
const BESTAETIGUNG_TIMEOUT_MS = 20_000
const BESTAETIGUNG_INTERVALL_MS = 2_000

type Bestaetigung = 'inaktiv' | 'laeuft' | 'freigeschaltet' | 'zeitueberschreitung' | 'abgebrochen'

/**
 * Liest die verfügbaren Berechtigungen für ein Produkt aus dem Server-Status.
 * MAX-Abo zählt als unbegrenzt; das generische Alt-Kontingent gilt weiterhin
 * für beide Check-Arten.
 */
function verfuegbar(status: Awaited<ReturnType<typeof apiPaymentStatus>>, produkt: CheckProdukt): boolean {
  if (!status) return false
  if (status.unbegrenzt || status.abo_typ === 'max') return true
  const typisiert = produkt === 'kaufcheck'
    ? status.kaufchecks_verbleibend ?? 0
    : status.verkaufschecks_verbleibend ?? 0
  return typisiert > 0 || (status.checks_verbleibend ?? 0) > 0
}

/**
 * Verarbeitet die Rückkehr von Stripe für eine Check-Seite.
 * Gibt den Bestätigungszustand zurück; der Aufrufer rendert daraus die UI.
 */
export function usePaymentReturn(produkt: CheckProdukt, onFreigeschaltet: () => void) {
  const [zustand, setZustand] = useState<Bestaetigung>('inaktiv')
  const [start, setStart] = useState(0)
  const gestartet = useRef(false)

  // 1) Auslöser: den Rückkehr-Parameter EINMAL auswerten und sofort aus der URL
  //    entfernen. Dieser Effekt besitzt bewusst keinen Timer.
  useEffect(() => {
    if (gestartet.current) return
    gestartet.current = true

    const params = new URLSearchParams(window.location.search)
    const payment = params.get('payment')
    if (payment !== 'success' && payment !== 'cancelled') return

    // Der Parameter ist kein Zahlungsnachweis und soll beim Neuladen oder Teilen
    // der URL nichts erneut auslösen.
    window.history.replaceState({}, '', PRODUKT_INFO[produkt].route)

    if (payment === 'cancelled') {
      setZustand('abgebrochen')
      return
    }
    setStart(Date.now())
    setZustand('laeuft')
  }, [produkt])

  // 2) Timer: laeuft nur, solange bestaetigt wird. Bewusst ein EIGENER Effekt —
  //    React räumt ihn beim Unmount auf und stellt ihn danach wieder her.
  //    Läge das Pollen im Auslöser-Effekt oben (der per Ref nur einmal laufen
  //    darf), würde dessen Cleanup die Schleife abräumen, ohne dass sie je
  //    wieder startet: der Nutzer sähe dann dauerhaft "Zahlung wird bestätigt"
  //    und nie den Zeitüberschreitungs-Hinweis.
  useEffect(() => {
    if (zustand !== 'laeuft') return
    let aktiv = true

    const pruefe = async () => {
      if (!aktiv) return
      try {
        const status = await apiPaymentStatus()
        if (!aktiv) return
        if (verfuegbar(status, produkt)) {
          setZustand('freigeschaltet')
          onFreigeschaltet()
          return
        }
      } catch {
        // Netzwerk-Aussetzer: weiter versuchen, bis das Zeitfenster endet.
      }
      if (!aktiv) return
      if (Date.now() - start >= BESTAETIGUNG_TIMEOUT_MS) {
        setZustand('zeitueberschreitung')
        return
      }
      timer = window.setTimeout(pruefe, BESTAETIGUNG_INTERVALL_MS)
    }

    let timer = window.setTimeout(pruefe, 0)
    return () => { aktiv = false; window.clearTimeout(timer) }
  }, [zustand, start, produkt, onFreigeschaltet])

  return zustand
}

export function PaymentReturnHinweis({ zustand }: { zustand: Bestaetigung }) {
  if (zustand === 'inaktiv' || zustand === 'freigeschaltet') return null

  if (zustand === 'laeuft') {
    return (
      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex items-center gap-3">
        <Loader2 size={18} className="text-blue-600 animate-spin shrink-0" />
        <p className="text-sm text-blue-800">Zahlung wird bestätigt …</p>
      </div>
    )
  }

  if (zustand === 'abgebrochen') {
    return (
      <div className="bg-gray-50 border border-gray-200 rounded-xl p-4">
        <p className="text-sm text-gray-700">
          Die Zahlung wurde abgebrochen. Es wurde nichts berechnet und nichts freigeschaltet.
        </p>
      </div>
    )
  }

  return (
    <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
      <p className="text-sm text-amber-800">
        Deine Zahlung wird noch verarbeitet. Das dauert normalerweise nur wenige Sekunden.
        Lade die Seite gleich neu. Sobald die Zahlung bestätigt ist, kannst du den Check starten.
      </p>
    </div>
  )
}

/**
 * Pflicht-Zustimmungen vor einem digitalen Kauf. Identisch fuer Einzelcheck und
 * Abo — das Backend erzwingt beide unabhaengig vom Frontend.
 */
export function Zustimmungen({
  agb, setAgb, widerruf, setWiderruf, farbe = 'amber',
}: {
  agb: boolean; setAgb: (v: boolean) => void
  widerruf: boolean; setWiderruf: (v: boolean) => void
  farbe?: 'amber' | 'orange'
}) {
  const text = farbe === 'orange' ? 'text-gray-500' : 'text-amber-800'
  const box = farbe === 'orange' ? 'accent-orange-600' : 'accent-amber-700'
  return (
    <div className="space-y-2.5 mb-4">
      <label className="flex items-start gap-2.5 cursor-pointer select-none">
        <input type="checkbox" checked={agb} onChange={(e) => setAgb(e.target.checked)}
          className={`mt-0.5 shrink-0 w-4 h-4 ${box}`} />
        <span className={`text-xs ${text} leading-relaxed`}>
          Ich akzeptiere die <Link to="/agb" className="underline">AGB</Link>
          {' '}und die <Link to="/datenschutz" className="underline">Datenschutzerklärung</Link>.
        </span>
      </label>
      <label className="flex items-start gap-2.5 cursor-pointer select-none">
        <input type="checkbox" checked={widerruf} onChange={(e) => setWiderruf(e.target.checked)}
          className={`mt-0.5 shrink-0 w-4 h-4 ${box}`} />
        <span className={`text-xs ${text} leading-relaxed`}>
          Ich stimme ausdrücklich zu, dass vor Ablauf der Widerrufsfrist mit der Ausführung
          begonnen wird. Mir ist bekannt, dass ich dadurch mein{' '}
          <Link to="/widerruf" className="underline">Widerrufsrecht</Link> verliere.
        </span>
      </label>
    </div>
  )
}

/**
 * Abschluss von ENFAL Plus. Sendet nur den Produktschluessel; Preis und
 * Intervall bestimmt der Server.
 */
export function PlusCheckout({ onAbbrechen }: { onAbbrechen?: () => void }) {
  const [agb, setAgb] = useState(false)
  const [widerruf, setWiderruf] = useState(false)
  const [laedt, setLaedt] = useState(false)
  const [fehler, setFehler] = useState<string | null>(null)

  const starten = useCallback(async () => {
    if (!agb || !widerruf || laedt) return
    setLaedt(true); setFehler(null)
    try {
      const { url } = await apiKaufePlus(agb, widerruf)
      window.location.href = url
    } catch (e) {
      setFehler(e instanceof Error ? e.message : 'Der Abschluss konnte nicht gestartet werden.')
      setLaedt(false)
    }
  }, [agb, widerruf, laedt])

  return (
    <div className="rounded-2xl border border-orange-200 bg-orange-50/50 p-5 mt-4">
      <p className="font-semibold text-gray-900 mb-1">ENFAL Plus abschließen</p>
      <p className="text-sm text-gray-600 mb-4">
        {PREIS.plus} pro Monat, monatlich kündbar. Die Verlängerung erfolgt automatisch,
        bis du kündigst.
      </p>
      <Zustimmungen agb={agb} setAgb={setAgb} widerruf={widerruf} setWiderruf={setWiderruf} farbe="orange" />
      {fehler && (
        <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-3">{fehler}</p>
      )}
      <div className="flex gap-2 flex-wrap">
        <button type="button" onClick={starten} disabled={!agb || !widerruf || laedt}
          className="px-5 py-2.5 rounded-xl text-sm font-semibold text-white disabled:opacity-40 transition-all hover:opacity-90 flex items-center gap-2"
          style={{ background: 'linear-gradient(180deg, #fb923c 0%, #f97316 100%)' }}>
          {laedt && <Loader2 size={15} className="animate-spin" />}
          Weiter zur Zahlung
        </button>
        {onAbbrechen && (
          <button type="button" onClick={onAbbrechen}
            className="px-4 py-2.5 rounded-xl text-sm text-gray-600 hover:bg-gray-100 transition-colors">
            Abbrechen
          </button>
        )}
      </div>
    </div>
  )
}

export default function PurchaseGate({
  produkt,
  onSchliessen,
}: {
  produkt: CheckProdukt
  onSchliessen?: () => void
}) {
  const { user } = useAuth()
  const info = PRODUKT_INFO[produkt]
  const [agbChecked, setAgbChecked] = useState(false)
  const [widerrufChecked, setWiderrufChecked] = useState(false)
  const [laedt, setLaedt] = useState(false)
  const [fehler, setFehler] = useState<string | null>(null)

  const kaufen = useCallback(async () => {
    if (!agbChecked || !widerrufChecked || laedt) return
    setLaedt(true)
    setFehler(null)
    try {
      const { url } = await apiKaufeCheck(produkt, agbChecked, widerrufChecked)
      window.location.href = url
    } catch (e) {
      setFehler(e instanceof Error ? e.message : 'Der Kauf konnte nicht gestartet werden.')
      setLaedt(false)
    }
  }, [agbChecked, widerrufChecked, laedt, produkt])

  if (!user) return null

  return (
    <div className="bg-amber-50 border border-amber-200 rounded-xl p-5">
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-lg bg-amber-100 flex items-center justify-center shrink-0">
          <Lock size={18} className="text-amber-600" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-amber-900 mb-1">
            {info.titel} freischalten
          </p>
          <p className="text-sm text-amber-700 mb-4">
            Für diesen {info.titel} ist noch keine Berechtigung vorhanden.
            Du zahlst <strong>{info.preis} einmalig</strong> für genau einen {info.titel}.
            Kein Abo, keine automatische Verlängerung.
          </p>

          <div className="space-y-2.5 mb-4">
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input type="checkbox" checked={agbChecked} onChange={(e) => setAgbChecked(e.target.checked)}
                className="mt-0.5 shrink-0 w-4 h-4 accent-amber-700" />
              <span className="text-xs text-amber-800 leading-relaxed">
                Ich akzeptiere die <Link to="/agb" className="underline">AGB</Link>
                {' '}und die <Link to="/datenschutz" className="underline">Datenschutzerklärung</Link>.
              </span>
            </label>
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input type="checkbox" checked={widerrufChecked} onChange={(e) => setWiderrufChecked(e.target.checked)}
                className="mt-0.5 shrink-0 w-4 h-4 accent-amber-700" />
              <span className="text-xs text-amber-800 leading-relaxed">
                Ich stimme ausdrücklich zu, dass vor Ablauf der Widerrufsfrist mit der Ausführung
                begonnen wird. Mir ist bekannt, dass ich dadurch mein{' '}
                <Link to="/widerruf" className="underline">Widerrufsrecht</Link> verliere.
              </span>
            </label>
          </div>

          {fehler && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-3">
              {fehler}
            </p>
          )}

          <div className="flex gap-2 flex-wrap">
            <button
              type="button"
              onClick={kaufen}
              disabled={!agbChecked || !widerrufChecked || laedt}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
            >
              {laedt && <Loader2 size={15} className="animate-spin" />}
              {info.titel} für {info.preis} freischalten
            </button>
            {onSchliessen && (
              <button
                type="button"
                onClick={onSchliessen}
                className="px-4 py-2 bg-amber-100 hover:bg-amber-200 text-amber-800 rounded-lg text-sm transition-colors"
              >
                Schließen
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
