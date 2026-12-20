import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Loader2, SlidersHorizontal, Car, Clock, RotateCcw, Check, ChevronRight } from 'lucide-react'
import { apiAutoFinder, MonatslimitFehler } from '../../api/client'
import {
  EMPTY_FORM,
  KAROSSERIE_OPTIONS,
  KRAFTSTOFF_OPTIONS,
  GETRIEBE_OPTIONS,
  ANTRIEB_OPTIONS,
  NUTZUNG_OPTIONS,
  PRIO_OPTIONS,
  buildPayload,
  validateForm,
  hatKriterium,
  LEERE_SUCHE_HINWEIS,
  coverageState,
  humanError,
  ladeSuchen,
  speichereSuche,
  loescheSuchen,
  takeSucheRestore,
  setzeAktiveSuche,
  setReturnTo,
  HISTORY_EVENT,
  RESTORE_EVENT,
  MAX_CARDS,
  type AutoFinderForm,
  type AutoFinderResponse,
  type GespeicherteSuche,
} from './logic'
import ResultCard from './ResultCard'
import SchnellErfassung from '../eingabe/SchnellErfassung'
import { AUTOFINDER_FELDER, autofinderUebernehmen } from '../eingabe/formularFelder'

type MultiKey = 'karosserie' | 'kraftstoff' | 'getriebe' | 'antrieb'

const PROGRESS_STEPS = [
  'Passende Fahrzeuge werden gefiltert …',
  'Motorvarianten werden verglichen …',
  'Stärken und mögliche Nachteile werden geprüft …',
  'Preisorientierung wird eingeordnet …',
]

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        'text-sm font-medium rounded-full px-3.5 py-1.5 border transition-all duration-150 ' +
        (active
          ? 'bg-orange-500 border-orange-500 text-white shadow-[0_8px_16px_-8px_rgba(249,115,22,0.6)]'
          : 'bg-white border-[#e6e1da] text-gray-600 hover:border-orange-300 hover:text-gray-900 hover:bg-orange-50/50')
      }
      aria-pressed={active}
    >
      {children}
    </button>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-gray-500 mb-1">{label}</span>
      {children}
    </label>
  )
}

const inputCls =
  'w-full rounded-lg border border-[#e6e1da] bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-300/50 focus:border-orange-300 transition-colors'

function GroupTitle({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <h2 className="text-[11px] font-bold tracking-[0.2em] uppercase text-gray-500 flex items-center gap-2">
      <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-orange-500/10 text-orange-600 text-[10px] font-bold">{n}</span>
      {children}
    </h2>
  )
}

export default function AutoFinderView() {
  const navigate = useNavigate()
  const [form, setForm] = useState<AutoFinderForm>(EMPTY_FORM)
  const [showMore, setShowMore] = useState(false)
  const [loading, setLoading] = useState(false)
  const [progressStep, setProgressStep] = useState(0)
  const [error, setError] = useState<string | null>(null)
  // Getrennt vom Fehlertext: nur bei einem erreichten Kontingent ist eine
  // Plus-CTA sinnvoll — bei einem Serverfehler waere sie irrefuehrend.
  const [limitErreicht, setLimitErreicht] = useState(false)
  // Verbrauchte anonyme Demo ist ein EIGENER Zustand: der richtige naechste
  // Schritt ist die kostenlose Anmeldung (das Free-Kontingent liegt noch
  // vollstaendig vor dem Nutzer), nicht ein Blick auf ein kostenpflichtiges
  // Abo. Welcher Fall vorliegt, entscheidet der Server.
  const [anmeldenHilft, setAnmeldenHilft] = useState(false)
  const [limitHinweis, setLimitHinweis] = useState('')
  const [resp, setResp] = useState<AutoFinderResponse | null>(null)
  const [historie, setHistorie] = useState<GespeicherteSuche[]>([])
  const [showHistorie, setShowHistorie] = useState(false)
  const [restauriert, setRestauriert] = useState(false)   // Ergebnisse aus dem Verlauf, nicht frisch gesucht
  const progressTimer = useRef<ReturnType<typeof setInterval> | null>(null)
  const restoreHandled = useRef(false)

  // Historie einlesen + auf Änderungen (auch aus der Sidebar) reagieren.
  useEffect(() => {
    const refresh = () => setHistorie(ladeSuchen())
    refresh()
    window.addEventListener(HISTORY_EVENT, refresh)
    return () => window.removeEventListener(HISTORY_EVENT, refresh)
  }, [])
  useEffect(() => () => { if (progressTimer.current) clearInterval(progressTimer.current) }, [])
  // Beim Verlassen der Seite ist keine gespeicherte Suche mehr offen — sonst
  // behielte die Sidebar die Markierung auf einem Eintrag, den niemand sieht.
  useEffect(() => () => setzeAktiveSuche(null), [])

  // §Punkt 6 / BUG 2: kommt der Nutzer über einen Sidebar-/Panel-Klick auf eine
  // gespeicherte Suche, Filter wiederherstellen und — falls vorhanden — die
  // gespeicherten Ergebnisse SOFORT zeigen (kein neuer Gemini-Call).
  // Funktioniert beim ersten Mount UND wenn die Seite schon offen ist
  // (navigate('/autofinder') auf sich selbst remountet nicht -> RESTORE_EVENT).
  useEffect(() => {
    const handleRestore = () => {
      const s = takeSucheRestore()
      if (!s) return
      setzeAktiveSuche(s.id)
      setForm(s.form)
      setShowHistorie(false)
      setError(null)
    setLimitErreicht(false)
      if (s.response) {
        setResp(s.response)
        setRestauriert(true)
        // Gespeicherte Suchen tragen keine Bilddaten mehr — sofort rendern,
        // NULL Netzwerk-/Provider-Calls beim Wiederherstellen.
        setTimeout(() => document.getElementById('af-results')?.scrollIntoView({ behavior: 'smooth' }), 120)
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' })
        void runSearch(s.form)
      }
    }
    if (!restoreHandled.current) {
      restoreHandled.current = true
      handleRestore()
    }
    window.addEventListener(RESTORE_EVENT, handleRestore)
    return () => window.removeEventListener(RESTORE_EVENT, handleRestore)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function set<K extends keyof AutoFinderForm>(key: K, value: AutoFinderForm[K]) {
    setForm((f) => ({ ...f, [key]: value }))
  }
  function toggleMulti(key: MultiKey, value: string) {
    setForm((f) => {
      const cur = f[key]
      return { ...f, [key]: cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value] }
    })
  }

  function startProgress() {
    setProgressStep(0)
    if (progressTimer.current) clearInterval(progressTimer.current)
    progressTimer.current = setInterval(() => {
      // bis Schritt 4 automatisch weiterlaufen; Schritt 5 (Bilder) ist real.
      setProgressStep((s) => (s < PROGRESS_STEPS.length - 1 ? s + 1 : s))
    }, 3500)
  }
  function stopProgress() {
    if (progressTimer.current) { clearInterval(progressTimer.current); progressTimer.current = null }
  }

  async function runSearch(f: AutoFinderForm) {
    const vErr = validateForm(f)
    if (vErr) { setError(vErr); return }
    setLoading(true)
    setError(null)
    setResp(null)
    setRestauriert(false)
    setzeAktiveSuche(null)
    startProgress()
    try {
      const r = await apiAutoFinder(buildPayload(f))

      // Kein Bild-Schritt mehr: die finale Liste steht mit der Antwort fest
      // (Candidate Integrity + Fit + Budget + Enrichment). Bilder haben keinen
      // Einfluss mehr auf die Auswahl — es wird nichts nachgeladen, nichts
      // ersetzt und kein Kandidat wegen eines fehlenden Bildes entfernt.
      stopProgress()
      setResp(r)
      const gespeichert = speichereSuche(f, r)
      setHistorie(gespeichert)
      setzeAktiveSuche(gespeichert[0]?.id ?? null)
      setTimeout(() => document.getElementById('af-results')?.scrollIntoView({ behavior: 'smooth' }), 80)
    } catch (err) {
      stopProgress()
      setError(humanError(err))
      const kontingent = err instanceof Error && err.name === 'MonatslimitFehler'
        ? (err as MonatslimitFehler) : null
      setLimitErreicht(!!kontingent)
      setAnmeldenHilft(!!kontingent?.anmeldenHilft)
      setLimitHinweis(kontingent?.hinweis ?? '')
      setResp(null)
    } finally {
      stopProgress()
      setLoading(false)
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (loading) return
    await runSearch(form)
  }

  function restoreSuche(s: GespeicherteSuche) {
    setzeAktiveSuche(s.id)
    setForm(s.form)
    setShowHistorie(false)
    if (s.response) {
      // gespeicherte Ergebnisse sofort zeigen — kein neuer Gemini-Call (§Punkt 6)
      setResp(s.response)
      setRestauriert(true)
      setError(null)
      // Kein Bild-Nachladen mehr: das Identity Panel rendert rein aus den
      // bereits gespeicherten Fahrzeugdaten.
      setTimeout(() => document.getElementById('af-results')?.scrollIntoView({ behavior: 'smooth' }), 120)
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' })
      void runSearch(s.form)
    }
  }

  const kriteriumGesetzt = hatKriterium(form)
  const cov = resp ? coverageState(resp) : null
  const cards = resp?.kandidaten.slice(0, MAX_CARDS) ?? []
  const notice = resp?.enrichment_notice ?? null
  const restWarnings = (resp?.warnings ?? []).filter(
    (w) => w !== notice && (!cov?.detail || w !== cov.detail),
  )

  return (
    <div
      className="relative h-full overflow-y-auto scrollbar-thin"
      style={{ background: 'radial-gradient(120% 60% at 50% 0%, #fdfaf6 0%, #faf7f3 40%, #f4f0ea 100%)' }}
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-80 overflow-hidden">
        <div className="ez-aurora absolute left-1/2 -translate-x-1/2 -top-40 w-[720px] h-[440px] rounded-full"
          style={{ background: 'radial-gradient(circle, rgba(249,115,22,0.09) 0%, transparent 68%)' }} />
      </div>

      <div className="ez-rise ez-page relative px-4 sm:px-6 py-8">
        {/* Hero — kompakt: eine Zeile Meta, eine Zeile Headline, kurzer Subtext */}
        <div className="mb-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-orange-500/10 border border-orange-400/25 text-orange-500">
                <Car size={12} />
              </span>
              <span className="text-[11px] font-bold tracking-[0.22em] uppercase text-gray-500">ENFAL · AutoFinder</span>
            </div>

            {historie.length > 0 && (
              <button
                type="button"
                onClick={() => setShowHistorie((v) => !v)}
                aria-expanded={showHistorie}
                className={
                  'inline-flex items-center gap-1.5 text-xs font-semibold rounded-full pl-3 pr-2.5 py-1.5 border transition-colors ' +
                  (showHistorie
                    ? 'bg-gray-900 border-gray-900 text-white'
                    : 'bg-white border-[#e6e1da] text-gray-600 hover:border-[#d8d0c2] hover:text-gray-900')
                }
              >
                <Clock size={13} /> Letzte Suchen
                <span className={
                  'inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold ' +
                  (showHistorie ? 'bg-white/20 text-white' : 'bg-orange-500/10 text-orange-600')
                }>{historie.length}</span>
              </button>
            )}
          </div>

          <h1 className="text-3xl sm:text-4xl font-bold text-gray-900 tracking-[-0.03em] leading-[1.05]">
            Welches Auto <span className="text-gray-400">passt zu dir?</span>
          </h1>
          <p className="mt-2 text-sm text-gray-500 max-w-md leading-relaxed">
            Budget, Fahrweise und Prioritäten. ENFAL schlägt dir die am besten passenden
            Modelle aus seiner gepflegten Datenbank vor. Kostenlos, ohne Konto.
          </p>
        </div>

        {showHistorie && historie.length > 0 && (
          <div className="mb-6 rounded-2xl border border-[#e6e1da] bg-white p-4 sm:p-5 shadow-[0_16px_36px_-28px_rgba(40,25,10,0.22)] ez-rise">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-bold tracking-[0.2em] uppercase text-gray-500">Letzte Suchen</span>
              <button type="button" onClick={() => { loescheSuchen(); setHistorie([]); setShowHistorie(false) }}
                className="text-xs font-medium text-gray-400 hover:text-red-600 transition-colors">Verlauf löschen</button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {historie.map((s) => (
                <div key={s.id}
                  className="group rounded-xl border border-[#e6e1da] bg-[#faf8f5] hover:bg-white hover:border-orange-200 hover:shadow-[0_10px_22px_-16px_rgba(40,25,10,0.25)] transition-all p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm text-gray-800 font-semibold truncate">{s.label}</p>
                    <p className="mt-0.5 text-[11px] text-gray-400 truncate">
                      {s.fahrzeuge.length > 0
                        ? s.fahrzeuge.slice(0, 3).map((f) => f.user_fit ? `${f.titel} ${f.user_fit}%` : f.titel).join(' · ')
                        : 'kein starker Treffer'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => restoreSuche(s)}
                    className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-orange-600 bg-orange-50 border border-orange-200/80 rounded-lg px-2.5 py-1.5 hover:bg-orange-100 transition-colors"
                  >
                    <RotateCcw size={12} /> Öffnen
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mb-4">
          <SchnellErfassung ziel="autofinder" felder={AUTOFINDER_FELDER} akzent="orange"
            sprachBeispiel="Kombi oder SUV, Diesel oder Hybrid, Automatik, bis 20.000 Euro, viel Langstrecke"
            onUebernehmen={(werte) => {
              setForm((f) => autofinderUebernehmen(f, werte))
              if (['antrieb', 'baujahr_von', 'baujahr_bis', 'leistung_min_ps', 'leistung_max_ps', 'marken_bevorzugt',
                'marken_ausschliessen'].some((k) => k in werte)) setShowMore(true)
            }} />
        </div>

        <form onSubmit={submit} className="rounded-2xl border border-[#e6e1da] bg-white shadow-[0_20px_44px_-30px_rgba(40,25,10,0.24)] overflow-hidden">
          <div className="divide-y divide-[#efe9df]">
            {/* 1 — Budget */}
            <section className="p-5 sm:p-6 space-y-3">
              <GroupTitle n={1}>Budget</GroupTitle>
              <div className="grid grid-cols-2 gap-3 max-w-md">
                <Field label="von (€)">
                  <input inputMode="numeric" className={inputCls} value={form.budget_min}
                    onChange={(e) => set('budget_min', e.target.value)} placeholder="10.000" />
                </Field>
                <Field label="bis (€)">
                  <input inputMode="numeric" className={inputCls} value={form.budget_max}
                    onChange={(e) => set('budget_max', e.target.value)} placeholder="25.000" />
                </Field>
              </div>
              <p className="text-xs text-gray-400">
                ENFAL schätzt per KI grob ein, wie ein Vorschlag zu deinem Budget passt. Das beeinflusst
                Reihenfolge und angezeigte Passung. Es ist keine Live-Marktpreisprüfung.
              </p>
            </section>

            {/* 2 — Fahrzeug */}
            <section className="p-5 sm:p-6 space-y-4">
              <GroupTitle n={2}>Fahrzeug</GroupTitle>
              <div>
                <span className="block text-xs font-medium text-gray-500 mb-1.5">Karosserie</span>
                <div className="flex flex-wrap gap-2">
                  {KAROSSERIE_OPTIONS.map((o) => (
                    <Chip key={o.value} active={form.karosserie.includes(o.value)}
                      onClick={() => toggleMulti('karosserie', o.value)}>{o.label}</Chip>
                  ))}
                </div>
              </div>
              <div>
                <span className="block text-xs font-medium text-gray-500 mb-1.5">Kraftstoff</span>
                <div className="flex flex-wrap gap-2">
                  {KRAFTSTOFF_OPTIONS.map((o) => (
                    <Chip key={o.value} active={form.kraftstoff.includes(o.value)}
                      onClick={() => toggleMulti('kraftstoff', o.value)}>{o.label}</Chip>
                  ))}
                </div>
              </div>
              <div>
                <span className="block text-xs font-medium text-gray-500 mb-1.5">Getriebe</span>
                <div className="flex flex-wrap gap-2">
                  {GETRIEBE_OPTIONS.map((o) => (
                    <Chip key={o.value} active={form.getriebe.includes(o.value)}
                      onClick={() => toggleMulti('getriebe', o.value)}>{o.label}</Chip>
                  ))}
                </div>
              </div>
            </section>

            {/* 3 — Nutzung */}
            <section className="p-5 sm:p-6 space-y-3">
              <GroupTitle n={3}>Nutzung</GroupTitle>
              <div className="flex flex-wrap gap-2">
                {NUTZUNG_OPTIONS.map((o) => (
                  <Chip key={o.value} active={form.nutzung === o.value}
                    onClick={() => set('nutzung', form.nutzung === o.value ? '' : o.value)}>{o.label}</Chip>
                ))}
              </div>
              <div className="max-w-xs">
                <Field label="Kilometer pro Jahr (optional)">
                  <input inputMode="numeric" className={inputCls} value={form.km_pro_jahr}
                    onChange={(e) => set('km_pro_jahr', e.target.value)} placeholder="15.000" />
                </Field>
              </div>
            </section>

            {/* 4 — Prioritäten */}
            <section className="p-5 sm:p-6 space-y-3">
              <GroupTitle n={4}>Was ist dir wichtig?</GroupTitle>
              <div className="flex flex-wrap gap-2">
                {PRIO_OPTIONS.map((p) => (
                  <Chip key={p.key} active={form[p.key]} onClick={() => set(p.key, !form[p.key])}>
                    {p.label}
                  </Chip>
                ))}
              </div>
            </section>

            {/* Mehr Filter */}
            <section className="p-5 sm:p-6">
              <button type="button" onClick={() => setShowMore((v) => !v)}
                className="inline-flex items-center gap-2 text-sm font-medium text-gray-600 hover:text-gray-900">
                <SlidersHorizontal size={14} />
                {showMore ? 'Weniger Filter' : 'Mehr Filter'}
                <ChevronRight size={14} className={'transition-transform ' + (showMore ? 'rotate-90' : '')} />
              </button>

              {showMore && (
                <div className="mt-4 space-y-4 rounded-xl border border-[#e6e1da] bg-[#faf8f5] p-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <Field label="Baujahr von">
                      <input inputMode="numeric" className={inputCls} value={form.baujahr_von}
                        onChange={(e) => set('baujahr_von', e.target.value)} placeholder="2016" />
                    </Field>
                    <Field label="Baujahr bis">
                      <input inputMode="numeric" className={inputCls} value={form.baujahr_bis}
                        onChange={(e) => set('baujahr_bis', e.target.value)} placeholder="2022" />
                    </Field>
                    <Field label="Leistung ab (PS)">
                      <input inputMode="numeric" className={inputCls} value={form.leistung_min_ps}
                        onChange={(e) => set('leistung_min_ps', e.target.value)} placeholder="120" />
                    </Field>
                    <Field label="Leistung bis (PS)">
                      <input inputMode="numeric" className={inputCls} value={form.leistung_max_ps}
                        onChange={(e) => set('leistung_max_ps', e.target.value)} placeholder="250" />
                    </Field>
                  </div>
                  <p className="text-[11px] text-gray-400 -mt-2">
                    Der Jahresfilter prüft die Bauzeit der Baureihe, nicht die der einzelnen Motorisierung.
                    Welche Motorisierung in welchem Baujahr gebaut wurde, ist nicht hinterlegt.
                  </p>
                  {/* Kein Feld für den maximalen Gesamtkilometerstand mehr:
                      ENFAL hat dafür keine Datenquelle, und der Filter hat die
                      Auswahl nie eingeschränkt. Ein Feld, das nur wie ein
                      Filter aussieht, ist irreführend — auch mit Erklärung
                      darunter. "Kilometer pro Jahr" oben bleibt: der Wert geht
                      tatsächlich in die Bewertung ein. */}
                  <div>
                    <span className="block text-xs font-medium text-gray-500 mb-1.5">Antrieb</span>
                    <div className="flex flex-wrap gap-2">
                      {ANTRIEB_OPTIONS.map((o) => (
                        <Chip key={o.value} active={form.antrieb.includes(o.value)}
                          onClick={() => toggleMulti('antrieb', o.value)}>{o.label}</Chip>
                      ))}
                    </div>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <Field label="Nur diese Marken (Komma-getrennt)">
                      <input className={inputCls} value={form.marken_bevorzugt}
                        onChange={(e) => set('marken_bevorzugt', e.target.value)} placeholder="BMW, Audi" />
                      <span className="mt-1 block text-[11px] text-gray-400">
                        Leer lassen: keine Markenbeschränkung.
                      </span>
                    </Field>
                    <Field label="Marken ausschließen">
                      <input className={inputCls} value={form.marken_ausschliessen}
                        onChange={(e) => set('marken_ausschliessen', e.target.value)} placeholder="z. B. Tesla" />
                    </Field>
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* CTA-Leiste — bewusst abgesetzt, damit der Haupt-Call-to-Action klar heraussticht */}
          <div className="p-5 sm:p-6 bg-[#faf8f5] border-t border-[#efe9df]">
            {error && (
              limitErreicht ? (
                /* Erreichtes Kontingent ist kein Defekt — deshalb neutral statt
                   rot, mit dem Weg nach vorn statt "erneut versuchen".
                   Der Weg unterscheidet sich: nach der anonymen Demo ist es die
                   kostenlose Anmeldung (das Free-Kontingent liegt noch komplett
                   vor dem Nutzer), bei einem ausgeschoepften Konto-Kontingent
                   ist es Plus. */
                <div role="alert" className="mb-3 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3">
                  <p className="text-sm text-gray-700">{error}</p>
                  {limitHinweis && (
                    <p className="mt-1 text-sm text-gray-600">{limitHinweis}</p>
                  )}
                  {anmeldenHilft ? (
                    <button type="button"
                      onClick={() => { setReturnTo('/autofinder'); navigate('/login?modus=register') }}
                      className="mt-2 text-sm font-semibold text-orange-700 hover:text-orange-800 underline">
                      Kostenlos anmelden
                    </button>
                  ) : (
                    <button type="button" onClick={() => navigate('/pricing')}
                      className="mt-2 text-sm font-semibold text-orange-700 hover:text-orange-800 underline">
                      ENFAL Plus ansehen
                    </button>
                  )}
                </div>
              ) : (
                <div role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {error}
                </div>
              )
            )}
            {/* Eine Suche ohne ein einziges Kriterium würde ein Kontingent und
                einen Gemini-Aufruf kosten, ohne etwas einzugrenzen. Der Button
                bleibt deshalb inaktiv; das Backend weist sie zusätzlich mit 422
                ab (letzte Schutzschicht, nicht die einzige). */}
            <button type="submit" disabled={loading || !kriteriumGesetzt}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 px-7 py-3.5 text-white font-semibold text-[15px] shadow-[0_14px_28px_-12px_rgba(249,115,22,0.55)] hover:bg-orange-600 hover:shadow-[0_16px_32px_-10px_rgba(249,115,22,0.6)] disabled:opacity-60 disabled:shadow-none disabled:cursor-not-allowed transition-all">
              {loading ? <><Loader2 size={16} className="animate-spin" /> Suche läuft …</> : <><Car size={16} /> Autos für mich finden</>}
            </button>
            <p className="mt-2 text-[11px] text-gray-400">
              {kriteriumGesetzt
                ? 'Eine gründliche Suche dauert je nach Auslastung ca. 15–30 Sekunden.'
                : LEERE_SUCHE_HINWEIS}
            </p>
          </div>
        </form>

        {/* Ergebnisse */}
        <div id="af-results" className="mt-8 scroll-mt-6">
          {loading && (
            <div className="rounded-2xl border border-[#e6e1da] bg-white p-5 sm:p-6 shadow-[0_16px_36px_-28px_rgba(40,25,10,0.22)]">
              <div className="flex items-center gap-3 text-gray-800 font-semibold">
                <Loader2 size={18} className="animate-spin text-orange-500" />
                {PROGRESS_STEPS[Math.min(progressStep, PROGRESS_STEPS.length - 1)]}
              </div>
              <ol className="mt-4 space-y-2">
                {PROGRESS_STEPS.map((label, i) => (
                  <li key={i} className={
                    'flex items-center gap-2.5 text-sm transition-colors ' +
                    (i < progressStep ? 'text-gray-400' : i === progressStep ? 'text-gray-800 font-medium' : 'text-gray-300')
                  }>
                    {i < progressStep
                      ? <Check size={13} className="text-emerald-500 shrink-0" />
                      : <span className={'w-3 h-3 rounded-full shrink-0 ' + (i === progressStep ? 'bg-orange-400 animate-pulse' : 'bg-gray-200')} />}
                    {label}
                  </li>
                ))}
              </ol>
            </div>
          )}

          {!loading && resp && cov && (
            <>
              {restauriert && (
                <div className="mb-5 rounded-2xl border border-[#e6e1da] bg-[#faf8f5] p-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-gray-600 flex items-center gap-1.5">
                    <Clock size={14} className="text-gray-400" /> Gespeicherte Suche geöffnet
                  </p>
                  <button
                    type="button"
                    onClick={() => runSearch(form)}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-white bg-orange-500 rounded-lg px-3 py-1.5 hover:bg-orange-600 transition-colors"
                  >
                    <RotateCcw size={13} /> Neu suchen
                  </button>
                </div>
              )}

              {cov.kind !== 'ok' && (
                <div className={
                  'rounded-2xl border p-5 ' +
                  (cov.kind === 'none' ? 'border-[#e6e1da] bg-[#faf8f5]' : 'border-amber-200 bg-amber-50/70')
                }>
                  <p className="font-semibold text-gray-900">{cov.headline}</p>
                  <p className="mt-1 text-sm text-gray-600">{cov.detail}</p>
                </div>
              )}

              {cards.length > 0 && (
                <>
                  <div className="flex items-baseline justify-between gap-3 mb-4">
                    <h2 className="text-lg font-bold text-gray-900 tracking-tight">
                      {cards.length === 1 ? 'Ein Vorschlag' : `Top ${cards.length}`} für dich
                    </h2>
                    <span className="text-xs text-gray-400">sortiert nach Passung</span>
                  </div>
                  <div className="space-y-4">
                    {cards.map((k, i) => (
                      <ResultCard
                        key={k.candidate_id || `${k.marke}-${k.modell}-${i}`}
                        k={k} rank={i + 1}
                      />
                    ))}
                  </div>
                </>
              )}

              {notice && (
                <p className="mt-4 text-xs text-gray-500 flex items-start gap-1.5">
                  <span className="mt-px">ℹ</span>{notice}
                </p>
              )}

              {restWarnings.length > 0 && (
                <ul className="mt-3 space-y-1 text-xs text-gray-500 list-disc pl-5">
                  {restWarnings.map((w, i) => <li key={i}>{w}</li>)}
                </ul>
              )}

              <p className="mt-6 text-xs text-gray-400">{resp.data_scope_hint}</p>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
