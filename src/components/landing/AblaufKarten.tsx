import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { reveal, useInView, useReducedMotion } from './motion'
import { PanelEntscheiden, PanelFinden, PanelPruefen, PanelVerstehen } from './StoryPanels'
import { AUTOFINDER_ROUTE, AUTOKOSTEN_ROUTE, KAUFCHECK_ROUTE, REGISTER_ROUTE } from './links'
import { FOKUS_RING } from './styles'
import { PREIS } from '../angebot'

/**
 * „So funktioniert ENFAL" als vier kompakte Karten.
 *
 * WARUM KEINE SCROLL-STORY MEHR
 * -----------------------------
 * Die frühere Fassung war eine klebende Bühne über rund 300 vh: der Text
 * wechselte, während die Seite scheinbar stehen blieb. Viele lasen das als
 * Hängen oder Ruckeln, und die Seite wurde unnötig lang (Entscheidung 7 vom
 * 22.12.2026). Jetzt scrollt die Seite natürlich durch: nichts klebt, nichts
 * hält an, es gibt keine Scrollstrecke und keinen Sprung.
 *
 * Die vier Produktvorschauen bleiben, aber verkleinert in der Karte. Sie werden
 * auf eine feste Grundbreite gerendert und per `transform: scale` in die
 * Kartenbreite eingepasst, damit sie wie ein Ausschnitt der echten Oberfläche
 * aussehen statt wie eine zusammengequetschte. Sie sind reine Anschauung
 * (`aria-hidden`); die Aussage steht als Fließtext in der Karte.
 *
 * Der KaufCheck ist das zentrale Produkt und wird deshalb als einzige Karte
 * hervorgehoben.
 */

/** Breite, auf die eine Vorschau gerendert wird, bevor sie eingepasst wird. */
const VORSCHAU_BREITE = 520

type PanelKomponente = typeof PanelFinden

const KARTEN: {
  id: string; schritt: string; produkt: string; titel: string; text: string
  cta: { label: string; to: string }; Panel: PanelKomponente; dunkel: boolean; hervor: boolean
}[] = [
  {
    id: 'finden', schritt: 'Finden', produkt: 'AutoFinder',
    titel: 'Das passende Modell finden',
    text: 'Du nennst Budget, Nutzung und was dir wichtig ist. ENFAL schlägt passende Baureihen '
      + 'und Motoren vor und begründet jeden Vorschlag.',
    cta: { label: 'AutoFinder öffnen', to: AUTOFINDER_ROUTE },
    Panel: PanelFinden, dunkel: false, hervor: false,
  },
  {
    id: 'verstehen', schritt: 'Verstehen', produkt: 'Autokosten',
    titel: 'Die laufenden Kosten kennen',
    text: 'Kraftstoff, Versicherung, Steuer, Wartung und Wertverlust in einer nachvollziehbaren '
      + 'Rechnung mit deinen eigenen Annahmen.',
    cta: { label: 'Autokosten berechnen', to: AUTOKOSTEN_ROUTE },
    Panel: PanelVerstehen, dunkel: false, hervor: false,
  },
  {
    id: 'pruefen', schritt: 'Prüfen', produkt: 'KaufCheck',
    titel: 'Das konkrete Fahrzeug prüfen',
    text: 'Motor und Variante, bekannte Schwachstellen der Baureihe, Wartung, Rückrufe und wie '
      + `belastbar die Datenlage ist. Für ${PREIS.kaufcheck} einmalig.`,
    cta: { label: 'KaufCheck starten', to: KAUFCHECK_ROUTE },
    Panel: PanelPruefen, dunkel: true, hervor: true,
  },
  {
    id: 'entscheiden', schritt: 'Entscheiden', produkt: 'Ergebnis',
    titel: 'Mit allen Informationen entscheiden',
    text: 'Passung, laufende Kosten, bekannte Risiken und Datenlage stehen an einer Stelle. '
      + 'Die Entscheidung bleibt deine.',
    cta: { label: 'Kostenlos starten', to: REGISTER_ROUTE },
    Panel: PanelEntscheiden, dunkel: true, hervor: false,
  },
]

/** Verkleinerte, nicht bedienbare Produktvorschau. */
function Vorschau({ Panel, dunkel, aktiv, reduziert }:
  { Panel: PanelKomponente; dunkel: boolean; aktiv: boolean; reduziert: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const [skala, setSkala] = useState(0.5)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const messen = () => {
      const breite = el.clientWidth - 24          // abzüglich p-3 links und rechts
      if (breite > 0) setSkala(Math.min(1, breite / VORSCHAU_BREITE))
    }
    messen()
    if (typeof ResizeObserver === 'undefined') return
    const beobachter = new ResizeObserver(messen)
    beobachter.observe(el)
    return () => beobachter.disconnect()
  }, [])

  const grund = dunkel ? '#111014' : '#f6f2ec'
  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-ablauf-vorschau
      className="relative h-32 min-w-0 overflow-hidden rounded-xl p-3 sm:h-40 lg:h-44"
      style={{ backgroundColor: grund }}
    >
      <div
        className="pointer-events-none origin-top-left select-none"
        style={{ width: VORSCHAU_BREITE, transform: `scale(${skala})` }}
      >
        <Panel aktiv={aktiv} reduziert={reduziert} />
      </div>
      {/* Weicher Abschluss nach unten statt einer harten Schnittkante. */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-12"
        style={{ background: `linear-gradient(to bottom, transparent, ${grund})` }}
      />
    </div>
  )
}

export default function AblaufKarten() {
  const reduziert = useReducedMotion()
  const [ref, sichtbar] = useInView<HTMLDivElement>({ schwelle: 0.1 })

  return (
    <section id="ablauf" aria-labelledby="ablauf-titel" className="border-y border-[#ece7e0] bg-[#fbf9f6]">
      <div ref={ref} className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="max-w-2xl">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-orange-500">So funktioniert ENFAL</p>
          <h2 id="ablauf-titel" className="mt-3 text-3xl font-bold leading-[1.12] tracking-[-0.035em] text-gray-900 sm:text-4xl">
            Finden, verstehen, prüfen, entscheiden
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-gray-600">
            Die Werkzeuge greifen ineinander. Ein gefundenes Fahrzeug wandert ohne Abtippen in den KaufCheck.
          </p>
        </div>

        {/* min-w-0 an Listeneintrag, Karte und Vorschau: sonst setzt die 520 px breite
            Vorschau die Mindestbreite der Rasterspalte, und die Karte ragt aus dem Telefon. */}
        <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Ablauf in vier Schritten">
          {KARTEN.map((k, i) => {
            const r = reveal(sichtbar, reduziert, i * 80)
            return (
              <li key={k.id} className={`min-w-0 ${r.className}`} style={r.style}>
                <article
                  data-ablauf-karte={k.id}
                  className={`flex h-full min-w-0 flex-col rounded-2xl border bg-white p-3 ${
                    k.hervor
                      ? 'border-orange-300 shadow-[0_24px_50px_-30px_rgba(249,115,22,0.55)] ring-1 ring-orange-200'
                      : 'border-[#e6ded2] shadow-[0_16px_36px_-28px_rgba(40,25,10,0.35)]'
                  }`}
                >
                  <Vorschau Panel={k.Panel} dunkel={k.dunkel} aktiv={sichtbar} reduziert={reduziert} />
                  <div className="flex flex-1 flex-col px-2 pb-2 pt-4">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-orange-500 text-[11px] font-bold text-white">
                        {i + 1}
                      </span>
                      <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-orange-600">
                        {k.schritt} <span className="text-gray-400">· {k.produkt}</span>
                      </p>
                    </div>
                    <h3 className="mt-3 text-lg font-bold leading-snug tracking-tight text-gray-900">{k.titel}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-gray-600">{k.text}</p>
                    <div className="mt-auto pt-4">
                      <Link
                        to={k.cta.to}
                        className={`inline-flex items-center gap-1.5 rounded text-sm font-semibold text-orange-600 hover:text-orange-700 ${FOKUS_RING}`}
                      >
                        {k.cta.label}
                        <ArrowRight size={14} aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </article>
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}
