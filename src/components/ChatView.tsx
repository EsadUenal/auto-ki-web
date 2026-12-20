import { useEffect, useRef, useState } from 'react'
import { Send, Square, Pencil, ImagePlus, Mic, X } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { streamChat } from '../api/client'
import { baueVerlauf } from './chatVerlauf'
import { useSpracheingabe } from './eingabe/useSpracheingabe'
import { ladeUndVerkleinereBild } from './eingabe/bildLaden'
import { textAnhaengen } from './eingabe/eingabeLogik'
import SourceBadge from './SourceBadge'
import AntwortHinweis from './AntwortHinweis'
import HistorieHinweis from './HistorieHinweis'
import { ladeFehlerText, speicherHinweis, type LadeFehlerArt, type SpeicherFehlerArt } from '../api/historie'
import type { CarContext, Conversation, Message, SourceMeta } from '../types'

interface ChatViewProps {
  conversation: Conversation
  onMessagesUpdate: (messages: Message[]) => void
  /**
   * `conversationId` ist die Unterhaltung, in der dieser Austausch ENTSTANDEN
   * ist — nicht die gerade aktive. Wechselt der Nutzer waehrend des Streams die
   * Unterhaltung, wuerde ein Speichern gegen die aktive Konversation die Antwort
   * in den falschen Thread schreiben.
   */
  onSaveExchange?: (userText: string, assistantText: string, conversationId: string) => void
  /** HIST-1: Nachrichten dieser Unterhaltung konnten nicht geladen werden. */
  ladeFehler?: LadeFehlerArt | null
  onLadenWiederholen?: () => void
  /** HIST-1: Der letzte Austausch konnte nicht im Verlauf gespeichert werden. */
  speicherFehler?: SpeicherFehlerArt | null
  onSpeicherHinweisSchliessen?: () => void
  autoMessage?: string | null
  onAutoMessageDone?: () => void
}

export default function ChatView({
  conversation, onMessagesUpdate, onSaveExchange, autoMessage, onAutoMessageDone,
  ladeFehler = null, onLadenWiederholen, speicherFehler = null, onSpeicherHinweisSchliessen,
}: ChatViewProps) {
  const [input, setInput] = useState('')
  // Bild zur NÄCHSTEN Frage (verkleinerte Data-URL). Gilt nur für diese eine Frage.
  const [bild, setBild] = useState<string | null>(null)
  const [eingabeFehler, setEingabeFehler] = useState('')
  // Diktat: erkannter Text wird an die Eingabe angehängt und bleibt vor dem Senden bearbeitbar.
  const sprache = useSpracheingabe((t) => {
    setInput((alt) => textAnhaengen(alt, t))
    requestAnimationFrame(autoResize)
  })
  const [isStreaming, setIsStreaming] = useState(false)
  const [statusText, setStatusText] = useState('')

  // --- Lokaler Streaming-State (vermeidet React-18-Batching-Problem) ---
  const accumRef      = useRef('')
  const streamIdRef   = useRef<string | null>(null)
  const rafRef        = useRef<number | null>(null)
  const [liveText, setLiveText] = useState('')

  const [editingMsgId, setEditingMsgId] = useState<string | null>(null)
  const [editText, setEditText] = useState('')

  const abortRef      = useRef<AbortController | null>(null)
  const bottomRef     = useRef<HTMLDivElement>(null)
  const scrollRef     = useRef<HTMLDivElement>(null)
  // Ob automatisch ans Ende gescrollt werden darf. Sobald der Nutzer nach oben
  // scrollt (Nachlesen), wird das pausiert, bis er wieder ans Ende kommt.
  const stickToBottomRef = useRef(true)
  const textareaRef   = useRef<HTMLTextAreaElement>(null)
  const autoSentRef   = useRef(false)
  // Always hold a ref to the latest handleSend to avoid stale closure in the auto-send effect
  const handleSendRef = useRef<(override?: string) => Promise<void>>(async () => {})
  // Aktuell aktive Konversations-ID. Ein Stream, der nach einem Konversationswechsel
  // fertig wird, darf sein Ergebnis NICHT auf die jetzt aktive (andere) Konversation
  // schreiben — sonst landet die Antwort in der falschen Unterhaltung.
  const convIdRef = useRef(conversation.id)
  convIdRef.current = conversation.id

  // Nutzer-Scroll beobachten: nahe genug am Ende → automatisch nachscrollen erlaubt.
  function handleScroll() {
    const el = scrollRef.current
    if (!el) return
    stickToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120
  }

  // Auto-Scroll beim Streaming/neuen Nachrichten — nur wenn der Nutzer am Ende ist
  // (sonst reißt jedes Token ihn beim Nachlesen nach unten). Instant statt smooth,
  // damit schnelle Token-Folgen keine konkurrierenden Scroll-Animationen auslösen.
  useEffect(() => {
    if (stickToBottomRef.current) bottomRef.current?.scrollIntoView({ block: 'end' })
  }, [liveText, conversation.messages])

  // Konversationswechsel: immer ans Ende springen.
  useEffect(() => {
    stickToBottomRef.current = true
    bottomRef.current?.scrollIntoView({ block: 'end' })
  }, [conversation.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Keep ref current so the auto-send effect always calls the latest handleSend
  handleSendRef.current = handleSend

  // Auto-send a pre-loaded question (from Entdecken card click)
  useEffect(() => {
    if (!autoMessage || autoSentRef.current || isStreaming) return
    autoSentRef.current = true
    handleSendRef.current(autoMessage)
    onAutoMessageDone?.()
  }, [autoMessage]) // eslint-disable-line react-hooks/exhaustive-deps

  function scheduleRender() {
    // Genau ein RAF pro Frame — egal wie viele Tokens in einem Chunk ankommen
    if (rafRef.current !== null) return
    rafRef.current = requestAnimationFrame(() => {
      setLiveText(accumRef.current)
      rafRef.current = null
    })
  }

  function cancelPendingRaf() {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }

  function autoResize() {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 160) + 'px'
  }

  async function handleSendWithHistory(text: string, priorMessages: Message[], bildDaten?: string) {
    if (!text.trim() || isStreaming) return

    // Konversation, für die dieser Stream gestartet wird — festhalten, damit ein
    // spätes onDone/onError nur dann schreibt, wenn sie noch aktiv ist.
    const startConvId = conversation.id
    const car = conversation.carContext
    const verlauf = baueVerlauf(priorMessages, car)

    const userMsg: Message      = { id: crypto.randomUUID(), role: 'user',      content: text, ...(bildDaten ? { bild: bildDaten } : {}) }
    const assistantMsg: Message = { id: crypto.randomUUID(), role: 'assistant', content: '', streaming: true }
    const baseMessages = [...priorMessages, userMsg, assistantMsg]

    stickToBottomRef.current = true   // beim Senden immer ans Ende scrollen
    onMessagesUpdate(baseMessages)
    setIsStreaming(true)
    accumRef.current    = ''
    streamIdRef.current = assistantMsg.id
    setLiveText('')
    setStatusText('Denke nach…')

    const ctrl = new AbortController()
    abortRef.current = ctrl

    await streamChat(text, verlauf, {
      onStatus(s) { setStatusText(s) },
      onToken(token) {
        setStatusText('')
        accumRef.current += token
        scheduleRender()
      },
      onDone(meta: SourceMeta) {
        cancelPendingRaf()
        const finalContent = accumRef.current
        streamIdRef.current = null
        setLiveText('')
        setStatusText('')
        setIsStreaming(false)
        // Die fertige Antwort gehoert IMMER in die Unterhaltung, in der sie
        // gestartet wurde — auch wenn der Nutzer inzwischen gewechselt hat.
        // Sie zu verwerfen hiesse, eine bezahlte Antwort wegzuwerfen; sie auf
        // die jetzt aktive Unterhaltung zu schreiben, waere ein Thread-Leak.
        if (finalContent) onSaveExchange?.(text, finalContent, startConvId)
        // Anzeige nur aktualisieren, wenn diese Unterhaltung noch sichtbar ist.
        if (convIdRef.current !== startConvId) return
        onMessagesUpdate(
          baseMessages.map((m) =>
            m.id === assistantMsg.id ? { ...m, content: finalContent, streaming: false, meta } : m
          )
        )
      },
      onError(err: string, art?: 'fehler' | 'hinweis', teilantwort?: boolean) {
        cancelPendingRaf()
        const teilText = accumRef.current
        streamIdRef.current = null
        setLiveText('')
        setStatusText('')
        setIsStreaming(false)
        // CHAT-1: Ein Fehler oder Abbruch ist KEIN vollstaendiger Austausch — er wird nicht
        // gespeichert (kein Speichern des Austauschs) und per `status` aus dem naechsten Verlauf gehalten.
        // Konversation gewechselt → Fehler nicht auf die falsche schreiben.
        if (convIdRef.current !== startConvId) return
        const behalteTeil = teilantwort === true && teilText.trim().length > 0
        onMessagesUpdate(
          baseMessages.map((m) => {
            if (m.id !== assistantMsg.id) return m
            // Abbruch nach bereits empfangenem Text: Teiltext bleibt sichtbar, ausdruecklich als
            // unvollstaendig gekennzeichnet.
            if (behalteTeil) return { ...m, content: teilText, streaming: false, status: 'unvollstaendig' as const }
            // Ein erreichtes Tageslimit ist ein normaler Produktzustand, kein
            // Defekt — es bekommt deshalb kein "Fehler:"-Praefix.
            return {
              ...m,
              content: art === 'hinweis' ? err : `**Fehler:** ${err}`,
              streaming: false,
              status: art === 'hinweis' ? ('hinweis' as const) : ('fehler' as const),
            }
          })
        )
      },
    }, ctrl.signal, car?.titel, bildDaten)
  }

  async function handleSend(overrideText?: string) {
    const mitBild = overrideText === undefined ? bild : null
    const text = (overrideText ?? input).trim() || (mitBild ? 'Was ist auf diesem Bild zu sehen?' : '')
    if (!text) return
    if (sprache.hoert) sprache.stop()
    setInput('')
    setBild(null)
    setEingabeFehler('')
    if (textareaRef.current) textareaRef.current.style.height = 'auto'
    await handleSendWithHistory(text, conversation.messages, mitBild ?? undefined)
  }

  async function bildGewaehlt(datei: File | undefined) {
    if (!datei) return
    setEingabeFehler('')
    try {
      setBild(await ladeUndVerkleinereBild(datei))
      textareaRef.current?.focus()
    } catch (e) {
      setEingabeFehler((e as Error).message)
    }
  }

  async function handleEditAndResend(messageId: string, newText: string) {
    if (!newText.trim() || isStreaming) return
    const idx = conversation.messages.findIndex((m) => m.id === messageId)
    if (idx < 0) return
    setEditingMsgId(null)
    await handleSendWithHistory(newText.trim(), conversation.messages.slice(0, idx))
  }

  function handleStop() {
    abortRef.current?.abort()
    cancelPendingRaf()
    const finalContent = accumRef.current
    streamIdRef.current = null
    setLiveText('')
    setStatusText('')
    setIsStreaming(false)
    onMessagesUpdate(
      conversation.messages.map((m) =>
        m.streaming ? { ...m, content: finalContent || m.content, streaming: false } : m
      )
    )
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const displayMessages = conversation.messages.map((m) =>
    streamIdRef.current && m.id === streamIdRef.current
      ? { ...m, content: liveText, streaming: true, statusText: liveText ? '' : statusText }
      : m
  )

  const isEmpty = displayMessages.length === 0

  return (
    <div
      className="ez-rise flex flex-col h-full"
      style={{ background: 'radial-gradient(120% 80% at 50% -8%, #fefdfb 0%, #faf7f3 42%, #f3efe9 100%)' }}
    >
      <div ref={scrollRef} onScroll={handleScroll} className="flex-1 overflow-y-auto scrollbar-thin">
        {ladeFehler && (
          <div className="max-w-3xl mx-auto px-4 pt-4">
            <HistorieHinweis text={ladeFehlerText(ladeFehler, 'Die Nachrichten dieser Unterhaltung konnten')}
              onWiederholen={onLadenWiederholen} />
          </div>
        )}
        {speicherFehler && (
          <div className="max-w-3xl mx-auto px-4 pt-4">
            <HistorieHinweis text={speicherHinweis(speicherFehler, 'nachricht')}
              onSchliessen={onSpeicherHinweisSchliessen} />
          </div>
        )}
        {conversation.carContext && (
          <CarPanels
            car={conversation.carContext}
            onPanelClick={(prompt) => { if (!isStreaming) handleSend(prompt) }}
          />
        )}
        {isEmpty && !conversation.carContext && !ladeFehler && (
          <WelcomeScreen
            onSuggestion={(t) => {
              setInput(t)
              textareaRef.current?.focus()
            }}
          />
        )}
        {!isEmpty && (
          <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
            {displayMessages.map((msg) => (
              <MessageBubble
                key={msg.id}
                message={msg}
                isEditing={editingMsgId === msg.id}
                editText={editingMsgId === msg.id ? editText : ''}
                onEditStart={() => { setEditingMsgId(msg.id); setEditText(msg.content) }}
                onEditChange={setEditText}
                onEditCancel={() => setEditingMsgId(null)}
                onEditConfirm={() => handleEditAndResend(msg.id, editText)}
                editDisabled={isStreaming}
              />
            ))}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      <div className="px-4 pt-2 pb-3">
        <div className="max-w-3xl mx-auto">
          {bild && (
            <div className="mb-2 flex items-center gap-3 bg-white border border-[#e6e1da] rounded-xl px-3 py-2">
              <img src={bild} alt="Angehängtes Bild" className="w-12 h-12 object-cover rounded-lg border border-gray-200" />
              <p className="flex-1 text-xs text-gray-500">
                Das Bild gilt nur für deine nächste Frage und wird nicht gespeichert. Bildinhalte sind kein Nachweis am Fahrzeug.
              </p>
              <button type="button" aria-label="Bild entfernen" onClick={() => setBild(null)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100"><X size={14} /></button>
            </div>
          )}
          <div className="flex items-end gap-2 bg-white border border-[#e6e1da] rounded-2xl px-3 py-2 shadow-[0_10px_30px_-16px_rgba(40,25,10,0.28)] focus-within:border-gray-300 focus-within:ring-2 focus-within:ring-orange-200/50 transition-all">
            <label title="Bild anhängen" className={`p-1.5 rounded-lg shrink-0 mb-0.5 transition-colors ${
              isStreaming ? 'text-gray-300 cursor-not-allowed' : 'text-gray-500 hover:text-gray-800 hover:bg-gray-100 cursor-pointer'}`}>
              <ImagePlus size={16} />
              <span className="sr-only">Bild anhängen</span>
              <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif" className="sr-only"
                disabled={isStreaming}
                onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void bildGewaehlt(f) }} />
            </label>
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => { setInput(e.target.value); autoResize() }}
              onKeyDown={handleKeyDown}
              rows={1}
              placeholder={sprache.hoert ? 'Ich höre zu …' : bild ? 'Frage zum Bild (optional) …' : 'Stelle eine Frage zu deinem Auto…'}
              aria-label="Nachricht"
              // text-base (16px) auf Mobile, sonst zoomt iOS/Chrome beim Fokussieren
              // automatisch hinein (Browser-Heuristik ab <16px) — ab sm: zurück auf
              // die Desktop-Groesse text-sm. Kein user-scalable=no/maximum-scale:
              // das waere eine Accessibility-Verschlechterung statt einer Reparatur.
              className="flex-1 bg-transparent text-base sm:text-sm text-gray-900 placeholder-gray-400 resize-none outline-none leading-6 py-1 max-h-40"
            />
            {!isStreaming && sprache.unterstuetzt && (
              <button type="button" onClick={sprache.hoert ? sprache.stop : sprache.start}
                aria-pressed={sprache.hoert}
                title={sprache.hoert ? 'Aufnahme beenden' : 'Spracheingabe'}
                className={`p-1.5 rounded-lg shrink-0 mb-0.5 transition-colors ${
                  sprache.hoert ? 'bg-red-50 text-red-600 ring-1 ring-red-200' : 'text-gray-500 hover:text-gray-800 hover:bg-gray-100'}`}>
                {sprache.hoert ? <Square size={14} /> : <Mic size={16} />}
                <span className="sr-only">{sprache.hoert ? 'Aufnahme beenden' : 'Spracheingabe starten'}</span>
              </button>
            )}
            {isStreaming ? (
              <button
                onClick={handleStop}
                className="p-1.5 bg-gray-800 rounded-lg text-white hover:bg-gray-700 shrink-0 mb-0.5 transition-colors"
              >
                <Square size={14} />
              </button>
            ) : (
              <button
                onClick={() => handleSend()}
                disabled={!input.trim() && !bild}
                aria-label="Senden"
                className="p-1.5 bg-gray-900 rounded-lg text-white hover:bg-gray-700 disabled:bg-gray-200 disabled:text-gray-400 shrink-0 mb-0.5 transition-colors"
              >
                <Send size={14} />
              </button>
            )}
          </div>
          {(eingabeFehler || sprache.fehler) && (
            <p role="alert" className="text-xs text-red-700 mt-2">{eingabeFehler || sprache.fehler}</p>
          )}
          {sprache.zwischentext && <p className="text-xs text-gray-400 italic mt-1.5">{sprache.zwischentext}</p>}
          <p className="text-center text-xs text-gray-400 mt-2">
            KI-Antworten können Fehler enthalten. Wichtige Entscheidungen bitte prüfen.
          </p>
        </div>
      </div>
    </div>
  )
}

interface MessageBubbleProps {
  message: Message
  isEditing?: boolean
  editText?: string
  onEditStart?: () => void
  onEditChange?: (v: string) => void
  onEditCancel?: () => void
  onEditConfirm?: () => void
  editDisabled?: boolean
}

function MessageBubble({
  message, isEditing, editText, onEditStart, onEditChange, onEditCancel, onEditConfirm, editDisabled,
}: MessageBubbleProps) {
  const editRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (isEditing) {
      const el = editRef.current
      if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; el.focus() }
    }
  }, [isEditing])

  if (message.role === 'user') {
    if (isEditing) {
      return (
        <div className="flex flex-col items-end gap-2">
          <textarea
            ref={editRef}
            value={editText}
            onChange={(e) => { onEditChange?.(e.target.value); e.target.style.height = 'auto'; e.target.style.height = e.target.scrollHeight + 'px' }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); onEditConfirm?.() }
              if (e.key === 'Escape') onEditCancel?.()
            }}
            className="w-full max-w-[88%] bg-gray-900 text-white rounded-2xl rounded-tr-sm px-4 py-3 text-base sm:text-sm leading-relaxed resize-none outline-none ring-2 ring-orange-400 overflow-hidden"
            rows={1}
          />
          <div className="flex gap-2 mr-0.5">
            <button
              onClick={onEditCancel}
              className="text-xs text-gray-400 hover:text-gray-600 px-3 py-1.5 rounded-lg border border-gray-200 hover:border-gray-300 transition-colors"
            >
              Abbrechen
            </button>
            <button
              onClick={onEditConfirm}
              disabled={!editText?.trim()}
              className="text-xs text-white bg-gray-900 hover:bg-gray-700 disabled:bg-gray-200 disabled:text-gray-400 px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5"
            >
              <Send size={11} /> Senden
            </button>
          </div>
        </div>
      )
    }

    return (
      <div className="flex justify-end group/msg">
        <div className="relative">
          <div className="inline-block max-w-[min(88vw,560px)] bg-gray-900 text-white rounded-2xl rounded-tr-sm px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap">
            {message.bild && (
              <img src={message.bild} alt="Angehängtes Bild" className="mb-2 max-h-48 rounded-lg" />
            )}
            {message.content}
          </div>
          {!editDisabled && !message.streaming && (
            <button
              onClick={onEditStart}
              title="Bearbeiten"
              className="absolute -left-8 top-1/2 -translate-y-1/2 p-1.5 rounded-lg opacity-0 group-hover/msg:opacity-100 text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-all"
            >
              <Pencil size={12} />
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="flex gap-3">
      <div className="w-7 h-7 rounded-full overflow-hidden shrink-0 mt-0.5 bg-orange-500 flex items-center justify-center">
        <img src="/logo.svg" alt="ENFAL" className="w-full h-full object-cover" />
      </div>
      <div className="flex-1 min-w-0">
        {message.streaming && message.statusText && !message.content ? (
          <div className="flex items-center gap-2 text-sm text-gray-400 py-1">
            <span className="inline-flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-gray-400 animate-bounce [animation-delay:0ms]" />
              <span className="w-1.5 h-1.5 rounded-full bg-gray-400 animate-bounce [animation-delay:150ms]" />
              <span className="w-1.5 h-1.5 rounded-full bg-gray-400 animate-bounce [animation-delay:300ms]" />
            </span>
            <span>{message.statusText}</span>
          </div>
        ) : (
          <div className={`chat-prose${message.streaming ? ' cursor-blink' : ''}`}>
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {message.content || (message.streaming ? '​' : '')}
            </ReactMarkdown>
          </div>
        )}
        {!message.streaming && message.status === 'unvollstaendig' && (
          <AntwortHinweis art="unvollstaendig" />
        )}
        {!message.streaming && message.meta && (
          <SourceBadge meta={message.meta} art="chat" />
        )}
      </div>
    </div>
  )
}

const SUGGESTIONS = [
  'Woran erkenne ich einen Unfallschaden beim Gebrauchtwagen?',
  'Was sollte ich bei einer Probefahrt unbedingt prüfen?',
  'Wie viel km-Laufleistung ist für ein 5 Jahre altes Auto normal?',
  'Was bedeutet HU AU beim Fahrzeugkauf?',
]

// Glow-Farben — identisch mit EntdeckenView, damit Panels konsistent wirken
const GLOW_BY_ID: Record<string, string> = {
  'bmw-m3':         '#3b82f6',
  'bmw-m4':         '#60a5fa',
  'bmw-m5':         '#2563eb',
  'bmw-x5m':        '#1d4ed8',
  'amg-gt':         '#94a3b8',
  'g-klasse':       '#64748b',
  'c63-amg':        '#8b5cf6',
  'audi-r8':        '#ef4444',
  'audi-rs6':       '#f87171',
  'audi-rs3':       '#dc2626',
  'golf-gti':       '#22c55e',
  'golf-r':         '#16a34a',
  'supra':          '#f97316',
  'gr-yaris':       '#ea580c',
  'porsche-911':    '#eab308',
  'porsche-911t':   '#f59e0b',
  'cayenne':        '#d97706',
  'gtr':            '#a855f7',
  'mustang':        '#f43f5e',
  'huracan':        '#fbbf24',
  'ferrari-488':    '#ef4444',
  'mclaren-720s':   '#f97316',
}

const PANEL_PROMPTS: Record<string, (titel: string) => string> = {
  'Außenansicht': (t) =>
    `Erkläre mir ausführlich das **Design und die Außenansicht** des ${t}. Gehe dabei auf folgende Punkte ein:\n\n` +
    `- Karosserievarianten mit Baujahren und Generationsübersicht (wann kam welche Generation?)\n` +
    `- Abmessungen: Länge, Breite, Höhe, Radstand je Generation\n` +
    `- Designsprache und markante Erkennungsmerkmale (Scheinwerfer, Kühlergrill, Linienführung)\n` +
    `- Generationsunterschiede: woran erkennt man welchen Jahrgang auf den ersten Blick?\n` +
    `- Aerodynamik (cW-Wert, Spoiler, Diffusor), Felgengrößen, Lackfarbangebot\n\n` +
    `Bitte strukturiert mit Zwischenüberschriften, ausführlich aber übersichtlich.`,

  'Motor': (t) =>
    `Erkläre mir ausführlich den **Motor und die Motorisierungen** des ${t}. Gehe dabei auf folgende Punkte ein:\n\n` +
    `- Alle verfügbaren Motorvarianten (Benziner, Diesel, Hybrid, Elektro)\n` +
    `- Hubraum, Zylinderzahl, PS/kW, Drehmoment je Variante\n` +
    `- Technologien (Turbo, Direkteinspritzung, MHEV, Allrad etc.)\n` +
    `- Typische Stärken und Schwächen jeder Motorvariante\n` +
    `- Verbrauchswerte (WLTP), 0–100-Zeiten, Höchstgeschwindigkeit\n` +
    `- Besonderheiten und Empfehlungen\n\n` +
    `Bitte strukturiert mit Zwischenüberschriften, ausführlich aber übersichtlich.`,

  'Röntgen': (t) =>
    `Erkläre mir ausführlich das **Innenleben und den technischen Aufbau** des ${t}. Gehe dabei auf folgende Punkte ein:\n\n` +
    `- Interieur-Design: Materialien, Verarbeitung, Raumgefühl\n` +
    `- Infotainment: Display-Größe, Navigation, Konnektivität (Apple CarPlay, Android Auto)\n` +
    `- Fahrerassistenzsysteme (ADAS): Tempomat, Spurhalte, Notbremse etc.\n` +
    `- Fahrwerksaufbau: Vorder-/Hinterachskonstruktion, Federung, Dämpfer\n` +
    `- Karosseriestruktur und Sicherheitskonzept\n` +
    `- Kofferraumvolumen, Sitzkomfort, Besonderheiten\n\n` +
    `Bitte strukturiert mit Zwischenüberschriften, ausführlich aber übersichtlich.`,
}

function PanelCard({ label, img, glow = '#6b7280', ratio = '5/2', onClick }: {
  label: string; img?: string; glow?: string; ratio?: string; onClick?: () => void
}) {
  const [hovered, setHovered] = useState(false)
  const clickable = !!onClick

  return (
    <div
      className={`flex flex-col rounded-xl border border-gray-200 bg-gray-50 select-none overflow-hidden${clickable ? ' cursor-pointer' : ''}`}
      style={{
        transform: hovered ? 'translateY(-5px) scale(1.02)' : 'translateY(0) scale(1)',
        transition: 'transform 0.32s cubic-bezier(0.34,1.56,0.64,1)',
        boxShadow: hovered
          ? `0 12px 32px rgba(0,0,0,0.15), 0 0 28px ${glow}22`
          : '0 2px 8px rgba(0,0,0,0.06)',
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={onClick}
    >
      <div className="relative bg-gray-100 overflow-hidden" style={{ aspectRatio: ratio }}>
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `radial-gradient(ellipse at 50% 58%, ${glow}35 0%, transparent 68%)`,
            opacity: hovered ? 0.75 : 0.18,
            transition: 'opacity 0.32s ease',
          }}
        />
        {img && (
          <img
            src={img}
            alt={label}
            className="absolute inset-0 w-full h-full object-contain"
            draggable={false}
            style={{
              filter: hovered ? 'brightness(1.12)' : 'brightness(1)',
              transition: 'filter 0.22s ease',
            }}
          />
        )}
        {/* Klick-Hinweis: erscheint nur wenn klickbar und auf hover */}
        {clickable && (
          <div
            className="absolute bottom-1.5 right-1.5 bg-orange-500 text-white text-[9px] font-semibold px-1.5 py-0.5 rounded-full pointer-events-none"
            style={{ opacity: hovered ? 1 : 0, transition: 'opacity 0.2s ease' }}
          >
            KI-Erklärung
          </div>
        )}
      </div>
      <div className="px-2 py-1.5 text-center border-t border-gray-100 relative">
        <span
          className="text-[10px] font-medium tracking-wide transition-colors duration-200"
          style={{ color: clickable && hovered ? '#f97316' : '#9ca3af' }}
        >
          {label}
        </span>
      </div>
    </div>
  )
}

function CarPanels({ car, onPanelClick }: { car: CarContext; onPanelClick: (prompt: string) => void }) {
  const glow = GLOW_BY_ID[car.id] ?? '#6b7280'
  const panels = [
    { label: 'Außenansicht', img: car.imgAussen ?? car.img, ratio: '5/2' },
    { label: 'Motor',        img: car.imgMotor,             ratio: '1/1' },
    { label: 'Röntgen',      img: car.imgInnen,             ratio: '5/2' },
  ]

  return (
    <div className="px-4 py-4 border-b border-gray-100">
      <div className="max-w-3xl mx-auto">
        <p className="text-[10px] font-semibold text-gray-400 tracking-widest uppercase mb-2">{car.titel}</p>
        <div className="grid grid-cols-3 gap-3 items-start">
          {panels.map(({ label, img, ratio }) => {
            const promptFn = PANEL_PROMPTS[label]
            return (
              <PanelCard
                key={label}
                label={label}
                img={img}
                glow={glow}
                ratio={ratio}
                onClick={promptFn ? () => onPanelClick(promptFn(car.titel)) : undefined}
              />
            )
          })}
        </div>
      </div>
    </div>
  )
}


function WelcomeScreen({ onSuggestion }: { onSuggestion: (text: string) => void }) {
  return (
    <div className="flex flex-col items-center justify-center h-full px-4 py-16 text-center">
      <div className="w-14 h-14 rounded-2xl overflow-hidden mb-5 shadow-lg">
        <img src="/logo.svg" alt="ENFAL" className="w-full h-full" />
      </div>
      <h1 className="text-2xl font-semibold text-gray-900 mb-2">ENFAL</h1>
      <p className="text-gray-500 text-sm max-w-sm mb-8">
        Intelligente Beratung rund ums Auto: Kauf, Verkauf, technische Fragen.
        Transparente Quellen, ehrliche Einschätzungen.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full max-w-lg">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            onClick={() => onSuggestion(s)}
            className="text-left text-sm text-gray-600 bg-white hover:bg-[#faf7f3] border border-[#e6e1da] rounded-xl px-4 py-3 transition-colors leading-snug"
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  )
}
