import { Link } from 'react-router-dom'
import { Check } from 'lucide-react'
import { useInView, useReducedMotion } from './motion'
import { PRICING_ROUTE } from './links'
import { FOKUS_RING } from './styles'

/**
 * ENFAL Plus als kompakte, dunkle Fläche direkt unter der Preisübersicht.
 *
 * WARUM OHNE ZAHLEN
 * -----------------
 * Preis und Kontingente von Plus stehen vollständig in der Preisübersicht
 * direkt darüber. Die frühere Fassung wiederholte beides hier noch einmal
 * (großer Preis, vier Ringe mit denselben Zahlen). Das las sich doppelt und
 * verlängerte die Seite (Entscheidung 7 vom 22.12.2026). Dieser Abschnitt sagt
 * jetzt nur noch, was die Übersicht nicht sagt: für wen Plus gedacht ist und
 * welche Regeln gelten.
 *
 * Keine Verbrauchsanzeige, keine Nutzungsdaten: niemand ist auf dieser Seite
 * eingeloggt, ein Verbrauchsstand wäre erfunden.
 */

const REGELN = [
  'Monatlich kündbar, keine Mindestlaufzeit.',
  'Die monatlichen Kontingente sammeln sich nicht an. Nicht genutzte Plus-Checks verfallen zum Monatsende.',
  'Einzeln gekaufte Checks behältst du dauerhaft, auch nach dem Ende von Plus.',
]

export default function PlusStage() {
  const reduziert = useReducedMotion()
  const [ref, sichtbar] = useInView<HTMLDivElement>({ schwelle: 0.25 })
  const einblenden = (verzoegerung: number) => (reduziert ? undefined : {
    opacity: sichtbar ? 1 : 0,
    transform: sichtbar ? 'none' : 'translateY(20px)',
    transitionDelay: `${verzoegerung}ms`,
  })

  return (
    <section
      ref={ref}
      id="plus"
      aria-labelledby="plus-titel"
      data-plus-stage
      data-dark-section=""
      className="relative overflow-hidden bg-[#111014]"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 top-0 h-[28rem] w-[28rem] rounded-full"
        style={{ background: 'radial-gradient(circle, rgba(249,115,22,0.18) 0%, transparent 70%)' }}
      />

      <div className="relative mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.1fr] lg:items-center lg:gap-16">
          <div className="transition-all duration-700 ease-out" style={einblenden(0)}>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-orange-400">
              Für regelmäßige Nutzung
            </p>
            <h2 id="plus-titel" className="mt-3 text-3xl font-bold tracking-[-0.04em] text-white sm:text-4xl">
              ENFAL Plus
            </h2>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-white/60">
              Für alle, die vor dem Kauf mehrere Fahrzeuge prüfen. Plus bündelt die Kontingente
              aus der Preisübersicht in einem festen Monatsbetrag statt einer Reihe von Einzelkäufen.
            </p>
            <Link
              to={PRICING_ROUTE}
              className={`mt-7 inline-flex items-center justify-center rounded-xl bg-orange-500 px-7 py-3.5 text-[15px] font-semibold text-white shadow-[0_16px_36px_-14px_rgba(249,115,22,0.8)] transition-colors hover:bg-orange-400 ${FOKUS_RING}`}
            >
              ENFAL Plus starten
            </Link>
          </div>

          <ul
            className="space-y-3 rounded-3xl border border-white/10 bg-white/[0.03] p-6 transition-all duration-700 ease-out sm:p-7"
            style={einblenden(120)}
          >
            {REGELN.map((r) => (
              <li key={r} className="flex items-start gap-3 text-sm leading-relaxed text-white/75">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-orange-500/15 text-orange-400">
                  <Check size={14} aria-hidden="true" />
                </span>
                <span>{r}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
