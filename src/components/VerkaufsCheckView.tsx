import { useEffect, useRef, useState, useCallback } from 'react'
import { TrendingUp, ImagePlus, X, Loader2, Clock, History, ChevronDown } from 'lucide-react'
import { runVerkaufsCheck, apiSaveCheck, apiGetCheck, PaymentRequiredError } from '../api/client'
import SourceBadge from './SourceBadge'
import AnalyseFrageChat from './AnalyseFrageChat'
import HistorieHinweis from './HistorieHinweis'
import CheckSpeicherHinweis from './CheckSpeicherHinweis'
import { LaufUnklarError, neueLaufId, type SpeicherZustand } from '../api/lauf'
import { SpeicherFehler, speicherHinweis, type SpeicherFehlerArt } from '../api/historie'
import EvidenceWhy, { insightsByIds } from './EvidenceWhy'
import KeyFindings from './KeyFindings'
import InseratPanel from './InseratPanel'
import VerkaufsPlan from './VerkaufsPlan'
import { formatiereHuEingabe } from './huEingabe'
import { marktanalyseOf, VerkaufMarketMetrics, NextSteps, CollapsibleReport, ResearchFailedCard, DeepeningStatus } from './ResultSummary'
import type { VerkaufsCheckForm, VerkaufsCheckResult, SavedVerkaufsCheck } from '../types'
import { useAuth } from '../context/AuthContext'
import PurchaseGate, { PaymentReturnHinweis, usePaymentReturn } from './PurchaseGate'
import { KiPreisschaetzungKarte } from './KiPreisschaetzungKarte'

const ZUSTAND_OPTIONS = [
  { value: 'sehr_gut', label: 'Sehr gut', desc: 'Kaum Gebrauchsspuren, gepflegt' },
  { value: 'gut', label: 'Gut', desc: 'Normale Gebrauchsspuren' },
  { value: 'maengel', label: 'Mit Mängeln', desc: 'Sichtbare Schäden oder Defekte' },
  { value: 'bastler', label: 'Bastlerfahrzeug', desc: 'Nicht fahrbereit / starke Mängel' },
]

const EMPTY: VerkaufsCheckForm = {
  marke: '',
  modell: '',
  baujahr: new Date().getFullYear() - 3,
  kilometerstand: 0,
  motor: '',
  ausstattung: '',
  zustand: 'gut',
  kraftstoff: '',
  getriebe: '',
  farbe: '',
  preisVorstellung: '',
  maengel: '',
  inseratText: '',
  unfallfrei: '',
  vorbesitzer: '',
  tuevBis: '',
  scheckheft: false,
  // RC1: optionale Zusatzangaben
  erstzulassung: '',
  variante: '',
  karosserie: '',
  antrieb: '',
  schluessel: '',
  letzterServiceDatum: '',
  letzterServiceKm: '',
  wartungsnachweise: '',
  zweiterRadsatz: false,
  reifenZustand: '',
  importStatus: '',
  tuning: '',
  vorschaeden: '',
  zustandInnen: '',
  zustandAussen: '',
  technischeMaengel: '',
  optischeMaengel: '',
  plz: '',
  verkaufsziel: '',
  preisUntergrenze: '',
}

const ZIEL_OPTIONS = [
  { value: 'schnell', label: 'Schnell verkaufen', desc: 'Zügig, dafür defensiver Preis' },
  { value: 'ausgewogen', label: 'Ausgewogen', desc: 'Realistischer Preis, etwas Spielraum' },
  { value: 'maximal', label: 'Möglichst hoher Preis', desc: 'Mehr Geduld nötig' },
]

interface VerkaufsCheckViewProps {
  savedCheck?: SavedVerkaufsCheck | null
  onCheckSaved?: () => void
  onClearSaved?: () => void
}

export default function VerkaufsCheckView({ savedCheck, onCheckSaved, onClearSaved }: VerkaufsCheckViewProps) {
  const [form, setForm] = useState<VerkaufsCheckForm>(EMPTY)
  const [images, setImages] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<VerkaufsCheckResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [paymentRequired, setPaymentRequired] = useState(false)

  // Rueckkehr von Stripe: `?payment=success` ist KEIN Zahlungsnachweis, sondern
  // nur das Signal, den Kontingentstand beim Server nachzufragen. Ist er da,
  // verschwindet das Kauf-Gate; sonst bleibt es sichtbar.
  const { refreshUser } = useAuth()
  const zahlungZustand = usePaymentReturn('verkaufscheck', useCallback(() => {
    setPaymentRequired(false)
    refreshUser()
  }, [refreshUser]))
  const [showMore, setShowMore] = useState(false)
  // Check-ID für die Persistenz der Analyse-Rückfragen (analog Kauf-Check):
  // frisch erstellt → ID trifft nach dem Speichern ein; runId hält den Chat stabil.
  const [freshCheckId, setFreshCheckId] = useState<number | undefined>(undefined)
  // HIST-1: Speichern im Verlauf fehlgeschlagen. Das Ergebnis bleibt sichtbar; kein Retry.
  const [speicherFehler, setSpeicherFehler] = useState<SpeicherFehlerArt | null>(null)
  // Nummer des laufenden Checks: späte Speicher-Antworten eines älteren Laufs ändern nichts.
  const speicherLaufRef = useRef(0)
  // HIST-2A: Lauf, dessen Speicherung der Server NICHT bestätigt hat (oder Ausgang unklar).
  const [laufInfo, setLaufInfo] = useState<{ laufId: string; zustand: SpeicherZustand } | null>(null)
  const [runId, setRunId] = useState(0)

  // Gespeicherten Check laden
  useEffect(() => {
    if (savedCheck) {
      // Alte Checks besitzen die neuen (Phase-4-)Felder nicht -> mit EMPTY mergen,
      // damit alle Inputs kontrolliert bleiben (kein undefined -> React-Warnung).
      setForm({ ...EMPTY, ...savedCheck.eingabe })
      setResult(savedCheck.ergebnis)
      setError(null)
      setTimeout(
        () => document.getElementById('verk-result')?.scrollIntoView({ behavior: 'smooth' }),
        100
      )
    } else {
      setForm(EMPTY)
      setResult(null)
      setError(null)
    }
  }, [savedCheck])

  function set<K extends keyof VerkaufsCheckForm>(key: K, value: VerkaufsCheckForm[K]) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  function addImages(e: React.ChangeEvent<HTMLInputElement>) {
    Array.from(e.target.files ?? []).forEach((file) => {
      const reader = new FileReader()
      reader.onload = () => setImages((prev) => [...prev, reader.result as string])
      reader.readAsDataURL(file)
    })
    e.target.value = ''
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    await runCheck()
  }

  // §31: synchroner Re-Entrancy-Schutz — siehe KaufCheckView.tsx für Begründung
  // (React-State `loading` wird erst nach dem nächsten Re-Render sichtbar).
  const submittingRef = useRef(false)

  // HIST-2A: gespeicherten Check des Laufs anzeigen (nach Statusabfrage oder Speichern).
  function zeigeGespeichertenCheck(checkId: number) {
    const meinLauf = speicherLaufRef.current
    apiGetCheck(checkId).then(
      (full) => {
        if (speicherLaufRef.current !== meinLauf) return
        setResult(full.ergebnis as unknown as VerkaufsCheckResult)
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
      const res = await runVerkaufsCheck(form, images, retry, laufId)
      setResult(res)
      setTimeout(
        () => document.getElementById('verk-result')?.scrollIntoView({ behavior: 'smooth' }),
        100
      )
      // §4: Bei research_failed KEINEN Check speichern (Kontingent erstattet).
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
      apiSaveCheck('verkauf', titel, form, res, res.lauf_id)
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
      <div className="pointer-events-none absolute inset-x-0 top-0 h-80 overflow-hidden">
        <div className="ez-aurora absolute left-1/2 -translate-x-1/2 -top-40 w-[720px] h-[440px] rounded-full"
          style={{ background: 'radial-gradient(circle, rgba(34,197,94,0.09) 0%, transparent 68%)' }} />
      </div>

      <div className="ez-rise ez-page relative px-4 sm:px-6 py-10">
        {/* Hero */}
        <div className="mb-8">
          <div className="flex items-center gap-2.5 mb-5">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-green-500/10 border border-green-400/25 text-green-600">
              <TrendingUp size={12} />
            </span>
            <span className="text-[11px] font-bold tracking-[0.22em] uppercase text-gray-500">ENFAL · VerkaufsCheck</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 tracking-[-0.03em] leading-[1.0]">
            Dein Auto
            <br />
            <span className="text-gray-400">klug verkaufen.</span>
          </h1>
        </div>

        {/* Banner für gespeicherten Check */}
        {savedCheck && (
          <div className="mb-6 bg-green-50 border border-green-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm text-green-700">
              <History size={15} />
              <span>Gespeicherter Check</span>
            </div>
            <button
              onClick={onClearSaved}
              className="text-sm font-medium text-green-600 hover:text-green-800 transition-colors whitespace-nowrap"
            >
              Neue Prüfung →
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="bg-white border border-[#e6e1da] rounded-2xl p-6 space-y-5 shadow-[0_16px_36px_-24px_rgba(40,25,10,0.28)]">
            <p className="text-[11px] font-bold tracking-[0.12em] uppercase text-[#a49c92]">Dein Fahrzeug</p>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Marke" required>
                <input className={inputCls} value={form.marke}
                  onChange={(e) => set('marke', e.target.value)} placeholder="z. B. VW" required />
              </Field>
              <Field label="Modell" required>
                <input className={inputCls} value={form.modell}
                  onChange={(e) => set('modell', e.target.value)} placeholder="z. B. Golf GTI" required />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Baujahr" required>
                <input className={inputCls} type="number" min={1980} max={new Date().getFullYear() + 1}
                  value={form.baujahr} onChange={(e) => set('baujahr', parseInt(e.target.value))} required />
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
                placeholder="z. B. 2.0 TSI 245 PS, Benzin, DSG" />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Kraftstoff">
                <select className={inputCls} value={form.kraftstoff}
                  onChange={(e) => set('kraftstoff', e.target.value)}>
                  <option value="">Nicht angegeben</option>
                  <option value="Benzin">Benzin</option>
                  <option value="Diesel">Diesel</option>
                  <option value="Hybrid">Hybrid</option>
                  <option value="Elektro">Elektro</option>
                  <option value="LPG/CNG">LPG/CNG</option>
                </select>
              </Field>
              <Field label="Getriebe">
                <select className={inputCls} value={form.getriebe}
                  onChange={(e) => set('getriebe', e.target.value)}>
                  <option value="">Nicht angegeben</option>
                  <option value="Automatik">Automatik</option>
                  <option value="Schaltgetriebe">Schaltgetriebe</option>
                </select>
              </Field>
            </div>
            <Field label="Deine Preisvorstellung">
              <div className="relative">
                <input className={inputCls + ' pr-8'} type="number" min={0}
                  value={form.preisVorstellung}
                  onChange={(e) => set('preisVorstellung', e.target.value ? parseInt(e.target.value) : '')}
                  placeholder="z. B. 25.900" />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">€</span>
              </div>
            </Field>
            <Field label="Ausstattung">
              <textarea className={inputCls + ' resize-none'} rows={2} value={form.ausstattung}
                onChange={(e) => set('ausstattung', e.target.value)}
                placeholder="z. B. Navi, Sport-Sitze, Keyless (kommagetrennt)" />
            </Field>
            <Field label="Dein Verkaufsziel">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {ZIEL_OPTIONS.map((opt) => (
                  <button key={opt.value} type="button"
                    onClick={() => set('verkaufsziel',
                      (form.verkaufsziel === opt.value ? '' : opt.value) as VerkaufsCheckForm['verkaufsziel'])}
                    className={`text-left p-3 rounded-xl border text-sm transition-colors ${
                      form.verkaufsziel === opt.value
                        ? 'border-green-500 bg-green-50 text-green-700'
                        : 'border-[#e6e1da] hover:border-gray-300 text-gray-700'
                    }`}>
                    <p className="font-medium">{opt.label}</p>
                    <p className={`text-xs mt-0.5 ${form.verkaufsziel === opt.value ? 'text-green-600/80' : 'text-gray-400'}`}>
                      {opt.desc}
                    </p>
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Fahrzeugzustand" required>
              <div className="grid grid-cols-2 gap-2">
                {ZUSTAND_OPTIONS.map((opt) => (
                  <button key={opt.value} type="button" onClick={() => set('zustand', opt.value)}
                    className={`text-left p-3 rounded-xl border text-sm transition-colors ${
                      form.zustand === opt.value
                        ? 'border-green-500 bg-green-50 text-green-700'
                        : 'border-[#e6e1da] hover:border-gray-300 text-gray-700'
                    }`}>
                    <p className="font-medium">{opt.label}</p>
                    <p className={`text-xs mt-0.5 ${form.zustand === opt.value ? 'text-green-600/80' : 'text-gray-400'}`}>
                      {opt.desc}
                    </p>
                  </button>
                ))}
              </div>
            </Field>

            <button
              type="button"
              onClick={() => setShowMore((v) => !v)}
              className="flex items-center gap-1.5 text-sm text-green-600 hover:text-green-700 font-medium"
            >
              <ChevronDown size={15} className={`transition-transform ${showMore ? 'rotate-180' : ''}`} />
              Weitere Angaben (optional, verbessern dein Ergebnis)
            </button>

            {showMore && (
              <div className="grid grid-cols-2 gap-4 pt-1">
                <Field label="Unfallfrei">
                  <select className={inputCls} value={form.unfallfrei}
                    onChange={(e) => set('unfallfrei', e.target.value as VerkaufsCheckForm['unfallfrei'])}>
                    <option value="">Nicht angegeben</option>
                    <option value="ja">Ja, unfallfrei</option>
                    <option value="nein">Unfallschaden vorhanden</option>
                    <option value="unbekannt">Unklar</option>
                  </select>
                </Field>
                <Field label="Anzahl Vorbesitzer">
                  <input className={inputCls} type="number" min={0} value={form.vorbesitzer}
                    onChange={(e) => set('vorbesitzer', e.target.value ? parseInt(e.target.value) : '')}
                    placeholder="z. B. 1" />
                </Field>
                <Field label="TÜV bis">
                  <input className={inputCls} value={form.tuevBis}
                    onChange={(e) => set('tuevBis', e.target.value)}
                    onBlur={(e) => set('tuevBis', formatiereHuEingabe(e.target.value))}
                    placeholder="z. B. 06/2027" />
                </Field>
                <Field label="Farbe">
                  <input className={inputCls} value={form.farbe}
                    onChange={(e) => set('farbe', e.target.value)}
                    placeholder="z. B. Obsidianschwarz" />
                </Field>
                <div className="flex items-end pb-2.5">
                  <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
                    <input type="checkbox" checked={form.scheckheft}
                      onChange={(e) => set('scheckheft', e.target.checked)} />
                    Scheckheftgepflegt
                  </label>
                </div>
                <Field label="Erstzulassung">
                  <input className={inputCls} value={form.erstzulassung}
                    onChange={(e) => set('erstzulassung', e.target.value)}
                    onBlur={(e) => set('erstzulassung', formatiereHuEingabe(e.target.value))}
                    placeholder="z. B. 03/2018" />
                </Field>
                <Field label="Variante / Ausstattungslinie">
                  <input className={inputCls} value={form.variante}
                    onChange={(e) => set('variante', e.target.value)} placeholder="z. B. GTI Performance" />
                </Field>
                <Field label="Karosserie">
                  <input className={inputCls} value={form.karosserie}
                    onChange={(e) => set('karosserie', e.target.value)} placeholder="z. B. Schrägheck" />
                </Field>
                <Field label="Antrieb">
                  <select className={inputCls} value={form.antrieb}
                    onChange={(e) => set('antrieb', e.target.value)}>
                    <option value="">Nicht angegeben</option>
                    <option value="Front">Frontantrieb</option>
                    <option value="Heck">Heckantrieb</option>
                    <option value="Allrad">Allradantrieb</option>
                  </select>
                </Field>
                <Field label="Anzahl Schlüssel">
                  <input className={inputCls} type="number" min={0} max={10} value={form.schluessel}
                    onChange={(e) => set('schluessel', e.target.value ? parseInt(e.target.value) : '')}
                    placeholder="z. B. 2" />
                </Field>
                <Field label="Letzter Service (Monat/Jahr)">
                  <input className={inputCls} value={form.letzterServiceDatum}
                    onChange={(e) => set('letzterServiceDatum', e.target.value)}
                    onBlur={(e) => set('letzterServiceDatum', formatiereHuEingabe(e.target.value))}
                    placeholder="z. B. 03/2026" />
                </Field>
                <Field label="Kilometerstand beim letzten Service">
                  <input className={inputCls} type="number" min={0} value={form.letzterServiceKm}
                    onChange={(e) => set('letzterServiceKm', e.target.value ? parseInt(e.target.value) : '')}
                    placeholder="z. B. 88000" />
                </Field>
                <Field label="Service-/Wartungsnachweise">
                  <select className={inputCls} value={form.wartungsnachweise}
                    onChange={(e) => set('wartungsnachweise', e.target.value as VerkaufsCheckForm['wartungsnachweise'])}>
                    <option value="">Nicht angegeben</option>
                    <option value="vollstaendig">Vollständig vorhanden</option>
                    <option value="teilweise">Teilweise vorhanden</option>
                    <option value="keine">Keine vorhanden</option>
                  </select>
                </Field>
                <Field label="Reifenzustand">
                  <select className={inputCls} value={form.reifenZustand}
                    onChange={(e) => set('reifenZustand', e.target.value as VerkaufsCheckForm['reifenZustand'])}>
                    <option value="">Nicht angegeben</option>
                    <option value="neuwertig">Neuwertig</option>
                    <option value="gut">Gut</option>
                    <option value="mittel">Mittleres Profil</option>
                    <option value="abgefahren">Abgefahren</option>
                  </select>
                </Field>
                <Field label="Zustand außen">
                  <select className={inputCls} value={form.zustandAussen}
                    onChange={(e) => set('zustandAussen', e.target.value as VerkaufsCheckForm['zustandAussen'])}>
                    <option value="">Nicht angegeben</option>
                    <option value="sehr_gut">Sehr gut</option>
                    <option value="gut">Gut</option>
                    <option value="gebrauchsspuren">Gebrauchsspuren</option>
                    <option value="maengel">Mit Mängeln</option>
                  </select>
                </Field>
                <Field label="Zustand innen">
                  <select className={inputCls} value={form.zustandInnen}
                    onChange={(e) => set('zustandInnen', e.target.value as VerkaufsCheckForm['zustandInnen'])}>
                    <option value="">Nicht angegeben</option>
                    <option value="sehr_gut">Sehr gut</option>
                    <option value="gut">Gut</option>
                    <option value="gebrauchsspuren">Gebrauchsspuren</option>
                    <option value="maengel">Mit Mängeln</option>
                  </select>
                </Field>
                <Field label="Import / Reimport">
                  <select className={inputCls} value={form.importStatus}
                    onChange={(e) => set('importStatus', e.target.value as VerkaufsCheckForm['importStatus'])}>
                    <option value="">Nicht angegeben</option>
                    <option value="nein">Deutsches Fahrzeug</option>
                    <option value="import">Import</option>
                    <option value="reimport">Reimport</option>
                  </select>
                </Field>
                <Field label="Preisuntergrenze (nur für dich)">
                  <div className="relative">
                    <input className={inputCls + ' pr-8'} type="number" min={0} value={form.preisUntergrenze}
                      onChange={(e) => set('preisUntergrenze', e.target.value ? parseInt(e.target.value) : '')}
                      placeholder="z. B. 18.000" />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">€</span>
                  </div>
                </Field>
                <Field label="PLZ (Verkaufsregion)">
                  <input className={inputCls} value={form.plz} maxLength={10}
                    onChange={(e) => set('plz', e.target.value)} placeholder="z. B. 45127" />
                </Field>
                <div className="flex items-end pb-2.5">
                  <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
                    <input type="checkbox" checked={form.zweiterRadsatz}
                      onChange={(e) => set('zweiterRadsatz', e.target.checked)} />
                    Zweiter Radsatz vorhanden
                  </label>
                </div>
                <div className="col-span-2">
                  <Field label="Technische Mängel">
                    <input className={inputCls} value={form.technischeMaengel}
                      onChange={(e) => set('technischeMaengel', e.target.value)}
                      placeholder="z. B. Klimaanlage kühlt schwach (kommagetrennt)" />
                  </Field>
                </div>
                <div className="col-span-2">
                  <Field label="Optische Mängel">
                    <input className={inputCls} value={form.optischeMaengel}
                      onChange={(e) => set('optischeMaengel', e.target.value)}
                      placeholder="z. B. Steinschläge Front, Kratzer Felge (kommagetrennt)" />
                  </Field>
                </div>
                <div className="col-span-2">
                  <Field label="Nachlackierungen / bekannte Vorschäden">
                    <input className={inputCls} value={form.vorschaeden}
                      onChange={(e) => set('vorschaeden', e.target.value)}
                      placeholder="z. B. Heckstoßstange nachlackiert" />
                  </Field>
                </div>
                <div className="col-span-2">
                  <Field label="Tuning / Umbauten">
                    <input className={inputCls} value={form.tuning}
                      onChange={(e) => set('tuning', e.target.value)}
                      placeholder="z. B. Tieferlegungsfedern, eingetragen" />
                  </Field>
                </div>
                <div className="col-span-2">
                  <Field label="Weitere bekannte Mängel">
                    <input className={inputCls} value={form.maengel}
                      onChange={(e) => set('maengel', e.target.value)}
                      placeholder="Alles, was oben nicht passt (kommagetrennt)" />
                  </Field>
                </div>
                <div className="col-span-2">
                  <Field label="Beschreibungstext deines Inserats">
                    <textarea className={inputCls + ' resize-none'} rows={3} value={form.inseratText}
                      onChange={(e) => set('inseratText', e.target.value)}
                      placeholder="Falls du schon einen Beschreibungstext hast, hier einfügen. ENFAL prüft ihn auf Widersprüche und Vollständigkeit." />
                  </Field>
                </div>
              </div>
            )}
          </div>

          {!savedCheck && (
            <div className="bg-white border border-[#e6e1da] rounded-2xl p-6 shadow-[0_16px_36px_-24px_rgba(40,25,10,0.28)]">
              <p className="text-[11px] font-bold tracking-[0.12em] uppercase text-[#a49c92] mb-1">Fotos (optional)</p>
              <p className="text-xs text-gray-500 mb-4">Fotos helfen bei der Zustandsbewertung.</p>
              <div className="flex flex-wrap gap-2">
                {images.map((img, i) => (
                  <div key={i} className="relative">
                    <img src={img} className="w-20 h-20 object-cover rounded-xl border border-gray-200" alt={`Foto ${i + 1}`} />
                    <button type="button" onClick={() => setImages(images.filter((_, j) => j !== i))}
                      className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-gray-800 rounded-full flex items-center justify-center">
                      <X size={11} className="text-white" />
                    </button>
                  </div>
                ))}
                <label className="w-20 h-20 flex flex-col items-center justify-center border-2 border-dashed border-gray-200 rounded-xl cursor-pointer hover:border-gray-300 transition-colors">
                  <ImagePlus size={18} className="text-gray-400" />
                  <span className="text-xs text-gray-400 mt-1">Foto</span>
                  <input type="file" accept="image/*" multiple className="hidden" onChange={addImages} />
                </label>
              </div>
            </div>
          )}

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">{error}</div>
          )}

          <PaymentReturnHinweis zustand={zahlungZustand} />

          {paymentRequired && (
            <PurchaseGate produkt="verkaufscheck" onSchliessen={() => setPaymentRequired(false)} />
          )}

          {!savedCheck && (
            <button type="submit" disabled={loading}
              className="w-full py-3.5 text-white rounded-xl font-semibold text-sm transition-all disabled:opacity-40 disabled:saturate-50 flex items-center justify-center gap-2"
              style={{ background: 'linear-gradient(180deg, #22c55e 0%, #16a34a 100%)', boxShadow: '0 10px 24px -8px rgba(22,163,74,0.5), inset 0 1px 0 rgba(255,255,255,0.3)' }}>
              {loading
                ? <><Loader2 size={16} className="animate-spin" /> Analysiere dein Fahrzeug…</>
                : <><TrendingUp size={16} /> Verkauf vorbereiten</>}
            </button>
          )}
        </form>

        {loading && !result && (
          <>
            <DeepeningStatus />
            <ReportSkeleton />
          </>
        )}
        {laufInfo && !savedCheck && (
          <CheckSpeicherHinweis
            key={laufInfo.laufId + laufInfo.zustand}
            typ='verkauf'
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
            <VerkaufsReport
              result={result}
              form={form}
              checkId={savedCheck ? savedCheck.id : freshCheckId}
              chatKey={savedCheck ? `saved-${savedCheck.id}` : `fresh-${runId}`}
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
      <div className={`${cardCls} space-y-4`}>
        <div className="ez-skeleton h-2.5 w-24 rounded" />
        <div className="grid grid-cols-3 gap-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="ez-skeleton h-24 rounded-xl" />
          ))}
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

function VerkaufsReport({
  result,
  form,
  checkId,
  chatKey,
  ohneSpeicherung = false,
}: {
  result: VerkaufsCheckResult
  form: VerkaufsCheckForm
  checkId?: number
  ohneSpeicherung?: boolean
  chatKey: string
}) {
  const hasPreise = result.schnellverkaufs_preis || result.empfohlener_preis || result.maximal_preis
  // RC1 Live-Closing: der neue Verkaufsplan ist die primäre UX (siehe
  // app/verkaufsplan.py). Ist er vorhanden, bleiben die alten Blöcke unten weg —
  // sie zeigten dieselbe Preisstrategie/Analyse ein zweites Mal (Live-Befund: nach
  // dem Plan erschienen erneut "Das solltest du wissen", ein zweites Inseratspaket
  // und der vollständige alte LLM-Bericht mit "(a) Marktvergleich" usw.).
  // Alte gespeicherte Checks ohne Plan zeigen weiterhin das bisherige Layout —
  // reine Backward Compatibility, keine Datenmigration nötig.
  const hatPlan = Boolean(result.verkaufsplan)

  // Phase 1: nur die je Entscheidung referenzierten Insights (Backend-validiert).
  const preisInsights = insightsByIds(result.insights, result.preis_evidence_ids)
  const strategieInsights = insightsByIds(result.insights, result.strategie_evidence_ids)
  const argumentInsights = insightsByIds(result.insights, result.argument_evidence_ids)
  const marktanalyse = marktanalyseOf(result.insights)
  // §29: Key Findings rendern VOR "Warum diese Strategie?"/"Warum diese Verkaufs-
  // argumente?" — hier zählt nur, was bereits im "Warum dieser Preis?"-Block darüber
  // steht (Backend dedupt strategie_evidence_ids zusätzlich gegen preis_evidence_ids).
  const shownInsightIds = new Set(preisInsights.map((i) => i.id))

  return (
    <div id="verk-result" className="mt-10 space-y-4">
      <p className="text-[11px] font-bold tracking-[0.22em] uppercase text-[#a49c92]">Analyse-Ergebnis</p>

      {/* Phase 3: Preisstrategie kompakt — Spanne + Marktmedian + Datenqualität.
          Nur im Alt-Layout: der neue Plan hat seine eigene Marktorientierung. */}
      {!hatPlan && hasPreise && (
        <div className="bg-white border border-[#e6e1da] rounded-2xl p-6 shadow-[0_16px_36px_-24px_rgba(40,25,10,0.28)]">
          <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-4">Preisstrategie</p>
          <div className="grid grid-cols-3 gap-3">
            <PriceCard label="Schnellverkauf" subtitle="Zügiger Verkauf" price={result.schnellverkaufs_preis} kategorie={result.verkaufsdauer_schnell} variant="muted" />
            <PriceCard label="Empfohlen" subtitle="Bester Kompromiss" price={result.empfohlener_preis} kategorie={result.verkaufsdauer_empfohlen} variant="primary" />
            <PriceCard label="Maximum" subtitle="Oberes Marktende" price={result.maximal_preis} kategorie={result.verkaufsdauer_maximal} variant="muted" />
          </div>
          {(result.marktpreis_min || result.marktpreis_max) && (
            <p className="text-xs text-gray-400 mt-4">
              Marktpreis-Spanne (Referenz): {result.marktpreis_min?.toLocaleString('de-DE')} € – {result.marktpreis_max?.toLocaleString('de-DE')} €
            </p>
          )}
          <VerkaufMarketMetrics marktanalyse={marktanalyse} />
        </div>
      )}

      {/* RC1: Der Verkaufsfahrplan ersetzt die frühere "keine Marktdaten"-Karte.
          Die Marktorientierung ist dort ein eigener Abschnitt, der auch den
          ehrlichen Fallback trägt. Alte gespeicherte Checks haben den Plan nicht:
          für sie bleibt die neutrale Karte darunter. */}
      {/* Optionale grobe KI-Schätzung: eigener Block mit fester Kennzeichnung, kein
          Marktpreis; die deterministische Strategie darüber/darunter bleibt unberührt. */}
      <KiPreisschaetzungKarte schaetzung={result.ki_preisschaetzung} />

      {result.verkaufsplan && <VerkaufsPlan plan={result.verkaufsplan} />}

      {!hatPlan && !hasPreise && result.research_status === 'completed_no_market' && (
        <div className="bg-white border border-[#e6e1da] rounded-2xl p-6 shadow-[0_16px_36px_-24px_rgba(40,25,10,0.28)]">
          <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">Preisstrategie</p>
          <p className="text-sm text-gray-700 leading-relaxed">
            Keine belastbaren Marktdaten verfügbar: für dieses Fahrzeug ließ sich keine
            zuverlässige Preisspanne ermitteln.
          </p>
          <p className="mt-1 text-xs text-gray-500 leading-relaxed">
            Fahrzeug- und Zustandsanalyse, Inseratsbewertung und die Verkaufstipps unten sind davon
            unabhängig vollständig.
          </p>
        </div>
      )}

      {/* RC1 Live-Closing: nur im Alt-Layout — im neuen Plan trägt "Marktorientierung"
          bereits den Preisvergleich, eine zweite "Warum dieser Preis?"-Karte ohne
          sichtbaren Preis darüber wäre ein Dangling-Verweis. */}
      {!hatPlan && preisInsights.length > 0 && (
        <div className="px-1">
          <EvidenceWhy label="Warum dieser Preis?" insights={preisInsights} />
        </div>
      )}

      {/* Phase 2: "Das solltest du wissen" — nur im Alt-Layout. Der neue Plan
          deckt dieselben Erkenntnisse bereits über Werttreiber/Wertminderer und
          "Selbst prüfen" ab (inkl. aller Rückrufe, unabhängig von ihrer
          Datenqualität — siehe app/verkaufsplan.py::baue_pruefhinweise). */}
      {!hatPlan && (
        <KeyFindings findings={result.key_findings} insights={result.insights} shownInsightIds={shownInsightIds} />
      )}

      {/* "Was jetzt?" steht im Verkaufsfahrplan; für Alt-Checks bleibt die
          bisherige Ableitung aus den Key Findings. */}
      {!hatPlan && <NextSteps findings={result.key_findings} />}

      {/* Phase 4: "Dein Inserat" — deterministische Qualität + on-demand Optimierung.
          Im neuen Layout ohne die Qualitätskarte (die zeigt der Plan bereits unter
          "Inseratsqualität"), der Optimieren-Knopf bleibt in jedem Fall stehen. */}
      <InseratPanel
        analyse={result.listing_analyse}
        form={form}
        checkId={checkId}
        initial={result.inserat_optimierung}
        hideQualityCard={hatPlan}
      />

      {/* Vollständiger Bericht & Tipps — nur im Alt-Layout. Im neuen Layout bleibt
          der Freitext-Bericht Teil der gespeicherten Antwort (Claim-Sicherheit
          läuft unverändert darüber), wird aber nicht mehr zusätzlich gerendert:
          er dupliziert sonst den Plan mit "(a) Marktvergleich" / "(b) Preisspanne" /
          "(c) Preis-Optimierungstipps" / "(d) Verkaufsstrategie". */}
      {!hatPlan && (
        <CollapsibleReport bericht={result.bericht} title="Vollständige Analyse & Tipps anzeigen" />
      )}

      {!hatPlan && (strategieInsights.length > 0 || argumentInsights.length > 0) && (
        <div className="space-y-2 px-1">
          <EvidenceWhy label="Warum diese Strategie?" insights={strategieInsights} />
          <EvidenceWhy label="Warum diese Verkaufsargumente?" insights={argumentInsights} />
        </div>
      )}

      <SourceBadge meta={{ source: result.quelle as never, trust_level: result.vertrauen as never, belege: result.belege }} />

      <AnalyseFrageChat
        key={chatKey}
        checkId={checkId}
        ohneSpeicherung={ohneSpeicherung}
      />
    </div>
  )
}

function PriceCard({
  label, subtitle, price, kategorie, variant,
}: {
  label: string; subtitle: string; price?: number; kategorie?: string | null; variant: 'primary' | 'muted'
}) {
  return (
    <div className={`rounded-xl p-3 sm:p-4 text-center ${
      variant === 'primary'
        ? 'text-white'
        : 'bg-[#faf7f3] border border-[#e6e1da] text-gray-700'
    }`}
      style={variant === 'primary'
        ? { background: 'linear-gradient(180deg, #22c55e 0%, #16a34a 100%)', boxShadow: '0 14px 30px -12px rgba(22,163,74,0.55)' }
        : undefined}>
      <p className={`text-xs font-medium mb-1 ${variant === 'primary' ? 'text-green-100' : 'text-gray-500'}`}>
        {label}
      </p>
      <p className={`text-base sm:text-lg font-bold whitespace-nowrap ${variant === 'primary' ? 'text-white' : 'text-gray-900'}`}>
        {price ? `${price.toLocaleString('de-DE')} €` : '–'}
      </p>
      <p className={`text-xs mt-0.5 ${variant === 'primary' ? 'text-green-100/90' : 'text-gray-400'}`}>
        {subtitle}
      </p>
      {kategorie && (
        <p className={`text-xs mt-1 flex items-center justify-center gap-1 leading-tight ${variant === 'primary' ? 'text-green-100/80' : 'text-gray-400'}`}>
          <Clock size={10} className="shrink-0" /> {kategorie}
        </p>
      )}
    </div>
  )
}

const inputCls =
  'w-full text-sm bg-white border border-[#e6e1da] rounded-xl px-3 py-2.5 outline-none focus:border-green-400 focus:ring-2 focus:ring-green-200/70 transition-colors placeholder-gray-400'

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-600 mb-1.5">
        {label}{required && <span className="text-red-400 ml-0.5">*</span>}
      </label>
      {children}
    </div>
  )
}
