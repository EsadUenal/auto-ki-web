import { useCallback, useEffect, useRef, useState } from 'react'
import { SPRACHE_NICHT_UNTERSTUETZT, sprachFehlerText } from './eingabeLogik'

/**
 * Spracheingabe über die im Browser eingebaute Web Speech API — keine neue
 * Abhängigkeit und kein eigener Anbieter. Chrome/Edge (Desktop und Android) und
 * Safari (macOS/iOS) unterstützen sie; Firefox nicht. Dort und bei fehlender
 * Freigabe bleibt die Tastatur (inkl. deren Diktierfunktion) der Weg.
 *
 * Datenschutz: Die Erkennung übernimmt der Browser bzw. dessen Hersteller
 * (Chrome: Google, Safari: Apple, Edge: Microsoft). ENFAL erhält nur den Text.
 */

interface ErkennungsErgebnis { isFinal: boolean; 0: { transcript: string } }
interface ErkennungsEreignis { resultIndex: number; results: ArrayLike<ErkennungsErgebnis> }
interface Erkennung {
  lang: string
  continuous: boolean
  interimResults: boolean
  start(): void
  stop(): void
  abort(): void
  onresult: ((e: ErkennungsEreignis) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}
type ErkennungsKonstruktor = new () => Erkennung

function konstruktor(): ErkennungsKonstruktor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { SpeechRecognition?: ErkennungsKonstruktor; webkitSpeechRecognition?: ErkennungsKonstruktor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export function spracheUnterstuetzt(): boolean {
  return konstruktor() !== null
}

export interface Spracheingabe {
  unterstuetzt: boolean
  hoert: boolean
  /** Noch nicht endgültig erkannter Text (live). */
  zwischentext: string
  fehler: string
  start: () => void
  stop: () => void
}

/** `onText` bekommt jeden endgültig erkannten Abschnitt. */
export function useSpracheingabe(onText: (text: string) => void): Spracheingabe {
  const [hoert, setHoert] = useState(false)
  const [zwischentext, setZwischentext] = useState('')
  const [fehler, setFehler] = useState('')
  const ref = useRef<Erkennung | null>(null)
  const onTextRef = useRef(onText)
  onTextRef.current = onText

  useEffect(() => () => { ref.current?.abort() }, [])

  const stop = useCallback(() => {
    ref.current?.stop()
  }, [])

  const start = useCallback(() => {
    setFehler('')
    const K = konstruktor()
    if (!K) {
      setFehler(SPRACHE_NICHT_UNTERSTUETZT)
      return
    }
    if (!window.isSecureContext) {
      setFehler('Die Spracheingabe funktioniert nur über eine sichere Verbindung (https).')
      return
    }
    ref.current?.abort()
    const r = new K()
    r.lang = 'de-DE'
    r.continuous = true
    r.interimResults = true
    r.onresult = (e) => {
      let zwischen = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const erg = e.results[i]
        if (erg.isFinal) onTextRef.current(erg[0].transcript)
        else zwischen += erg[0].transcript
      }
      setZwischentext(zwischen)
    }
    r.onerror = (e) => {
      const t = sprachFehlerText(e.error)
      if (t) setFehler(t)
    }
    r.onend = () => {
      setHoert(false)
      setZwischentext('')
      if (ref.current === r) ref.current = null
    }
    ref.current = r
    try {
      r.start()
      setHoert(true)
    } catch {
      setFehler(sprachFehlerText(''))
      setHoert(false)
    }
  }, [])

  return { unterstuetzt: konstruktor() !== null, hoert, zwischentext, fehler, start, stop }
}
