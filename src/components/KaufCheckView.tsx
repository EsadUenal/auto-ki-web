import { useEffect, useRef, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { ShoppingCart, ImagePlus, X, Loader2, CheckCircle, MinusCircle, XCircle, AlertTriangle, Wrench, History, ChevronDown, Store, ArrowRight, Info } from 'lucide-react'
import { runKaufCheck, apiSaveCheck, apiDealerFromCheck, apiGetCheck, PaymentRequiredError } from '../api/client'
import { useAuth } from '../context/AuthContext'
import PurchaseGate, { PaymentReturnHinweis, usePaymentReturn } from './PurchaseGate'
import SourceBadge from './SourceBadge'
import AnalyseFrageChat from './AnalyseFrageChat'
import HistorieHinweis from './HistorieHinweis'
import CheckSpeicherHinweis from './CheckSpeicherHinweis'
import { LaufUnklarError, neueLaufId, type SpeicherZustand } from '../api/lauf'
import { SpeicherFehler, speicherHinweis, type SpeicherFehlerArt } from '../api/historie'
import EvidenceWhy, { insightsByIds } from './EvidenceWhy'
import KeyFindings from './KeyFindings'
import { VorDemKaufKlaeren, PruefSpruenge, springeZuId } from './KaufCheckUebersicht'
import { empfehlungsBedingung, istBedingteEmpfehlung, offenePunkte, wichtigsterSchritt } from './kaufcheckOffenePunkte'
import { marktanalyseOf, CollapsibleReport, ResearchFailedCard } from './ResultSummary'
import {
  fahrzeugTitel, DatenbasisZeile, MarktpreisModul, LaufleistungKarte, FahrzeugprofilKarte,
  PruefplanBereich, KaufLoadingStatus, EmpfehlungsGruende, PreisDimensionZeile, marktpreisStatus,
} from './KaufCheckDetails'
import { formatiereHuEingabe } from './huEingabe'
import { istTechnikEingeschraenkt, NEUTRALE_BOX } from './empfehlungsBox'
import { readKaufCheckPrefill, clearKaufCheckPrefill, takeReturnTo, kraftstoffAusPrefill } from './autofinder/logic'
import { mitLegacyServicehistorie, normalisiereGetriebe } from './kaufcheckFelder'
import type { KaufCheckForm, KaufCheckResult, SavedKaufCheck } from '../types'

const EMPTY: KaufCheckForm = {
  marke: '',
  modell: '',
  baujahr: new Date().getFullYear() - 3,
  kilometerstand: 0,
  motor: '',
  kraftstoff: '',
  leistungPs: '',
  getriebe: '',
  ausstattung: '',
  preis: 0,
  beschreibung: '',
  unfallfrei: '',
  vorbesitzer: '',
  tuevBis: '',
  verkaeuferart: '',
  servicehistorie: '',
}

interface KaufCheckViewProps {
  savedCheck?: SavedKaufCheck | null
  onCheckSaved?: () => void
  onClearSaved?: () => void
}

export default function KaufCheckView({ savedCheck, onCheckSaved, onClearSaved }: KaufCheckViewProps) {
  const [form, setForm] = useState<KaufCheckForm>(EMPTY)
  const [screenshot, setScreenshot] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<KaufCheckResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [paymentRequired, setPaymentRequired] = useState(false)

  // Rueckkehr von Stripe: `?payment=success` ist KEIN Zahlungsnachweis, sondern
  // nur das Signal, den Kontingentstand beim Server nachzufragen. Ist er da,
  // verschwindet das Kauf-Gate; sonst bleibt es sichtbar.
  const { refreshUser } = useAuth()
  const zahlungZustand = usePaymentReturn('kaufcheck', useCallback(() => {
    setPaymentRequired(false)
    refreshUser()
  }, [refreshUser]))
  const [showMore, setShowMore] = useState(false)
  // Check-ID für die Persistenz der Analyse-Rückfragen. Bei einem frisch
  // erstellten Check trifft sie erst nach dem Speichern ein. runId hält den
  // AnalyseFrageChat über die ID-Zuweisung hinweg stabil (kein Remount).
  const [freshCheckId, setFreshCheckId] = useState<number | undefined>(undefined)
  // HIST-1: Speichern im Verlauf fehlgeschlagen. Das Ergebnis bleibt sichtbar; kein Retry.
  const [speicherFehler, setSpeicherFehler] = useState<SpeicherFehlerArt | null>(null)
  // Nummer des laufenden Checks: späte Speicher-Antworten eines älteren Laufs ändern nichts.
  const speicherLaufRef = useRef(0)
  // HIST-2A: Lauf, dessen Speicherung der Server NICHT bestätigt hat (oder Ausgang unklar).
  const [laufInfo, setLaufInfo] = useState<{ laufId: string; zustand: SpeicherZustand } | null>(null)
  const [runId, setRunId] = useState(0)

  // §Punkt 4 (additiv): kommt der Nutzer vom AutoFinder ("Mit KaufCheck
  // prüfen"), ist das Fahrzeug schon bekannt — Formular vorbefüllen statt
  // erneut abfragen. NUR Formularwerte; Auswertung/Credits/Preislogik/Trust/
  // Freeze-Logik bleiben unberührt. sessionStorage überlebt den Login-Redirect;
  // das Prefill wird erst NACH erfolgreicher Übernahme gelöscht. `useRef`
  // schützt gegen die doppelte Effekt-Ausführung im StrictMode (sonst würde
  // der 2. Lauf das Prefill mit EMPTY überschreiben).
  const prefillDone = useRef(false)

  // Gespeicherten Check laden
  useEffect(() => {
    if (savedCheck) {
      // Gespeicherte Checks kennen die neuen Felder nicht und tragen ggf. noch
      // die alte Scheckheft-Checkbox. `mitLegacyServicehistorie` ergänzt die
      // fehlenden Felder und bildet die Checkbox ab — der gespeicherte Bericht
      // bleibt unangetastet.
      setForm(mitLegacyServicehistorie(savedCheck.eingabe))
      setResult(savedCheck.ergebnis)
      setError(null)
      setTimeout(
        () => document.getElementById('kauf-result')?.scrollIntoView({ behavior: 'smooth' }),
        100
      )
      return
    }
    if (!prefillDone.current) {
      const pf = readKaufCheckPrefill()
      if (pf) {
        prefillDone.current = true
        clearKaufCheckPrefill()
        takeReturnTo()   // Rücksprungziel ist erreicht — nicht als Altlast liegen lassen
        const kontext = [
          pf.generation ? `Generation ${pf.generation}` : '',
          pf.karosserie, pf.kraftstoff, pf.getriebe,
          pf.leistung_ps ? `${pf.leistung_ps} PS` : '',
        ].filter(Boolean).join(' · ')
        setForm({
          ...EMPTY,
          marke: pf.marke || EMPTY.marke,
          modell: pf.modell || EMPTY.modell,
          motor: pf.motor || EMPTY.motor,
          // Aus dem AutoFinder kommt kein bekanntes Baujahr: Feld bleibt leer (Pflichtfeld),
          // der Nutzer trägt das Jahr des konkreten Angebots selbst ein.
          baujahr: pf.baujahr ?? Number.NaN,
          // Die Getriebeart des AutoFinder-Kandidaten steht jetzt im Auswahlfeld
          // statt nur im Kontexttext. Sie war ohnehin schon wirksam (die
          // Getriebeerkennung liest den Beschreibungstext mit) — sichtbar und
          // korrigierbar ist ehrlicher. Freie Formen wie "8-Gang-Automatik"
          // werden abgebildet, Unklares bleibt leer.
          getriebe: normalisiereGetriebe(pf.getriebe),
          // GAS-1: ein Gasfahrzeug kommt mit seiner Gasart ins Kraftstofffeld (unbekannte Gasart bleibt
          // "Gas, Art unbekannt"), nie als "Benzin". Andere Fahrzeuge: Feld wie bisher leer.
          kraftstoff: kraftstoffAusPrefill(pf),
          beschreibung: kontext ? `Aus AutoFinder übernommen: ${kontext}` : EMPTY.beschreibung,
        })
        setResult(null)
        setError(null)
        return
      }
    }
    // Kein savedCheck, kein (frisches) Prefill -> genuiner Leerzustand.
    // Ein bereits übernommenes Prefill NICHT wieder auf EMPTY zurücksetzen.
    if (!prefillDone.current) setForm(EMPTY)
    setResult(null)
    setError(null)
  }, [savedCheck])

  function set<K extends keyof KaufCheckForm>(key: K, value: KaufCheckForm[K]) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    await runCheck()
  }

  // §31: synchroner Re-Entrancy-Schutz. React-State (`loading`) wird erst nach dem
  // nächsten Re-Render sichtbar — zwischen Klick/Enter und diesem Re-Render kann ein
  // zweiter Aufruf (Doppelklick, Enter+Klick) durchrutschen und doppelt Kontingent
  // verbrauchen. Ein useRef-Flag wirkt dagegen SOFORT, synchron.
  const submittingRef = useRef(false)

  // HIST-2A: gespeicherten Check des Laufs anzeigen (nach Statusabfrage oder Speichern).
  function zeigeGespeichertenCheck(checkId: number) {
    const meinLauf = speicherLaufRef.current
    apiGetCheck(checkId).then(
      (full) => {
        if (speicherLaufRef.current !== meinLauf) return
        setResult(full.ergebnis as unknown as KaufCheckResult)
        setFreshCheckId(full.id)
        setLaufInfo(null)
        onCheckSaved?.()
      },
      () => {
        if (speicherLaufRef.current !== meinLauf) return
        setError('Der gespeicherte Check konnte gerade nicht geladen werden. Er steht in deinem Verlauf.')
      },
    )
  }

  async function runCheck(retry = false) {
    if (submittingRef.current) return
    submittingRef.current = true
    setLoading(true)
    setError(null)
    setResult(null)
    setPaymentRequired(false)
    setFreshCheckId(undefined)   // neue Prüfung → alte Check-ID verwerfen
    setSpeicherFehler(null)
    setLaufInfo(null)
    const meinLauf = ++speicherLaufRef.current
    // HIST-2A: Kennung VOR dem Request — bei verlorener Antwort lässt sich der Lauf wiederfinden.
    const laufId = neueLaufId()
    setRunId((n) => n + 1)        // frischen Chat-Kontext erzwingen
    try {
      const res = await runKaufCheck(form, screenshot, retry, laufId)
      setResult(res)
      setTimeout(
        () => document.getElementById('kauf-result')?.scrollIntoView({ behavior: 'smooth' }),
        100
      )
      // §4: Bei research_failed KEINEN Check speichern (Kontingent wurde erstattet,
      // der Check gilt nicht als abgeschlossen).
      if (res.research_status === 'research_failed') return
      // HIST-2A: Der Server hat den Check bereits gespeichert (check_id) — kein zweiter Request.
      if (res.check_id != null) {
        setFreshCheckId(res.check_id)
        onCheckSaved?.()
        return
      }
      if (res.speicher_status === 'ausstehend' || res.speicher_status === 'fehlgeschlagen') {
        setLaufInfo({ laufId: res.lauf_id ?? laufId, zustand: res.speicher_status })
        return
      }
      // Älterer Server ohne Speicherstatus: bisheriger Speicher-Request (HIST-1-Hinweis bei Fehler).
      const titel = [form.marke, form.modell, form.baujahr].filter(Boolean).join(' ')
      apiSaveCheck('kauf', titel, form, res, res.lauf_id)
        .then(
          (saved) => {
            if (speicherLaufRef.current !== meinLauf) return
            setFreshCheckId(saved.id)
            onCheckSaved?.()
          },
          (e: unknown) => {
            if (speicherLaufRef.current !== meinLauf) return
            setSpeicherFehler(e instanceof SpeicherFehler ? e.art : 'server')
          },
        )
    } catch (err) {
      if (err instanceof LaufUnklarError) {
        // Antwort verloren: Status prüfen statt blind erneut (bezahlt) analysieren.
        if (speicherLaufRef.current === meinLauf) setLaufInfo({ laufId: err.laufId, zustand: 'unklar' })
      } else if (err instanceof PaymentRequiredError) {
        setPaymentRequired(true)
      } else {
        setError((err as Error).message)
      }
    } finally {
      setLoading(false)
      submittingRef.current = false
    }
  }

  return (
    <div
      className="relative h-full overflow-y-auto scrollbar-thin"
      style={{ background: 'radial-gradient(120% 60% at 50% 0%, #fdfaf6 0%, #faf7f3 40%, #f4f0ea 100%)' }}
    >
      {/* Eine ruhige warme Lichtquelle oben */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-80 overflow-hidden">
        <div className="ez-aurora absolute left-1/2 -translate-x-1/2 -top-40 w-[720px] h-[440px] rounded-full"
          style={{ background: 'radial-gradient(circle, rgba(59,130,246,0.09) 0%, transparent 68%)' }} />
      </div>

      <div className="ez-rise ez-page relative px-4 sm:px-6 py-10">
        {/* Hero */}
        <div className="mb-8">
          <div className="flex items-center gap-2.5 mb-5">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-blue-500/10 border border-blue-400/25 text-blue-600">
              <ShoppingCart size={12} />
            </span>
            <span className="text-[11px] font-bold tracking-[0.22em] uppercase text-gray-500">ENFAL · KaufCheck</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 tracking-[-0.03em] leading-[1.0]">
            Kauf mit Sicherheit.
            <br />
            <span className="text-gray-400">Bevor du bezahlst.</span>
          </h1>
        </div>

        {/* Banner für gespeicherten Check */}
        {savedCheck && (
          <div className="mb-6 bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm text-blue-700">
              <History size={15} />
              <span>Gespeicherter Check</span>
            </div>
            <button
              onClick={onClearSaved}
              className="text-sm font-medium text-blue-600 hover:text-blue-800 transition-colors whitespace-nowrap"
            >
              Neue Prüfung →
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="bg-white border border-[#e6e1da] rounded-2xl p-6 space-y-5 shadow-[0_16px_36px_-24px_rgba(40,25,10,0.28)]">
            <p className="text-[11px] font-bold tracking-[0.12em] uppercase text-[#a49c92]">Fahrzeugdaten</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Marke" required>
                <input className={inputCls} value={form.marke}
                  onChange={(e) => set('marke', e.target.value)} placeholder="z. B. BMW" required />
              </Field>
              <Field label="Modell" required>
                <input className={inputCls} value={form.modell}
                  onChange={(e) => set('modell', e.target.value)} placeholder="z. B. 320d" required />
              </Field>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Baujahr" required>
                <input className={inputCls} type="number" min={1980} max={new Date().getFullYear() + 1}
                  value={Number.isNaN(form.baujahr) ? '' : form.baujahr}
                  onChange={(e) => set('baujahr', parseInt(e.target.value))} required />
                {Number.isNaN(form.baujahr) && (
                  <span className="mt-1 block text-[11px] text-gray-500">
                    Bitte das Baujahr des konkreten Angebots eintragen. Aus dem AutoFinder übernimmt ENFAL kein Baujahr.
                  </span>
                )}
              </Field>
              <Field label="Kilometerstand" required>
                <div className="relative">
                  <input className={inputCls + ' pr-10'} type="number" min={0}
                    value={form.kilometerstand || ''}
                    onChange={(e) => set('kilometerstand', parseInt(e.target.value) || 0)}
                    placeholder="0" required />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">km</span>
                </div>
              </Field>
            </div>
            <Field label="Motor / Antrieb">
              <input className={inputCls} value={form.motor}
                onChange={(e) => set('motor', e.target.value)}
                placeholder="z. B. 2.0 TDI, 320d" />
            </Field>
            {/* Kraftstoff, Leistung und Getriebe stehen strukturiert NEBEN dem
                Freitext, nicht darin: alle drei wirken in der Auswertung
                (Marktvergleich, Motorvarianten-Auflösung, Probefahrt-Prüfhinweise),
                und aus Freitext waren sie bisher nur zu erraten.

                Drei Spalten erst ab xl (ab 1280 px Viewport bleibt jedes Feld
                ausreichend breit). Darunter zwei Spalten: Kraftstoff | Leistung,
                Getriebe darunter — statt drei Felder in eine zu enge Reihe zu
                quetschen. Auf 375 px steht jedes Feld einzeln. */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              <Field label="Kraftstoff">
                <select className={inputCls} value={form.kraftstoff}
                  onChange={(e) => set('kraftstoff', e.target.value as KaufCheckForm['kraftstoff'])}>
                  <option value="">Nicht angegeben</option>
                  <option value="benzin">Benzin</option>
                  <option value="diesel">Diesel</option>
                  <option value="hybrid">Hybrid</option>
                  <option value="elektro">Elektro</option>
                  {/* GAS-1: Erdgas und Autogas getrennt; "Gas, Art unbekannt" rät keine Gasart. */}
                  <option value="cng">Erdgas (CNG)</option>
                  <option value="lpg">Autogas (LPG)</option>
                  <option value="gas">Gas, Art unbekannt</option>
                </select>
              </Field>
              <Field label="Leistung">
                <div className="relative">
                  <input className={inputCls + ' pr-10'} type="number" min={30} max={1500}
                    value={form.leistungPs}
                    onChange={(e) => set('leistungPs', e.target.value ? parseInt(e.target.value) : '')}
                    placeholder="z. B. 150" />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">PS</span>
                </div>
              </Field>
              {/* Nur zwei Werte: DSG, DKG, CVT und Wandlerautomatik lassen sich
                  in der ENFAL-Datenbasis nicht zuverlässig unterscheiden. Eine
                  feinere Auswahl würde eine Genauigkeit vorgeben, die die
                  Auswertung nicht einlöst. */}
              <Field label="Getriebe">
                <select className={inputCls} value={form.getriebe}
                  onChange={(e) => set('getriebe', e.target.value as KaufCheckForm['getriebe'])}>
                  <option value="">Nicht angegeben</option>
                  <option value="automatik">Automatik</option>
                  <option value="manuell">Manuell (Schaltgetriebe)</option>
                </select>
              </Field>
            </div>
            <Field label="Ausstattung">
              <textarea className={inputCls + ' resize-none'} rows={2} value={form.ausstattung}
                onChange={(e) => set('ausstattung', e.target.value)}
                placeholder="z. B. Navi, Sitzheizung, Panoramadach (kommagetrennt)" />
            </Field>
            <Field label="Angebotspreis" required>
              <div className="relative">
                <input className={inputCls + ' pr-8'} type="number" min={0}
                  value={form.preis || ''}
                  onChange={(e) => set('preis', parseInt(e.target.value) || 0)}
                  placeholder="0" required />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">€</span>
              </div>
            </Field>
            <Field label="Inserat-Text / Beschreibung">
              <textarea className={inputCls + ' resize-none'} rows={4} value={form.beschreibung}
                onChange={(e) => set('beschreibung', e.target.value)}
                placeholder="Inserattext hier einfügen. Je mehr konkrete Angaben enthalten sind, desto genauer kann ENFAL prüfen." />
            </Field>

            <button
              type="button"
              onClick={() => setShowMore((v) => !v)}
              className="flex items-center gap-1.5 text-sm text-blue-600 hover:text-blue-700 font-medium"
            >
              <ChevronDown size={15} className={`transition-transform ${showMore ? 'rotate-180' : ''}`} />
              Weitere Angaben (optional)
            </button>

            {showMore && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <Field label="Unfallstatus laut Inserat">
                  {/* Formulierungen bleiben bewusst bei "laut Inserat": das ist
                      eine Verkäuferangabe, keine Feststellung. Die Werte selbst
                      bleiben unverändert, damit gespeicherte Checks weiterhin
                      gelesen werden können. */}
                  <select className={inputCls} value={form.unfallfrei}
                    onChange={(e) => set('unfallfrei', e.target.value as KaufCheckForm['unfallfrei'])}>
                    <option value="">Nicht angegeben</option>
                    <option value="ja">Laut Inserat unfallfrei</option>
                    <option value="nein">Unfallschaden angegeben</option>
                    <option value="unbekannt">Im Inserat nicht erwähnt</option>
                  </select>
                </Field>
                <Field label="Anzahl Vorbesitzer">
                  <input className={inputCls} type="number" min={0} value={form.vorbesitzer}
                    onChange={(e) => set('vorbesitzer', e.target.value ? parseInt(e.target.value) : '')}
                    placeholder="z. B. 2" />
                </Field>
                <Field label="TÜV bis">
                  <input className={inputCls} value={form.tuevBis}
                    onChange={(e) => set('tuevBis', e.target.value)}
                    onBlur={(e) => set('tuevBis', formatiereHuEingabe(e.target.value))}
                    placeholder="z. B. 06/2027" />
                </Field>
                <Field label="Verkäufer laut Inserat">
                  <select className={inputCls} value={form.verkaeuferart}
                    onChange={(e) => set('verkaeuferart', e.target.value as KaufCheckForm['verkaeuferart'])}>
                    <option value="">Nicht angegeben</option>
                    <option value="privat">Privat</option>
                    <option value="haendler">Händler</option>
                  </select>
                </Field>
                {/* Ersetzt die frühere Checkbox "Scheckheft laut Inserat gepflegt".
                    Sie konnte nur ja/nein und musste damit "vollständig",
                    "teilweise" und "irgendetwas vorhanden" in einem Haken
                    abbilden. Die Optionen benennen ausdrücklich, dass es um die
                    ANGABE des Inserats geht: ENFAL hat keine Unterlagen gesehen. */}
                <Field label="Servicehistorie laut Inserat">
                  <select className={inputCls} value={form.servicehistorie}
                    onChange={(e) => set('servicehistorie', e.target.value as KaufCheckForm['servicehistorie'])}>
                    <option value="">Nicht angegeben</option>
                    <option value="vollstaendig_angegeben">Vollständig angegeben</option>
                    <option value="teilweise">Teilweise vorhanden</option>
                    <option value="umfang_unklar">Vorhanden, Umfang unklar</option>
                    <option value="nicht_vorhanden">Nicht vorhanden</option>
                  </select>
                </Field>
              </div>
            )}
          </div>

          {!savedCheck && (
            <div className="bg-white border border-[#e6e1da] rounded-2xl p-6 shadow-[0_16px_36px_-24px_rgba(40,25,10,0.28)]">
              <p className="text-[11px] font-bold tracking-[0.12em] uppercase text-[#a49c92] mb-4">Inserat-Screenshot (optional)</p>
              {screenshot ? (
                <div className="relative inline-block">
                  <img src={screenshot} className="max-h-40 rounded-xl border border-gray-200" alt="Screenshot" />
                  <button type="button" onClick={() => setScreenshot(null)}
                    className="absolute -top-2 -right-2 w-6 h-6 bg-gray-800 rounded-full flex items-center justify-center">
                    <X size={13} className="text-white" />
                  </button>
                </div>
              ) : (
                <label className="flex flex-col items-center gap-2 border-2 border-dashed border-gray-200 rounded-xl p-8 cursor-pointer hover:border-gray-300 transition-colors">
                  <ImagePlus size={24} className="text-gray-400" />
                  <span className="text-sm text-gray-500">Screenshot hochladen</span>
                  <input type="file" accept="image/*" className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (!f) return
                      const r = new FileReader()
                      r.onload = () => setScreenshot(r.result as string)
                      r.readAsDataURL(f)
                    }} />
                </label>
              )}
            </div>
          )}

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">{error}</div>
          )}

          <PaymentReturnHinweis zustand={zahlungZustand} />

          {paymentRequired && (
            <PurchaseGate produkt="kaufcheck" onSchliessen={() => setPaymentRequired(false)} />
          )}

          {!savedCheck && (
            <button type="submit" disabled={loading}
              className="w-full py-3.5 text-white rounded-xl font-semibold text-sm transition-all disabled:opacity-40 disabled:saturate-50 flex items-center justify-center gap-2"
              style={{ background: 'linear-gradient(180deg, #3b82f6 0%, #2563eb 100%)', boxShadow: '0 10px 24px -8px rgba(37,99,235,0.5), inset 0 1px 0 rgba(255,255,255,0.3)' }}>
              {loading
                ? <><Loader2 size={16} className="animate-spin" /> Analysiere Inserat…</>
                : <><ShoppingCart size={16} /> KaufCheck starten</>}
            </button>
          )}
        </form>

        {loading && !result && (
          <>
            <KaufLoadingStatus />
            <ReportSkeleton />
          </>
        )}
        {laufInfo && !savedCheck && (
          <CheckSpeicherHinweis
            key={laufInfo.laufId + laufInfo.zustand}
            typ='kauf'
            laufId={laufInfo.laufId}
            zustand={laufInfo.zustand}
            titel={[form.marke, form.modell, form.baujahr].filter(Boolean).join(' ')}
            formular={form}
            ergebnis={result}
            onGespeichert={(id) => { setFreshCheckId(id); setLaufInfo(null); onCheckSaved?.() }}
            onCheckOeffnen={zeigeGespeichertenCheck}
            onSchliessen={() => setLaufInfo(null)}
          />
        )}
        {result && result.research_status !== 'research_failed' && speicherFehler && !savedCheck && (
          <HistorieHinweis text={speicherHinweis(speicherFehler, 'check')} onSchliessen={() => setSpeicherFehler(null)} />
        )}
        {result && result.research_status === 'research_failed' ? (
          <ResearchFailedCard nachricht={result.bericht} onRetry={() => runCheck(true)} loading={loading} />
        ) : (
          result && (
            <KaufCheckReport
              result={result}
              checkId={savedCheck ? savedCheck.id : freshCheckId}
              chatKey={savedCheck ? `saved-${savedCheck.id}` : `fresh-${runId}`}
              form={form}
              ohneSpeicherung={!savedCheck && (speicherFehler !== null || laufInfo !== null)}
            />
          )
        )}
      </div>
    </div>
  )
}

function ReportSkeleton() {
  const cardCls =
    'rounded-2xl border border-[#e6e1da] bg-white p-6 shadow-[0_16px_36px_-24px_rgba(40,25,10,0.28)]'
  return (
    <div className="mt-10 space-y-4" aria-hidden="true">
      <div className="ez-skeleton h-2.5 w-28 rounded" />
      <div className={`${cardCls} flex items-start gap-4`}>
        <div className="ez-skeleton w-10 h-10 rounded-lg shrink-0" />
        <div className="flex-1 space-y-2.5 pt-0.5">
          <div className="ez-skeleton h-2.5 w-24 rounded" />
          <div className="ez-skeleton h-6 w-48 rounded" />
          <div className="ez-skeleton h-3 w-40 rounded" />
        </div>
      </div>
      <div className={`${cardCls} space-y-3`}>
        <div className="ez-skeleton h-2.5 w-32 rounded" />
        <div className="ez-skeleton h-3 w-full rounded" />
        <div className="ez-skeleton h-3 w-11/12 rounded" />
        <div className="ez-skeleton h-3 w-full rounded" />
        <div className="ez-skeleton h-3 w-4/5 rounded" />
      </div>
    </div>
  )
}

const EMPFEHLUNG_CONFIG: Record<string, { label: string; bg: string; label_cls: string; icon: React.ReactNode }> = {
  kaufen: {
    label: 'Kaufen',
    bg: 'bg-green-50 border-green-200', label_cls: 'text-green-700',
    icon: <CheckCircle size={24} className="text-green-600 shrink-0 mt-0.5" />,
  },
  kaufen_nach_besichtigung: {
    label: 'Kaufen nach Besichtigung',
    bg: 'bg-green-50 border-green-200', label_cls: 'text-green-700',
    icon: <CheckCircle size={24} className="text-green-600 shrink-0 mt-0.5" />,
  },
  nur_mit_werkstattpruefung: {
    label: 'Nur mit Werkstattprüfung',
    bg: 'bg-yellow-50 border-yellow-200', label_cls: 'text-yellow-700',
    icon: <Wrench size={24} className="text-yellow-600 shrink-0 mt-0.5" />,
  },
  preis_nachverhandeln: {
    label: 'Preis nachverhandeln',
    bg: 'bg-yellow-50 border-yellow-200', label_cls: 'text-yellow-700',
    icon: <MinusCircle size={24} className="text-yellow-600 shrink-0 mt-0.5" />,
  },
  hohes_risiko: {
    label: 'Hohes Risiko',
    bg: 'bg-orange-50 border-orange-200', label_cls: 'text-orange-700',
    icon: <AlertTriangle size={24} className="text-orange-600 shrink-0 mt-0.5" />,
  },
  finger_weg: {
    label: 'Finger weg',
    bg: 'bg-red-50 border-red-200', label_cls: 'text-red-700',
    icon: <XCircle size={24} className="text-red-600 shrink-0 mt-0.5" />,
  },
  unbekannt: {
    label: 'Unbekannt',
    bg: 'bg-gray-50 border-gray-200', label_cls: 'text-gray-600',
    icon: <MinusCircle size={24} className="text-gray-400 shrink-0 mt-0.5" />,
  },
}

// Phase 5: übernimmt den (gespeicherten) Kaufcheck in den Händlerbestand. Nur für
// Dealer-Konten sichtbar. Idempotent: mehrfaches Hinzufügen erzeugt kein Duplikat —
// ist der Check bereits verknüpft, führt der Button direkt in den Händlerbereich.
function DealerAddButton({ checkId }: { checkId?: number }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [vehicleId, setVehicleId] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!user?.dealer_access || !checkId) return null

  async function handleAdd() {
    if (vehicleId != null) { navigate(`/dealer/${vehicleId}`); return }
    setLoading(true); setError(null)
    try {
      const v = await apiDealerFromCheck(checkId!)
      setVehicleId(v.id)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="px-1">
      <button
        type="button"
        onClick={handleAdd}
        disabled={loading}
        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-white text-sm font-semibold transition-all disabled:opacity-40"
        style={{ background: 'linear-gradient(180deg,#111827,#000)' }}
      >
        {loading
          ? <><Loader2 size={15} className="animate-spin" /> Wird übernommen…</>
          : vehicleId != null
            ? <><ArrowRight size={15} /> Im Händlerbereich öffnen</>
            : <><Store size={15} /> Zum Händlerbereich hinzufügen</>}
      </button>
      {vehicleId != null && (
        <p className="text-xs text-emerald-700 mt-1.5">Als Beobachtung im Händlerbestand angelegt.</p>
      )}
      {error && <p className="text-xs text-red-600 mt-1.5">{error}</p>}
    </div>
  )
}

function KaufCheckReport({
  result,
  checkId,
  chatKey,
  form,
  ohneSpeicherung = false,
}: {
  result: KaufCheckResult
  checkId?: number
  ohneSpeicherung?: boolean
  chatKey: string
  form: KaufCheckForm
}) {
  const empf = result.empfehlung?.toLowerCase() ?? 'unbekannt'
  const basisStyle = EMPFEHLUNG_CONFIG[empf] ?? EMPFEHLUNG_CONFIG.unbekannt
  // N18: strukturiertes Backend-Signal (technik_datenluecke) -> neutrale Hinweisbox
  // ohne grünen Kaufhaken. Der Text bleibt empfehlung_anzeige/-hinweis des Backends.
  const recStyle = istTechnikEingeschraenkt(result)
    ? {
        ...basisStyle, ...NEUTRALE_BOX,
        icon: <Info size={24} className="text-slate-500 shrink-0 mt-0.5" />,
      }
    : basisStyle
  const subtitle = fahrzeugTitel(result, form)
  const bedingt = istBedingteEmpfehlung(result.empfehlung) && !istTechnikEingeschraenkt(result)
  const naechsterSchritt = bedingt
    ? wichtigsterSchritt(offenePunkte(result.kaufaktionen, result.insights))
    : null
  const bedingung = bedingt ? empfehlungsBedingung(result.empfehlung) : null
  // Nennt der Prüfpunkt dieselbe Sache wie die Bedingung, erscheint er nicht doppelt.
  const zusatzpunkt = naechsterSchritt && !bedingung?.wort.test(naechsterSchritt) ? naechsterSchritt : null

  // Phase 1: nur die je Entscheidung referenzierten Insights (Backend-validiert).
  const risikoInsights = insightsByIds(result.insights, result.risiko_evidence_ids)
  // RC1: was schon als Risiko erscheint, erklärt die Empfehlung nicht — keine
  // doppelten Karten unter "Warum diese Empfehlung?" und "Warum diese Risiken?".
  const risikoIds = new Set(risikoInsights.map((i) => i.id))
  const empfehlungInsights = insightsByIds(result.insights, result.empfehlung_evidence_ids)
    .filter((i) => !risikoIds.has(i.id))
  const preisInsights = insightsByIds(result.insights, result.preis_evidence_ids)
  const marktanalyse = marktanalyseOf(result.insights)
  // Sprunglink nur, wenn die Preisübersicht mehr zeigt als Angebotspreis und Status.
  const hatPreisdetails = result.research_status === 'completed_no_market'
    || result.marktpreis_min != null || result.marktpreis_max != null || marktanalyse?.median_eur != null
  // §29: IDs, die bereits in den eigenständigen "Warum"-Blöcken stehen — Key
  // Findings rendern dieselbe Insight-Karte nicht nochmal komplett.
  const shownInsightIds = new Set([
    ...empfehlungInsights.map((i) => i.id),
    ...preisInsights.map((i) => i.id),
    ...risikoInsights.map((i) => i.id),
  ])

  return (
    <div id="kauf-result" className="kc-ergebnis mt-10 space-y-4">
      <p className="text-[11px] font-bold tracking-[0.22em] uppercase text-[#a49c92]">Analyse-Ergebnis</p>

      {/* 1) Fahrzeug + finale Kaufentscheidung. Die Empfehlung ist das alleinige
          Hauptsignal — kein gleichwertiges Preis-Badge mehr daneben (§3); der
          Marktpreis bekommt weiter unten sein eigenes Modul. */}
      <div className={`rounded-2xl p-4 sm:p-6 border ${bedingt ? 'bg-white border-amber-300' : recStyle.bg}`}>
        {subtitle && (
          <h2 className="mb-3 border-b border-black/10 pb-3 text-lg font-bold leading-snug text-gray-900">{subtitle}</h2>
        )}
        {/* Bei Vorbehalt tritt das Symbol der Empfehlung zurück: klein und grau. */}
        <div className={`flex items-start ${bedingt ? 'gap-2 [&>svg]:h-[18px] [&>svg]:w-[18px] [&>svg]:text-gray-500' : 'gap-3.5'}`}>
          {recStyle.icon}
          <div className="min-w-0 flex-1">
            <p className={`text-[11px] font-bold uppercase tracking-[0.18em] mb-1 ${bedingt ? 'text-gray-600' : recStyle.label_cls}`}>
              {bedingt ? 'Bedingte Empfehlung' : 'Kaufempfehlung'}
            </p>
            <p className={bedingt
              ? 'text-lg font-bold leading-tight text-gray-900'
              : `text-xl sm:text-2xl font-bold tracking-[-0.01em] leading-tight ${recStyle.label_cls}`}>
              {/* Backend-Entscheidung (app/empfehlungs_policy.py) hat Vorrang: bei
                  eingeschränkter Fahrzeugidentität steht hier "Analyse
                  eingeschränkt – …" statt eines generischen "Unbekannt". Alte
                  gespeicherte Checks ohne dieses Feld fallen auf das Label zurück. */}
              {result.empfehlung_anzeige || recStyle.label}
            </p>
          </div>
        </div>
        {bedingt && (
          <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5">
            <AlertTriangle size={20} aria-hidden="true" className="mt-0.5 shrink-0 text-amber-700" />
            <div className="min-w-0">
              <p className="text-base font-bold leading-snug text-amber-900">{bedingung?.titel ?? 'Vor dem Kauf prüfen'}</p>
              {bedingung?.art === 'preis' && (
                <p className="mt-0.5 text-sm font-medium leading-snug text-gray-900">
                  Marktpreis: {marktpreisStatus(result) ?? 'Nicht bewertbar'}
                </p>
              )}
              {zusatzpunkt && (
                <p className="mt-0.5 text-sm font-medium leading-snug text-gray-900">
                  {bedingung ? `Außerdem offen: ${zusatzpunkt}` : zusatzpunkt}
                </p>
              )}
            </div>
          </div>
        )}
        {result.empfehlung_hinweis && (
          <p className="mt-2 text-sm text-gray-700">{result.empfehlung_hinweis}</p>
        )}
        {bedingung?.art !== 'preis' && <PreisDimensionZeile result={result} />}
        {hatPreisdetails && (
          <a
            href="#kc-preis"
            onClick={(e) => { e.preventDefault(); springeZuId('kc-preis') }}
            className="mt-1 inline-flex items-center gap-1 rounded py-0.5 text-sm font-medium text-blue-700 hover:text-blue-900"
          >
            Preisdetails ansehen <ArrowRight size={13} aria-hidden="true" />
          </a>
        )}
        <DatenbasisZeile datenbasis={result.datenbasis} />
      </div>

      {/* 2) Offene Punkte zu diesem Fahrzeug und direkte Wege in die Prüflisten. */}
      <VorDemKaufKlaeren kaufaktionen={result.kaufaktionen} insights={result.insights} />
      <PruefSpruenge kaufaktionen={result.kaufaktionen} />

      {/* 3) Angebotspreis, Stand der Preisbewertung, grobe KI-Schätzung. */}
      <MarktpreisModul result={result} marktanalyse={marktanalyse} angebotspreis={form.preis} />
      {preisInsights.length > 0 && (
        <div className="px-1">
          <EvidenceWhy label="Warum diese Preisbewertung?" insights={preisInsights} />
        </div>
      )}

      {(result.empfehlung_gruende?.length ?? 0) > 0 ? (
        <div className="px-1">
          <EmpfehlungsGruende gruende={result.empfehlung_gruende ?? []} />
          {empfehlungInsights.length > 0 && (
            <EvidenceWhy label="Belege zur Empfehlung" insights={empfehlungInsights} />
          )}
        </div>
      ) : empfehlungInsights.length > 0 && (
        <div className="px-1">
          <EvidenceWhy label="Warum diese Empfehlung?" insights={empfehlungInsights} />
        </div>
      )}

      {/* Phase 5: Dealer-Übernahme — nur für Händler-Konten, nur bei gespeichertem Check. */}
      <DealerAddButton checkId={checkId} />

      {/* 4) Die vier Prüflisten (P1-3, Kernfeature). */}
      <PruefplanBereich kaufaktionen={result.kaufaktionen} insights={result.insights} checkId={checkId} fahrzeug={form} />

      {/* Konkrete Erkenntnisse / Risiken. */}
      <KeyFindings findings={result.key_findings} insights={result.insights} shownInsightIds={shownInsightIds} />
      {risikoInsights.length > 0 && (
        <div className="px-1">
          <p className="text-[11px] font-bold tracking-[0.22em] uppercase text-[#a49c92] mb-2">
            {result.risiko_titel ?? 'Relevante Risiken und Hinweise'}
          </p>
          <EvidenceWhy label="Warum diese Risiken?" insights={risikoInsights} />
        </div>
      )}

      {/* 5) Laufleistung & Wartung (P2-5) — rendert sich selbst weg, wenn nichts vorliegt. */}
      <LaufleistungKarte kontext={result.laufleistungskontext} />

      {/* 6) Fahrzeug-/Datenkontext (P1-4 + Web-Identität bei DB-Miss). */}
      <FahrzeugprofilKarte
        fahrzeugkontext={result.fahrzeugkontext}
        webIdentitaet={result.web_identitaet}
        vehicleIdentity={result.vehicle_identity}
      />

      {/* 7) Ausführliche Analyse — unverändert vollständig, standardmäßig eingeklappt. */}
      <CollapsibleReport bericht={result.bericht} title="Ausführliche Analyse anzeigen" />

      {/* 8) Quellen. */}
      <SourceBadge meta={{ source: result.quelle as never, trust_level: result.vertrauen as never, belege: result.belege }} />

      {/* 9) Analyse-Chat. */}
      <AnalyseFrageChat
        key={chatKey}
        checkId={checkId}
        ohneSpeicherung={ohneSpeicherung}
      />
    </div>
  )
}

const inputCls =
  'w-full text-sm bg-white border border-[#e6e1da] rounded-xl px-3 py-2.5 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-200/70 transition-colors placeholder-gray-400'

function Field({
  label,
  required,
  children,
}: {
  label: string
  required?: boolean
  children: React.ReactNode
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-600 mb-1.5">
        {label}
        {required && <span className="text-red-400 ml-0.5">*</span>}
      </label>
      {children}
    </div>
  )
}
