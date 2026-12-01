import { useCallback, useEffect, useRef, useState } from 'react'
import { Send, Loader2, MessageCircleQuestion, ChevronDown, ArrowDown } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import AntwortHinweis from './AntwortHinweis'
import { istSpeicherbar } from './chatVerlauf'
import HistorieHinweis from './HistorieHinweis'
import { SpeicherFehler, speicherHinweis, type SpeicherFehlerArt } from '../api/historie'
import {
  streamAnalyseFrage,
  apiListCheckFragen,
  apiSaveCheckFrage,
  type VerlaufItem,
} from '../api/client'

interface QA {
  frage: string
  antwort: string
  /**
   * CHAT-1: 'fehler' = es gibt keine Antwort, nur eine Meldung; 'unvollstaendig' = Abbruch nach
   * bereits empfangenem Text. Beides wird nicht gespeichert und nicht als Verlauf weitergereicht.
   */
  status?: 'fehler' | 'unvollstaendig'
  /** Das Modell hat am Output-Limit gestoppt (Hinweis steht zusaetzlich im Text). */
  abgeschnitten?: boolean
  /**
   * HIST-1: Speichern am Check nicht bestätigt (Fehler oder Timeout — serverseitig kann
   * trotzdem geschrieben worden sein). Die Antwort bleibt sichtbar und im Folgekontext.
   */
  speicher?: 'unbestaetigt'
}

/**
 * Kontextgebundener Analyse-Chat: erscheint unter einem Check-Ergebnis und
 * beantwortet ausschließlich Fragen zur vorliegenden Analyse. Multi-Turn.
 *
 * Persistenz: Ist eine `checkId` bekannt, werden abgeschlossene Q&A-Paare am Check
 * gespeichert und beim erneuten Öffnen wiederhergestellt. Bei einem frisch
 * erstellten Check kann die ID erst kurz nach dem Absenden eintreffen — fertige,
 * noch nicht gespeicherte Paare warten in `pendingRef` und werden nachgereicht,
 * sobald die ID da ist.
 */
export default function AnalyseFrageChat({
  checkId,
  ohneSpeicherung = false,
}: {
  /**
   * ID des gespeicherten Checks. Das Backend lädt den Analysetext selbst daraus
   * (Security Block 3, P2-6) — ohne ID ist keine Rückfrage möglich. Sie trifft
   * kurz nach dem Speichern des frischen Checks ein.
   */
  checkId?: number
  /** HIST-1: Der Check selbst konnte nicht gespeichert werden -> Rückfragen sind nicht möglich. */
  ohneSpeicherung?: boolean
}) {
  const [qas, setQas] = useState<QA[]>([])
  const [input, setInput] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // HIST-1: Speichern einer Rückfrage fehlgeschlagen (kein Retry, Antwort bleibt sichtbar).
  const [speicherFehler, setSpeicherFehler] = useState<SpeicherFehlerArt | null>(null)
  const [collapsed, setCollapsed] = useState(false)   // Chat-Inhalt zu-/aufklappbar
  const [showScrollBtn, setShowScrollBtn] = useState(false)
  const abortRef = useRef<AbortController | null>(null)
  const bottomRef = useRef<HTMLDivElement | null>(null)

  const checkIdRef = useRef<number | undefined>(checkId)
  const pendingRef = useRef<QA[]>([])  // fertige, noch nicht gespeicherte Paare

  // Speichert alle noch offenen Paare, sobald eine checkId vorhanden ist.
  const flush = useCallback(async () => {
    const id = checkIdRef.current
    if (id == null) return
    while (pendingRef.current.length > 0) {
      const qa = pendingRef.current[0]
      try {
        await apiSaveCheckFrage(id, qa.frage, qa.antwort)
        pendingRef.current.shift()
      } catch (e) {
        // HIST-1: KEIN stilles Wiederholen. Ein Timeout kann nach erfolgreichem
        // Schreiben eintreten; ein zweiter Versuch erzeugte ein doppeltes Paar.
        // Das Paar wird verworfen, der Nutzer bekommt einen ehrlichen Hinweis.
        pendingRef.current.shift()
        // Anzeige und Folgekontext bleiben unverändert; nur der Speicherstatus des Paars wird markiert.
        setQas((prev) => {
          let i = -1
          for (let k = prev.length - 1; k >= 0; k -= 1) {
            if (prev[k].frage === qa.frage && prev[k].antwort === qa.antwort && !prev[k].speicher) { i = k; break }
          }
          return i < 0 ? prev : prev.map((p, k) => (k === i ? { ...p, speicher: 'unbestaetigt' } : p))
        })
        setSpeicherFehler(e instanceof SpeicherFehler ? e.art : 'server')
      }
    }
  }, [])

  // checkId aktuell halten und offene Paare nachreichen, wenn die ID eintrifft.
  useEffect(() => {
    checkIdRef.current = checkId
    void flush()
  }, [checkId, flush])

  // Einmaliges Laden der gespeicherten Q&A beim Öffnen eines gespeicherten Checks.
  useEffect(() => {
    const id = checkIdRef.current
    if (id == null) return
    let cancelled = false
    apiListCheckFragen(id)
      .then((items) => {
        if (!cancelled) setQas(items.map((it) => ({ frage: it.frage, antwort: it.antwort })))
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
    // Nur beim Mount — die Komponente wird pro Check via key neu gemountet.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // "Nach unten"-Pfeil einblenden, solange bei aufgeklapptem, nicht-leerem Chat
  // das Chat-Ende nicht im sichtbaren Bereich liegt.
  useEffect(() => {
    const el = bottomRef.current
    if (!el || collapsed || qas.length === 0) {
      setShowScrollBtn(false)
      return
    }
    const obs = new IntersectionObserver(
      ([entry]) => setShowScrollBtn(!entry.isIntersecting),
      { threshold: 0 },
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [collapsed, qas.length])

  function scrollToBottom() {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const frage = input.trim()
    // Ohne checkId gibt es keine Rueckfrage: das Backend laedt den Analysetext
    // aus dem gespeicherten Check (Security Block 3, P2-6). Bei einem frisch
    // erstellten Check trifft die ID Sekundenbruchteile spaeter ein.
    if (!frage || streaming || checkId == null) return

    setError(null)
    setInput('')

    // Verlauf aus den bisherigen Q&A-Paaren (Multi-Turn, baut aufeinander auf).
    // Fehlgeschlagene und abgebrochene Paare gehoeren nicht in den Verlauf (keine KI-Aussage).
    const verlauf: VerlaufItem[] = qas.filter((qa) => !qa.status).flatMap((qa) => [
      { rolle: 'user' as const, text: qa.frage },
      { rolle: 'ki' as const, text: qa.antwort },
    ])

    const idx = qas.length
    setQas((prev) => [...prev, { frage, antwort: '' }])
    setStreaming(true)

    const ctrl = new AbortController()
    abortRef.current = ctrl

    let answer = ''
    let fehlerGemeldet = false
    await streamAnalyseFrage(
      checkId,
      frage,
      verlauf,
      {
        onToken: (t) => {
          answer += t
          setQas((prev) =>
            prev.map((qa, i) => (i === idx ? { ...qa, antwort: qa.antwort + t } : qa)),
          )
        },
        onError: (err, _art, teilantwort) => {
          fehlerGemeldet = true
          const behalteTeil = teilantwort === true && answer.trim().length > 0
          if (behalteTeil) {
            // Teilantwort bleibt sichtbar, ausdruecklich als unvollstaendig.
            setQas((prev) => prev.map((qa, i) => (i === idx ? { ...qa, status: 'unvollstaendig' } : qa)))
          } else {
            // Keine Antwort: statt eines endlosen Spinners die Meldung am Paar zeigen.
            setQas((prev) => prev.map((qa, i) => (i === idx ? { ...qa, antwort: '', status: 'fehler' } : qa)))
          }
          setError(err)
        },
        onDone: (meta) => {
          if (meta?.abgeschnitten) {
            setQas((prev) => prev.map((qa, i) => (i === idx ? { ...qa, abgeschnitten: true } : qa)))
          }
        },
      },
      ctrl.signal,
    )

    setStreaming(false)
    abortRef.current = null

    // Fertiges Paar zum Speichern vormerken und (falls checkId da) sofort sichern. Ein Fehler oder
    // Abbruch ist kein vollstaendiger Austausch und wird nicht gespeichert.
    if (istSpeicherbar(answer, fehlerGemeldet)) {
      pendingRef.current.push({ frage, antwort: answer })
      void flush()
    }
  }

  return (
    <div className="mt-8 pt-8 border-t border-[#e6e1da]">
      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        aria-expanded={!collapsed}
        className="w-full flex items-center gap-2 mb-4 text-left"
      >
        <MessageCircleQuestion size={16} className="text-blue-600" />
        <p className="text-[11px] font-bold tracking-[0.22em] uppercase text-[#a49c92]">
          Fragen zur Analyse
        </p>
        <ChevronDown
          size={16}
          className={`ml-auto text-[#a49c92] transition-transform ${collapsed ? '-rotate-90' : ''}`}
        />
      </button>

      {!collapsed && (
        <>
          {qas.length > 0 && (
            <div className="space-y-4 mb-4">
              {qas.map((qa, i) => (
                <div key={i} className="space-y-2">
                  {/* Frage (rechts) */}
                  <div className="flex justify-end">
                    <div className="inline-block max-w-[min(88vw,520px)] bg-blue-600 text-white rounded-2xl rounded-br-sm px-4 py-2 text-sm leading-relaxed">
                      {qa.frage}
                    </div>
                  </div>
                  {/* Antwort (links) */}
                  <div className="flex justify-start">
                    <div className="inline-block max-w-[min(88vw,560px)] bg-white border border-[#e6e1da] rounded-2xl rounded-bl-sm px-4 py-2.5 text-sm text-gray-800 shadow-[0_8px_24px_-20px_rgba(40,25,10,0.3)]">
                      {qa.antwort ? (
                        <div className="chat-prose">
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>{qa.antwort}</ReactMarkdown>
                        </div>
                      ) : qa.status === 'fehler' ? (
                        <p className="text-xs text-red-600">Zu dieser Frage gibt es keine Antwort.</p>
                      ) : (
                        <Loader2 size={15} className="animate-spin text-gray-400" />
                      )}
                      {qa.status === 'unvollstaendig' && <AntwortHinweis art="unvollstaendig" />}
                      {qa.speicher === 'unbestaetigt' && (
                        <p className="mt-2 text-[11px] text-amber-800">Speicherung im Verlauf nicht bestätigt</p>
                      )}
                      {qa.abgeschnitten && (
                        <div className="mt-2">
                          <AntwortHinweis art="abgeschnitten" />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {error && (
            <p className="text-xs text-red-600 bg-red-50 rounded-lg px-3 py-2 mb-3">{error}</p>
          )}
          {speicherFehler && (
            <div className="mb-3">
              <HistorieHinweis kompakt text={speicherHinweis(speicherFehler, 'rueckfrage')}
                onSchliessen={() => setSpeicherFehler(null)} />
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={streaming || checkId == null}
              placeholder={checkId == null
                ? (ohneSpeicherung ? 'Rückfragen nicht möglich' : 'Analyse wird gespeichert…')
                : 'Frage zur Analyse…'}
              // text-base auf Mobile gegen den iOS/Chrome-Auto-Zoom bei Fokus (<16px) —
              // ab sm: zurueck auf die Desktop-Groesse text-sm.
              className="flex-1 text-base sm:text-sm bg-white border border-[#e6e1da] rounded-xl px-4 py-2.5 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-200/70 transition-colors placeholder-gray-400 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={streaming || !input.trim() || checkId == null}
              aria-label="Frage senden"
              className="shrink-0 w-11 h-11 flex items-center justify-center rounded-xl text-white transition-all disabled:opacity-40 disabled:saturate-50"
              style={{ background: 'linear-gradient(180deg, #3b82f6 0%, #2563eb 100%)', boxShadow: '0 8px 18px -8px rgba(37,99,235,0.5)' }}
            >
              {streaming ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
            </button>
          </form>

          <p className="text-[11px] text-gray-400 mt-2.5">
            Beantwortet nur Fragen zu dieser Analyse. Für allgemeine Fragen den KI-Chat nutzen.
          </p>
          <div ref={bottomRef} aria-hidden="true" />
        </>
      )}

      {showScrollBtn && (
        <button
          type="button"
          onClick={scrollToBottom}
          aria-label="Zum Ende des Chats scrollen"
          className="fixed bottom-6 right-6 z-40 w-11 h-11 flex items-center justify-center rounded-full bg-white border border-[#e6e1da] text-blue-600 shadow-[0_8px_24px_-8px_rgba(40,25,10,0.35)] hover:bg-blue-50 transition-colors"
        >
          <ArrowDown size={18} />
        </button>
      )}
    </div>
  )
}
