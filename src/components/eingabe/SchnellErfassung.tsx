import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ImagePlus, Mic, Square, Loader2, X, Check, Sparkles } from 'lucide-react'
import { apiEingabeAuslesen } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import { ladeUndVerkleinereBild } from './bildLaden'
import { useSpracheingabe } from './useSpracheingabe'
import {
  PRUEF_HINWEIS, anzeigeWert, angenommeneWerte, textAnhaengen, vorschlaegeAusAntwort,
  type EingabeZiel, type FeldSpez, type Vorschlag,
} from './eingabeLogik'

/**
 * „Schnell ausfüllen“: Inseratbild, Screenshot oder gesprochene Angaben → geprüfte
 * Vorschläge → der Nutzer kontrolliert, ändert oder verwirft jeden Wert → erst dann
 * landen sie im Formular. Abgeschickt wird nichts automatisch; das Formular bleibt
 * vollständig von Hand bedienbar.
 */

type Akzent = 'blue' | 'green' | 'orange'
const AKZENT: Record<Akzent, { knopf: string; ring: string; text: string; chipAn: string }> = {
  blue: { knopf: 'bg-blue-600 hover:bg-blue-700', ring: 'focus:border-blue-400 focus:ring-blue-200/70', text: 'text-blue-700', chipAn: 'bg-blue-50 border-blue-300 text-blue-800' },
  green: { knopf: 'bg-green-600 hover:bg-green-700', ring: 'focus:border-green-400 focus:ring-green-200/70', text: 'text-green-700', chipAn: 'bg-green-50 border-green-300 text-green-800' },
  orange: { knopf: 'bg-orange-500 hover:bg-orange-600', ring: 'focus:border-orange-400 focus:ring-orange-200/70', text: 'text-orange-700', chipAn: 'bg-orange-50 border-orange-300 text-orange-800' },
}

type Phase = 'start' | 'spricht' | 'laedt' | 'pruefen'

interface Props {
  ziel: EingabeZiel
  felder: FeldSpez[]
  akzent?: Akzent
  /** Was man einsprechen kann, als kurzes Beispiel. */
  sprachBeispiel: string
  onUebernehmen: (werte: Record<string, string | string[]>) => void
}

export default function SchnellErfassung({ ziel, felder, akzent = 'blue', sprachBeispiel, onUebernehmen }: Props) {
  const { user } = useAuth()
  const a = AKZENT[akzent]
  const [phase, setPhase] = useState<Phase>('start')
  const [fehler, setFehler] = useState('')
  const [bild, setBild] = useState<string | null>(null)
  const [gesprochen, setGesprochen] = useState('')
  const [vorschlaege, setVorschlaege] = useState<Vorschlag[]>([])
  const [uebernommen, setUebernommen] = useState<string[] | null>(null)
  const abbruch = useRef<AbortController | null>(null)
  const sprache = useSpracheingabe((t) => setGesprochen((alt) => textAnhaengen(alt, t)))

  const angemeldet = !!user

  function zuruecksetzen() {
    abbruch.current?.abort()
    sprache.stop()
    setPhase('start'); setBild(null); setGesprochen(''); setVorschlaege([]); setFehler('')
  }

  async function auswerten(eingabe: { bild: string } | { text: string }) {
    setFehler(''); setUebernommen(null); setPhase('laedt')
    const ctrl = new AbortController()
    abbruch.current = ctrl
    try {
      const res = await apiEingabeAuslesen(ziel, eingabe, ctrl.signal)
      if (ctrl.signal.aborted) return
      setVorschlaege(vorschlaegeAusAntwort(felder, res.felder))
      setPhase('pruefen')
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
      setFehler((e as Error).message)
      setPhase('bild' in eingabe ? 'start' : 'spricht')
    }
  }

  async function bildGewaehlt(datei: File | undefined) {
    if (!datei) return
    setFehler('')
    try {
      const daten = await ladeUndVerkleinereBild(datei)
      setBild(daten)
      await auswerten({ bild: daten })
    } catch (e) {
      setFehler((e as Error).message)
    }
  }

  function sprechenStarten() {
    setFehler(''); setUebernommen(null); setGesprochen(''); setPhase('spricht')
    sprache.start()
  }

  function aendere(i: number, wert: string | string[]) {
    setVorschlaege((vs) => vs.map((v, j) => (j === i ? { ...v, wert } : v)))
  }
  function umschalten(i: number) {
    setVorschlaege((vs) => vs.map((v, j) => (j === i ? { ...v, an: !v.an } : v)))
  }

  function uebernehmen() {
    const werte = angenommeneWerte(vorschlaege)
    onUebernehmen(werte)
    setUebernommen(vorschlaege.filter((v) => werte[v.spez.key] !== undefined).map((v) => v.spez.label))
    setPhase('start'); setBild(null); setGesprochen(''); setVorschlaege([])
  }

  const inputCls = `w-full text-sm bg-white border border-[#e6e1da] rounded-lg px-2.5 py-1.5 outline-none focus:ring-2 ${a.ring}`
  const anzahlAn = vorschlaege.filter((v) => v.an).length

  return (
    <section aria-label="Schnell ausfüllen mit Bild oder Sprache"
      className="bg-white border border-[#e6e1da] rounded-2xl p-5 sm:p-6 shadow-[0_16px_36px_-24px_rgba(40,25,10,0.28)]">
      <p className="text-[11px] font-bold tracking-[0.12em] uppercase text-[#a49c92] mb-1 flex items-center gap-1.5">
        <Sparkles size={12} /> Schnell ausfüllen (optional)
      </p>
      <p className="text-xs text-gray-500 mb-4">
        Inseratbild oder Screenshot hochladen oder Angaben einsprechen. Du prüfst jeden Wert, bevor er ins Formular kommt.
      </p>

      {!angemeldet && (
        <p className="text-sm text-gray-600 mb-3">
          <Link to="/login" className={`font-medium underline ${a.text}`}>Melde dich an</Link>, um Bilder oder Spracheingaben
          auswerten zu lassen. Das Formular kannst du jederzeit von Hand ausfüllen.
        </p>
      )}

      {phase === 'start' && (
        <div className="flex flex-wrap gap-2">
          <label className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#e6e1da] text-sm font-medium text-gray-700 transition-colors ${
            angemeldet ? 'cursor-pointer hover:border-gray-300 hover:bg-gray-50' : 'opacity-50 cursor-not-allowed'}`}>
            <ImagePlus size={16} /> Bild auswerten
            <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif" className="sr-only"
              disabled={!angemeldet}
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void bildGewaehlt(f) }} />
          </label>
          <button type="button" onClick={sprechenStarten} disabled={!angemeldet || !sprache.unterstuetzt}
            title={sprache.unterstuetzt ? undefined : 'Dein Browser unterstützt keine Spracheingabe'}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#e6e1da] text-sm font-medium text-gray-700 hover:border-gray-300 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">
            <Mic size={16} /> Einsprechen
          </button>
          {angemeldet && !sprache.unterstuetzt && (
            <p className="w-full text-xs text-gray-500">
              Spracheingabe gibt es in diesem Browser nicht. Du kannst die Diktierfunktion deiner Tastatur nutzen.
            </p>
          )}
        </div>
      )}

      {phase === 'spricht' && (
        <div className="space-y-3">
          <p className="text-xs text-gray-500">Zum Beispiel: „{sprachBeispiel}“</p>
          <div className="relative">
            <textarea value={gesprochen} onChange={(e) => setGesprochen(e.target.value)} rows={3}
              aria-label="Erkannter Text, bearbeitbar"
              placeholder={sprache.hoert ? 'Ich höre zu …' : 'Hier erscheint der erkannte Text. Du kannst ihn bearbeiten.'}
              className={`${inputCls} resize-none text-base sm:text-sm`} />
            {sprache.zwischentext && <p className="mt-1 text-xs text-gray-400 italic">{sprache.zwischentext}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {sprache.hoert ? (
              <button type="button" onClick={sprache.stop}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-700">
                <Square size={14} /> Aufnahme beenden
                <span className="relative flex h-2 w-2"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" /><span className="relative inline-flex rounded-full h-2 w-2 bg-red-500" /></span>
              </button>
            ) : (
              <button type="button" onClick={() => sprache.start()}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#e6e1da] text-sm font-medium text-gray-700 hover:bg-gray-50">
                <Mic size={14} /> Weiter sprechen
              </button>
            )}
            <button type="button" disabled={sprache.hoert || gesprochen.trim().length < 3}
              onClick={() => auswerten({ text: gesprochen })}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-white text-sm font-medium disabled:opacity-40 ${a.knopf}`}>
              <Sparkles size={14} /> Angaben erkennen
            </button>
            <button type="button" onClick={zuruecksetzen} className="px-3 py-2 text-sm text-gray-500 hover:text-gray-800">Verwerfen</button>
          </div>
          {sprache.fehler && <p role="alert" className="text-sm text-red-700">{sprache.fehler}</p>}
        </div>
      )}

      {phase === 'laedt' && (
        <div className="flex items-center gap-3 text-sm text-gray-600" role="status">
          {bild && <img src={bild} alt="Ausgewähltes Bild" className="w-14 h-14 object-cover rounded-lg border border-gray-200" />}
          <Loader2 size={16} className="animate-spin" /> Angaben werden erkannt …
          <button type="button" onClick={zuruecksetzen} className="ml-auto text-sm text-gray-500 hover:text-gray-800">Abbrechen</button>
        </div>
      )}

      {phase === 'pruefen' && (
        <div className="space-y-3">
          <div className="flex items-start gap-3">
            {bild && <img src={bild} alt="Ausgewertetes Bild" className="w-16 h-16 object-cover rounded-lg border border-gray-200 shrink-0" />}
            <p className="text-xs text-gray-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">{PRUEF_HINWEIS}</p>
          </div>
          {vorschlaege.length === 0 ? (
            <p className="text-sm text-gray-600">
              Es wurden keine passenden Angaben erkannt. Bitte trage sie von Hand ein{bild ? ' oder versuche ein schärferes Bild' : ''}.
            </p>
          ) : (
            <ul className="divide-y divide-[#f0ece6] border border-[#ece7e0] rounded-xl">
              {vorschlaege.map((v, i) => (
                <li key={v.spez.key} className="flex flex-col sm:flex-row sm:items-center gap-2 px-3 py-2.5">
                  <label className="flex items-center gap-2 sm:w-44 shrink-0 text-sm text-gray-700">
                    <input type="checkbox" checked={v.an} onChange={() => umschalten(i)} className="w-4 h-4" />
                    {v.spez.label}
                  </label>
                  <div className={`flex-1 ${v.an ? '' : 'opacity-40'}`}>
                    <Editor v={v} inputCls={inputCls} chipAn={a.chipAn} onChange={(w) => aendere(i, w)} />
                  </div>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-gray-500">Nicht erkannte Angaben bleiben offen; bestehende Eingaben überschreibst du nur mit den angehakten Werten.</p>
          <div className="flex flex-wrap gap-2">
            {vorschlaege.length > 0 && (
              <button type="button" onClick={uebernehmen} disabled={anzahlAn === 0}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-white text-sm font-medium disabled:opacity-40 ${a.knopf}`}>
                <Check size={14} /> {anzahlAn === 1 ? '1 Angabe übernehmen' : `${anzahlAn} Angaben übernehmen`}
              </button>
            )}
            <button type="button" onClick={zuruecksetzen} className="px-3 py-2 text-sm text-gray-500 hover:text-gray-800">Verwerfen</button>
          </div>
        </div>
      )}

      {fehler && <p role="alert" className="mt-3 text-sm text-red-700">{fehler}</p>}

      {uebernommen && phase === 'start' && (
        <div className="mt-3 flex items-start gap-2 text-sm text-gray-700 bg-[#f7f5f2] rounded-lg px-3 py-2" role="status">
          <Check size={15} className={`mt-0.5 shrink-0 ${a.text}`} />
          <span className="flex-1">
            {uebernommen.length
              ? <>Übernommen: {uebernommen.join(', ')}. Bitte prüfe die Werte im Formular, bevor du fortfährst.</>
              : <>Es wurde nichts übernommen.</>}
          </span>
          <button type="button" aria-label="Hinweis schließen" onClick={() => setUebernommen(null)} className="text-gray-400 hover:text-gray-700"><X size={14} /></button>
        </div>
      )}
    </section>
  )
}

function Editor({ v, inputCls, chipAn, onChange }: {
  v: Vorschlag; inputCls: string; chipAn: string; onChange: (w: string | string[]) => void
}) {
  const s = v.spez
  if (s.art === 'liste') {
    const gewaehlt = Array.isArray(v.wert) ? v.wert : []
    return (
      <div className="flex flex-wrap gap-1.5">
        {(s.optionen ?? []).map((o) => {
          const an = gewaehlt.includes(o.value)
          return (
            <button key={o.value} type="button" aria-pressed={an}
              onClick={() => onChange(an ? gewaehlt.filter((x) => x !== o.value) : [...gewaehlt, o.value])}
              className={`px-2.5 py-1 rounded-full border text-xs ${an ? chipAn : 'border-[#e6e1da] text-gray-500'}`}>
              {o.label}
            </button>
          )
        })}
      </div>
    )
  }
  const wert = Array.isArray(v.wert) ? v.wert.join(', ') : v.wert
  if (s.art === 'auswahl') {
    return (
      <select aria-label={s.label} value={wert} onChange={(e) => onChange(e.target.value)} className={`${inputCls} text-base sm:text-sm`}>
        {(s.optionen ?? []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    )
  }
  if (s.art === 'langtext') {
    return <textarea aria-label={s.label} value={wert} rows={3} onChange={(e) => onChange(e.target.value)} className={`${inputCls} resize-y text-base sm:text-sm`} />
  }
  return (
    <div className="relative">
      <input aria-label={s.label} value={wert} onChange={(e) => onChange(e.target.value)}
        inputMode={s.art === 'zahl' ? 'decimal' : undefined}
        className={`${inputCls} text-base sm:text-sm ${s.einheit ? 'pr-12' : ''}`} />
      {s.einheit && <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-gray-400">{s.einheit}</span>}
      <span className="sr-only">{anzeigeWert(v)}</span>
    </div>
  )
}
