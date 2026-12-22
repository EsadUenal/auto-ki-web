import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight, Calculator, Check, ChevronDown, Database, Layers, MessageSquare,
  Minus, Search, ShieldCheck, Sparkles, TrendingUp,
} from 'lucide-react'
import LandingHeader from './LandingHeader'
import LandingFooter from './LandingFooter'
import HeroDemo from './HeroDemo'
import AblaufKarten from './AblaufKarten'
import PlusStage from './PlusStage'
import { reveal, useInView, useReducedMotion } from './motion'
import { SHOWCASE_FAHRZEUG } from './showcase'
import {
  AUTOFINDER_ROUTE, AUTOKOSTEN_ROUTE, CHAT_ROUTE, KAUFCHECK_ROUTE,
  PRICING_ROUTE, REGISTER_ROUTE, VERKAUFSCHECK_ROUTE,
} from './links'
import { FOKUS_RING } from './styles'
import { KONTINGENT, PREIS } from '../angebot'

/**
 * ENFAL Landingpage.
 *
 * Reihenfolge: Hero → Produkte (KaufCheck hervorgehoben) → Preise → Plus →
 * So funktioniert ENFAL (vier Karten) → Warum ENFAL → FAQ → Abschluss.
 * Die Seite scrollt durchgehend natürlich: kein klebender Abschnitt, keine
 * Scrollstrecke, die den Nutzer festhält (Entscheidung 7 vom 22.12.2026).
 *
 * WAS HIER NICHT STEHEN DARF
 * --------------------------
 * Keine Nutzerzahlen, keine Genauigkeitsquoten, keine Testimonials, keine
 * Marktführerschaft, keine Garantien. Nichts davon liesse sich belegen — und
 * eine Marketingseite, die mehr verspricht als die Software hält, beschädigt
 * genau das Vertrauen, das dieses Produkt verkauft.
 *
 * Selbstbewusst ist nicht dasselbe wie laut: die Texte sagen, was ENFAL kann,
 * ohne sich dafür zu entschuldigen und ohne zu übertreiben.
 *
 * Alle Zahlen (Preise, Kontingente) entsprechen dem eingefrorenen Pricing V1
 * und werden von landing.test.ts gegen genau diese Werte geprüft.
 *
 * Keine fremden Fahrzeugbilder, keine Provider-Aufrufe: die Produktvorschauen
 * bestehen aus echten Oberflächen mit lokalen Showcase-Daten (showcase.ts).
 */

// Titel, Beschreibung, Canonical und Structured Data der Startseite kommen
// zentral aus src/seo/seo.ts (Prerender + RouteSeo).

// ── Bausteine ───────────────────────────────────────────────────────────────

function Abschnitt({ id, className = '', children }:
  { id?: string; className?: string; children: React.ReactNode }) {
  return (
    <section id={id} className={`mx-auto max-w-6xl px-4 sm:px-6 py-20 sm:py-24 ${className}`}>
      {children}
    </section>
  )
}

/** Blendet seinen Inhalt beim Hereinscrollen ein. */
function Reveal({ verzoegerung = 0, className = '', children }:
  { verzoegerung?: number; className?: string; children: React.ReactNode }) {
  const reduziert = useReducedMotion()
  const [ref, sichtbar] = useInView<HTMLDivElement>({ schwelle: 0.15 })
  const r = reveal(sichtbar, reduziert, verzoegerung)
  return (
    <div ref={ref} className={`${r.className} ${className}`} style={r.style} data-reveal>
      {children}
    </div>
  )
}

function Ueberschrift({ eyebrow, titel, text, hell = false }:
  { eyebrow: string; titel: string; text?: string; hell?: boolean }) {
  return (
    <div className="max-w-2xl">
      <p className={`text-[11px] font-bold uppercase tracking-[0.2em] ${hell ? 'text-orange-400' : 'text-orange-500'}`}>
        {eyebrow}
      </p>
      <h2 className={`mt-3 text-3xl sm:text-4xl font-bold leading-[1.12] tracking-[-0.035em] ${hell ? 'text-white' : 'text-gray-900'}`}>
        {titel}
      </h2>
      {text && (
        <p className={`mt-4 text-[15px] leading-relaxed ${hell ? 'text-white/55' : 'text-gray-600'}`}>
          {text}
        </p>
      )}
    </div>
  )
}

function Merkmal({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5 text-sm leading-relaxed text-gray-600">
      <Check size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-orange-500" />
      <span>{children}</span>
    </li>
  )
}

function PrimaerCTA({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <Link to={to}
      className={`inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 px-6 py-3.5 text-[15px] font-semibold text-white shadow-[0_14px_28px_-12px_rgba(249,115,22,0.6)] transition-all hover:bg-orange-600 hover:shadow-[0_16px_32px_-10px_rgba(249,115,22,0.65)] ${FOKUS_RING}`}>
      {children}
    </Link>
  )
}

function SekundaerCTA({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <Link to={to}
      className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[#e0d9cf] bg-white px-6 py-3.5 text-[15px] font-semibold text-gray-700 transition-colors hover:border-[#d3cabd] hover:bg-[#faf8f5] ${FOKUS_RING}`}>
      {children}
    </Link>
  )
}

// ── FAQ ─────────────────────────────────────────────────────────────────────

const FAQ = [
  {
    frage: 'Ist ENFAL kostenlos?',
    antwort: 'Der Einstieg ist kostenlos. Ohne Konto kannst du eine AutoFinder-Demo-Suche pro Tag '
      + `machen. Mit einem kostenlosen Konto bekommst du ${KONTINGENT.autofinderFree} AutoFinder-Suchen und ${KONTINGENT.chatFree} KI-Chat-Nachrichten `
      + 'pro Monat, der Autokosten-Rechner ist unbegrenzt nutzbar. Kauf- und VerkaufsCheck sind '
      + 'kostenpflichtig.',
  },
  {
    frage: 'Kann ich den AutoFinder ohne Konto testen?',
    antwort: 'Ja. Eine vollständige Suche pro Tag läuft ohne Registrierung. Danach brauchst du ein '
      + 'kostenloses Konto. Deine bereits genutzte Demo wird dabei nicht angerechnet: du startest mit '
      + `vollen ${KONTINGENT.autofinderFree} Suchen im Monat.`,
  },
  {
    frage: 'Muss ich ein Abo abschließen?',
    antwort: 'Nein. Kauf- und VerkaufsCheck kannst du einzeln kaufen, ohne Abo. ENFAL Plus lohnt sich '
      + 'erst, wenn du regelmäßig mehrere Fahrzeuge prüfst.',
  },
  {
    frage: 'Was enthält ein KaufCheck?',
    antwort: 'Eine strukturierte Fahrzeuganalyse mit Ergebnisübersicht: Baureihe und Motor, bekannte '
      + 'Schwachstellen der Baureihe, konkrete kaufrelevante Hinweise sowie eine Einordnung, wie belastbar '
      + 'die zugrunde liegende Datenlage ist.',
  },
  {
    frage: 'Verfallen einzeln gekaufte Checks?',
    antwort: 'Nein. Einzeln gekaufte Kauf- und VerkaufsChecks bleiben dauerhaft in deinem Konto, auch '
      + 'wenn du später ENFAL Plus abschließt, kündigst oder Plus ausläuft. Nur die monatlichen '
      + 'Plus-Kontingente verfallen zum Monatsende.',
  },
  {
    frage: 'Kann ich ENFAL Plus monatlich kündigen?',
    antwort: 'Ja, es gibt keine Mindestlaufzeit. Nach der Kündigung läuft Plus bis zum Ende des bereits '
      + 'bezahlten Monats weiter, danach wird nichts mehr abgebucht.',
  },
]

function FaqEintrag({ frage, antwort }: { frage: string; antwort: string }) {
  const [offen, setOffen] = useState(false)
  return (
    <div className="border-b border-[#ece7e0]">
      <h3>
        <button type="button" onClick={() => setOffen((o) => !o)} aria-expanded={offen}
          className={`flex w-full items-center justify-between gap-4 py-5 text-left ${FOKUS_RING}`}>
          <span className="text-[15px] font-semibold text-gray-900">{frage}</span>
          {offen
            ? <Minus size={18} aria-hidden="true" className="shrink-0 text-orange-500" />
            : <ChevronDown size={18} aria-hidden="true" className="shrink-0 text-gray-400" />}
        </button>
      </h3>
      {/* Antwort immer im DOM (auch im Prerender-HTML für Crawler), nur per
          `hidden` ein-/ausgeblendet — sichtbar identisch zum bisherigen Verhalten. */}
      <p hidden={!offen} className="-mt-1 pb-5 pr-8 text-sm leading-relaxed text-gray-600">{antwort}</p>
    </div>
  )
}

// ── Seite ───────────────────────────────────────────────────────────────────

export default function LandingView() {
  // WICHTIG: Der Wurzel-Container traegt bewusst KEIN `overflow-x-hidden`.
  // `overflow-x: hidden` zwingt `overflow-y` auf `auto` — der Container wird
  // dadurch zum eigenen Scroll-Kontext, und der klebende Seitenkopf haengte
  // dann an ihm statt am Fenster. Die dekorativen Lichtflaechen werden
  // stattdessen von ihren eigenen Sektionen beschnitten, die bereits
  // `overflow-hidden` tragen.
  const reduziert = useReducedMotion()
  const k = SHOWCASE_FAHRZEUG

  return (
    <div className="min-h-full bg-white">
      <LandingHeader />

      <main>
        {/* ── Hero ─────────────────────────────────────────────────────── */}
        <div className="relative overflow-hidden border-b border-[#ece7e0] bg-[#fbf9f6]">
          {/* Tiefenebenen: Raster, Lichtfläche, weicher Verlauf nach unten */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.5]"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(40,25,10,0.045) 1px, transparent 1px),'
                + 'linear-gradient(to bottom, rgba(40,25,10,0.045) 1px, transparent 1px)',
              backgroundSize: '58px 58px',
              maskImage: 'radial-gradient(ellipse 80% 60% at 50% 40%, #000 40%, transparent 100%)',
              WebkitMaskImage: 'radial-gradient(ellipse 80% 60% at 50% 40%, #000 40%, transparent 100%)',
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-40 -top-52 h-[44rem] w-[44rem] rounded-full"
            style={{ background: 'radial-gradient(circle, rgba(249,115,22,0.16) 0%, transparent 68%)' }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-52 -bottom-20 h-[32rem] w-[32rem] rounded-full"
            style={{ background: 'radial-gradient(circle, rgba(120,140,200,0.10) 0%, transparent 70%)' }}
          />
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-b from-transparent to-white" />

          <div className="relative mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-20 lg:py-24">
            <div className="grid items-center gap-12 lg:grid-cols-[1fr_1.08fr] lg:gap-14">
              <div
                className="transition-all duration-700 ease-out"
                style={reduziert ? undefined : { animation: 'none' }}
              >
                <span className="inline-flex items-center gap-2 rounded-full border border-[#e6ded2] bg-white/80 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-gray-500 backdrop-blur-sm">
                  <Sparkles size={13} aria-hidden="true" className="text-orange-500" />
                  Finden · Verstehen · Prüfen · Entscheiden
                </span>

                <h1 className="mt-6 text-[2.3rem] leading-[1.06] sm:text-[3.4rem] sm:leading-[1.04] font-bold tracking-[-0.045em] text-gray-900">
                  Gebrauchtwagen finden, prüfen und verkaufen.{' '}
                  <span className="text-orange-500">Mit Daten statt Bauchgefühl.</span>
                </h1>

                <p className="mt-6 max-w-xl text-base sm:text-lg leading-relaxed text-gray-600">
                  Der KaufCheck prüft ein konkretes Fahrzeug, bevor du kaufst. Der AutoFinder
                  schlägt passende Modelle vor, der VerkaufsCheck bereitet deinen Verkauf vor.
                </p>

                <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <PrimaerCTA to={REGISTER_ROUTE}>Kostenlos starten</PrimaerCTA>
                  <SekundaerCTA to={AUTOFINDER_ROUTE}>
                    <Search size={16} aria-hidden="true" />
                    AutoFinder ausprobieren
                  </SekundaerCTA>
                </div>

                <p className="mt-4 text-[13px] text-gray-500">
                  1 Suche kostenlos testen, ganz ohne Konto.{' '}
                  <a href="#preise" className={`rounded font-semibold text-gray-700 underline underline-offset-2 hover:text-gray-900 ${FOKUS_RING}`}>
                    Preise ansehen
                  </a>
                </p>
              </div>

              <div className="lg:pl-2">
                <HeroDemo />
              </div>
            </div>
          </div>
        </div>

        {/* ── Drei Werkzeuge, drei Fragen ──────────────────────────────── */}
        <Abschnitt id="produkte" className="!pb-12 sm:!pb-16">
          <Reveal>
            <Ueberschrift
              eyebrow="Was ENFAL macht"
              titel="Drei Werkzeuge für drei Fragen"
              text="Jedes Werkzeug beantwortet eine eigene Frage. Starten kannst du kostenlos; bezahlt wird nur ein Check."
            />
          </Reveal>

          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {[
              {
                icon: <Search size={20} aria-hidden="true" />, farbe: 'text-orange-600 bg-orange-50',
                frage: 'Welches Auto passt zu mir?', titel: 'AutoFinder', to: AUTOFINDER_ROUTE, cta: 'AutoFinder öffnen',
                text: 'Beschreibe Budget, Nutzung und was dir wichtig ist. ENFAL schlägt passende Baureihen vor und begründet jeden Vorschlag.',
                preis: 'Kostenlos', zusatz: '',
                punkte: [`${KONTINGENT.autofinderDemoProTag} Demo-Suche pro Tag ohne Konto`, `${KONTINGENT.autofinderFree} Suchen pro Monat mit kostenlosem Konto`],
              },
              {
                icon: <ShieldCheck size={20} aria-hidden="true" />, farbe: 'text-gray-800 bg-[#f4f0ea]',
                frage: 'Taugt dieses Fahrzeug?', titel: 'KaufCheck', to: KAUFCHECK_ROUTE, cta: 'KaufCheck starten',
                text: 'Prüft ein konkretes Inserat: Motor und Variante, bekannte Schwachstellen der Baureihe, Wartung, Rückrufe und wie belastbar die Datenlage ist.',
                preis: PREIS.kaufcheck, zusatz: 'einmalig pro Check',
                punkte: ['Fragen an den Verkäufer und Prüfpunkte für die Besichtigung', 'Mit Konto, Guthaben verfällt nicht'],
                hervor: true,
              },
              {
                icon: <TrendingUp size={20} aria-hidden="true" />, farbe: 'text-blue-600 bg-blue-50',
                frage: 'Wie verkaufe ich gut?', titel: 'VerkaufsCheck', to: VERKAUFSCHECK_ROUTE, cta: 'VerkaufsCheck starten',
                text: 'Bereitet deinen Verkauf vor: was Käufer wissen wollen, welche Unterlagen helfen und wie du dein Fahrzeug beschreibst.',
                preis: PREIS.verkaufscheck, zusatz: 'einmalig pro Check',
                punkte: ['Grobe KI-Preisschätzung, keine externen Vergleichsinserate', 'Mit Konto, Guthaben verfällt nicht'],
              },
            ].map((w, i) => (
              // Der KaufCheck ist das zentrale Produkt: hervorgehoben und mobil zuerst.
              <Reveal key={w.titel} verzoegerung={i * 90} className={w.hervor ? 'order-first md:order-none' : ''}>
                <article
                  data-produkt-karte={w.titel}
                  className={`flex h-full flex-col rounded-2xl border bg-white p-6 ${
                    w.hervor
                      ? 'border-orange-300 shadow-[0_24px_50px_-30px_rgba(249,115,22,0.55)] ring-1 ring-orange-200'
                      : 'border-[#e6ded2] shadow-[0_16px_36px_-28px_rgba(40,25,10,0.35)]'
                  }`}
                >
                  {w.hervor && (
                    <span className="mb-3 inline-block self-start rounded-full bg-orange-500 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                      Kernstück von ENFAL
                    </span>
                  )}
                  <div className="flex items-center gap-3">
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${w.farbe}`}>{w.icon}</span>
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-gray-500">{w.frage}</p>
                  </div>
                  <h3 className="mt-4 text-xl font-bold tracking-tight text-gray-900">{w.titel}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-gray-600">{w.text}</p>
                  <ul className="mt-4 space-y-2">
                    {w.punkte.map((p) => <Merkmal key={p}>{p}</Merkmal>)}
                  </ul>
                  <div className="mt-auto pt-6">
                    <div className="flex flex-wrap items-end gap-2">
                      <span className="text-2xl font-bold tracking-[-0.03em] text-gray-900">{w.preis}</span>
                      {w.zusatz && <span className="pb-0.5 text-xs font-medium text-gray-500">{w.zusatz}</span>}
                    </div>
                    <Link to={w.to}
                      className={`mt-4 inline-flex items-center gap-1.5 rounded text-sm font-semibold text-orange-600 hover:text-orange-700 ${FOKUS_RING}`}>
                      {w.cta}
                      <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              </Reveal>
            ))}
          </div>

          {/* Außerdem kostenlos: kompakt, damit die drei Hauptfragen vorn bleiben. */}
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {[
              {
                icon: <Calculator size={18} aria-hidden="true" />, titel: 'Autokosten-Rechner', to: AUTOKOSTEN_ROUTE, cta: 'Autokosten berechnen',
                text: 'Kraftstoff, Versicherung, Steuer, Wartung und Wertverlust in einer nachvollziehbaren Rechnung.',
                punkte: ['Unbegrenzt kostenlos', 'Ohne Konto nutzbar'],
              },
              {
                icon: <MessageSquare size={18} aria-hidden="true" />, titel: 'KI-Chat', to: CHAT_ROUTE, cta: 'Chat öffnen',
                text: 'Fragen zu Modellen, Motoren, Wartung oder einem konkreten Inserat, mit Bezug auf deine Fahrzeugdaten.',
                punkte: [`${KONTINGENT.chatFree} Nachrichten pro Monat im kostenlosen Konto`, `${KONTINGENT.chatPlus} Nachrichten pro Monat mit ENFAL Plus`],
              },
            ].map((w) => (
              <article key={w.titel} className="flex flex-col gap-3 rounded-2xl border border-[#ece7e0] bg-[#fbf9f6] p-5 sm:flex-row sm:items-start">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-gray-700">{w.icon}</span>
                <div className="min-w-0 flex-1">
                  <h3 className="text-base font-bold text-gray-900">{w.titel} <span className="ml-1 text-xs font-semibold text-emerald-700">kostenlos</span></h3>
                  <p className="mt-1 text-sm leading-relaxed text-gray-600">{w.text}</p>
                  <p className="mt-2 text-xs text-gray-500">{w.punkte.join(' · ')}</p>
                  <Link to={w.to} className={`mt-3 inline-flex items-center gap-1.5 rounded text-sm font-semibold text-orange-600 hover:text-orange-700 ${FOKUS_RING}`}>
                    {w.cta}
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </Abschnitt>

        {/* ── Preise ───────────────────────────────────────────────────── */}
        <div className="border-y border-[#ece7e0] bg-[#faf8f5]">
          <Abschnitt id="preise">
            <Reveal>
              <Ueberschrift
                eyebrow="Preise"
                titel="Bezahlen nur, wenn du es brauchst"
                text="Kostenlos starten, einzelne Checks kaufen oder monatlich mehr bekommen."
              />
            </Reveal>

            <div className="mt-12 grid gap-4 lg:grid-cols-[1fr_1fr_1fr_1.25fr] lg:items-end">
              {[
                { titel: 'ENFAL Free', preis: PREIS.free, zusatz: 'dauerhaft kostenlos',
                  punkte: [`${KONTINGENT.autofinderFree} AutoFinder-Suchen / Monat`, `${KONTINGENT.chatFree} KI-Chat-Nachrichten / Monat`, 'Autokosten unbegrenzt'] },
                { titel: 'KaufCheck', preis: PREIS.kaufcheck, zusatz: 'einmalig',
                  punkte: ['1 KaufCheck', 'Guthaben verfällt nicht'] },
                { titel: 'VerkaufsCheck', preis: PREIS.verkaufscheck, zusatz: 'einmalig',
                  punkte: ['1 VerkaufsCheck', 'Guthaben verfällt nicht'] },
                { titel: 'ENFAL Plus', preis: PREIS.plus, zusatz: 'pro Monat', hervor: true,
                  punkte: [`${KONTINGENT.plusKaufchecks} KaufChecks / Monat`, `${KONTINGENT.plusVerkaufschecks} VerkaufsCheck / Monat`, `${KONTINGENT.autofinderPlus} AutoFinder-Suchen / Monat`, `${KONTINGENT.chatPlus} KI-Chat-Nachrichten / Monat`] },
              ].map((p, i) => (
                <Reveal key={p.titel} verzoegerung={i * 80}>
                  <div className={`h-full rounded-2xl border bg-white p-6 ${
                    p.hervor
                      ? 'border-orange-300 shadow-[0_24px_50px_-30px_rgba(249,115,22,0.5)] ring-1 ring-orange-200'
                      : 'border-[#e6e1da]'
                  }`}>
                    {p.hervor && (
                      <span className="mb-3 inline-block rounded-full bg-orange-500 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                        Für mehrere Fahrzeuge
                      </span>
                    )}
                    <p className="text-sm font-semibold text-gray-500">{p.titel}</p>
                    <p className={`mt-2 font-bold tracking-[-0.035em] text-gray-900 ${p.hervor ? 'text-4xl' : 'text-3xl'}`}>
                      {p.preis}
                    </p>
                    <p className="mt-0.5 text-xs text-gray-500">{p.zusatz}</p>
                    <ul className="mt-5 space-y-2">
                      {p.punkte.map((x) => (
                        <li key={x} className="flex items-start gap-2 text-[13px] leading-relaxed text-gray-600">
                          <Check size={14} aria-hidden="true" className="mt-0.5 shrink-0 text-orange-500" />
                          {x}
                        </li>
                      ))}
                    </ul>
                  </div>
                </Reveal>
              ))}
            </div>

            <div className="mt-10">
              <SekundaerCTA to={PRICING_ROUTE}>Alle Preise ansehen</SekundaerCTA>
            </div>
          </Abschnitt>
        </div>

        {/* ── ENFAL Plus: direkt unter den Preisen, ohne die Zahlen zu wiederholen ── */}
        <PlusStage />

        {/* ── So funktioniert ENFAL: vier kompakte Karten ───────────────── */}
        <AblaufKarten />

        {/* ── Warum ENFAL: drei Prinzipien ──────────────────────────────── */}
        <Abschnitt>
          <Reveal>
            <Ueberschrift
              eyebrow="Warum ENFAL"
              titel="Drei Dinge, die den Unterschied machen"
            />
          </Reveal>

          <div className="mt-10 grid gap-8 md:grid-cols-3">
            {[
              {
                nr: '01', icon: <Database size={20} aria-hidden="true" />,
                titel: 'Struktur statt Datenchaos',
                text: 'Baureihen, Generationen und Motorvarianten liegen als gepflegte Datenbasis vor, '
                  + 'nicht als Suchergebnis. Deshalb weiß ENFAL, dass ein 118i etwas anderes ist als ein '
                  + '120i, und behandelt ihn auch so.',
                beleg: `${k.marke} ${k.modell} ${k.generation} · ${k.motor} · ${k.leistung_ps} PS`,
              },
              {
                nr: '02', icon: <ShieldCheck size={20} aria-hidden="true" />,
                titel: 'Transparente Datenqualität',
                text: 'Jede Analyse sagt dazu, worauf sie beruht. Wo die Grundlage für eine belastbare '
                  + 'Aussage nicht reicht, steht das da. Eine Zahl, die gut aussieht und nichts wert ist, hilft niemandem.',
                beleg: 'Datenlage hoch · Quellen ausgewiesen',
              },
              {
                nr: '03', icon: <Layers size={20} aria-hidden="true" />,
                titel: 'Vom Finden bis zum Prüfen',
                text: 'Suchen, rechnen, prüfen und nachfragen greifen ineinander. Das gefundene Fahrzeug '
                  + 'wandert ohne Abtippen in den KaufCheck.',
                beleg: 'AutoFinder → KaufCheck',
              },
            ].map((p, i) => (
              <Reveal key={p.nr} verzoegerung={i * 90}>
                <article className="h-full border-t border-[#e6ded2] pt-6">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl font-bold leading-none tracking-[-0.05em] text-[#d9d0c3]">{p.nr}</span>
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#f4f0ea] text-gray-700">{p.icon}</span>
                  </div>
                  <h3 className="mt-4 text-lg font-bold tracking-[-0.02em] text-gray-900">{p.titel}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-gray-600">{p.text}</p>
                  <p className="mt-3 inline-block rounded-lg bg-[#f4f0ea] px-2.5 py-1 font-mono text-[11px] text-gray-500">
                    {p.beleg}
                  </p>
                </article>
              </Reveal>
            ))}
          </div>
        </Abschnitt>

        {/* ── FAQ ──────────────────────────────────────────────────────── */}
        <Abschnitt id="faq">
          <div className="grid gap-10 lg:grid-cols-[0.8fr_1.6fr] lg:gap-16">
            <Reveal>
              <Ueberschrift eyebrow="FAQ" titel="Häufige Fragen" />
              <p className="mt-5 text-sm leading-relaxed text-gray-500">
                Noch etwas offen? Schreib uns. Die Antwort landet in dieser Liste, wenn sie
                mehr Leute betrifft.
              </p>
            </Reveal>
            <Reveal verzoegerung={100}>
              <div className="border-t border-[#ece7e0]">
                {FAQ.map((f) => <FaqEintrag key={f.frage} {...f} />)}
              </div>
            </Reveal>
          </div>
        </Abschnitt>

        {/* ── Abschluss ────────────────────────────────────────────────── */}
        <div className="relative overflow-hidden bg-[#111014]" data-final-cta data-dark-section="">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-0 h-[36rem] w-[52rem] -translate-x-1/2 -translate-y-1/3 rounded-full"
            style={{ background: 'radial-gradient(circle, rgba(249,115,22,0.22) 0%, transparent 66%)' }}
          />
          <Abschnitt className="relative text-center">
            <Reveal>
              <h2 className="mx-auto max-w-3xl text-3xl sm:text-5xl font-bold leading-[1.1] tracking-[-0.04em] text-white">
                Dein nächstes Auto beginnt mit einer besseren Entscheidung.
              </h2>
              <p className="mx-auto mt-6 max-w-xl text-[15px] leading-relaxed text-white/55">
                Starte kostenlos. Ohne Zahlungsdaten und ohne Abo.
              </p>
              <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Link to={REGISTER_ROUTE}
                  className={`inline-flex items-center justify-center rounded-xl bg-orange-500 px-8 py-4 text-[15px] font-semibold text-white shadow-[0_18px_40px_-14px_rgba(249,115,22,0.85)] transition-colors hover:bg-orange-400 ${FOKUS_RING}`}>
                  Kostenlos starten
                </Link>
                <Link to={PRICING_ROUTE}
                  className={`inline-flex items-center justify-center rounded-xl border border-white/15 px-8 py-4 text-[15px] font-semibold text-white/85 transition-colors hover:bg-white/[0.06] ${FOKUS_RING}`}>
                  Preise ansehen
                </Link>
              </div>
            </Reveal>
          </Abschnitt>
        </div>
      </main>

      <LandingFooter />
    </div>
  )
}
