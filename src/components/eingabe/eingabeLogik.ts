/**
 * Bild- und Spracheingabe — reine Logik ohne React/DOM (in Node testbar).
 *
 * Grundsätze (gelten für alle fünf Bereiche):
 * - Erkannte Angaben sind VORSCHLÄGE. Der Nutzer sieht sie vor der Übernahme,
 *   kann jeden Wert ändern oder abwählen und korrigiert danach weiter im Formular.
 *   Abgeschickt wird nie automatisch.
 * - Was nicht erkannt wurde, bleibt offen — hier wird nichts ergänzt.
 * - Angaben aus Bild oder Sprache sind keine Prüfung am Fahrzeug.
 */

export type EingabeZiel = 'kaufcheck' | 'verkaufscheck' | 'autofinder' | 'autokosten'

export interface Option { value: string; label: string }

export interface FeldSpez {
  key: string
  label: string
  /** text: einzeilig · langtext: mehrzeilig · zahl: Zahl (deutsche Schreibweise) ·
   *  auswahl: genau ein Wert aus `optionen` · liste: mehrere Werte aus `optionen` */
  art: 'text' | 'langtext' | 'zahl' | 'auswahl' | 'liste'
  optionen?: Option[]
  einheit?: string
}

export interface Vorschlag {
  spez: FeldSpez
  /** Bearbeitbarer Wert: Text bzw. Liste gewählter Optionswerte. */
  wert: string | string[]
  an: boolean
}

// ── Bilddatei ───────────────────────────────────────────────────────────────

export const BILD_TYPEN = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
/** Grenze für die Originaldatei vor dem Verkleinern im Browser. */
export const MAX_BILD_ROH_BYTES = 20 * 1024 * 1024
/** Grenze dessen, was an den Server geht (Server: 4,5 MB). */
export const MAX_BILD_SENDEN_BYTES = 4_500_000

export function pruefeBildDatei(typ: string, groesse: number): string | null {
  const t = (typ || '').toLowerCase()
  // Manche Browser liefern für HEIC einen leeren Typ; die Endung prüft der Aufrufer.
  if (t && !BILD_TYPEN.includes(t)) return 'Bitte wähle ein Bild im Format JPG, PNG, WebP oder HEIC.'
  if (groesse <= 0) return 'Die Datei ist leer.'
  if (groesse > MAX_BILD_ROH_BYTES) return 'Das Bild ist zu groß (höchstens 20 MB).'
  return null
}

/** Größe des Inhalts einer Data-URL in Bytes (ohne Präfix). */
export function dataUrlBytes(dataUrl: string): number {
  const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1)
  const pad = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0
  return Math.floor((b64.length * 3) / 4) - pad
}

/** Zielgröße beim Verkleinern: längste Kante höchstens `max` Pixel, Seitenverhältnis bleibt. */
export function zielMasse(breite: number, hoehe: number, max = 1600): { breite: number; hoehe: number } {
  const laengste = Math.max(breite, hoehe)
  if (laengste <= max) return { breite, hoehe }
  const f = max / laengste
  return { breite: Math.round(breite * f), hoehe: Math.round(hoehe * f) }
}

// ── Spracheingabe ───────────────────────────────────────────────────────────

export const SPRACHE_NICHT_UNTERSTUETZT =
  'Dein Browser unterstützt keine Spracheingabe. Nutze die Diktierfunktion deiner Tastatur oder tippe die Angaben ein.'

/** Verständlicher Text zu den Fehlercodes der Web Speech API. */
export function sprachFehlerText(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Das Mikrofon ist nicht freigegeben. Erlaube den Zugriff in den Browser-Einstellungen (Schloss-Symbol neben der Adresse) oder tippe die Angaben ein.'
    case 'audio-capture':
      return 'Es wurde kein Mikrofon gefunden. Prüfe, ob ein Mikrofon angeschlossen und freigegeben ist.'
    case 'no-speech':
      return 'Es wurde nichts Gesprochenes erkannt. Versuche es noch einmal und sprich etwas näher am Mikrofon.'
    case 'network':
      return 'Die Spracherkennung braucht eine Internetverbindung. Bitte prüfe deine Verbindung oder tippe die Angaben ein.'
    case 'language-not-supported':
      return 'Deutsch wird von der Spracherkennung dieses Browsers nicht unterstützt. Bitte tippe die Angaben ein.'
    case 'aborted':
      return ''
    default:
      return 'Die Spracheingabe hat nicht funktioniert. Bitte versuche es erneut oder tippe die Angaben ein.'
  }
}

/** Neuen erkannten Text an bestehenden anhängen (genau ein Leerzeichen dazwischen). */
export function textAnhaengen(alt: string, neu: string): string {
  const n = neu.trim()
  if (!n) return alt
  if (!alt.trim()) return n
  return alt.replace(/\s+$/, '') + ' ' + n
}

// ── Vorschläge ──────────────────────────────────────────────────────────────

function alsText(wert: unknown, spez: FeldSpez): string | null {
  if (typeof wert === 'number' && Number.isFinite(wert)) {
    return spez.art === 'zahl' ? String(wert).replace('.', ',') : String(wert)
  }
  if (typeof wert === 'string' && wert.trim()) return wert.trim()
  return null
}

/**
 * Baut aus der Serverantwort die Vorschlagsliste — nur für Felder, die das
 * Formular kennt, und nur mit Werten, die zum Feld passen. Unbekanntes fällt weg.
 */
export function vorschlaegeAusAntwort(specs: FeldSpez[], felder: Record<string, unknown> | null | undefined): Vorschlag[] {
  if (!felder || typeof felder !== 'object') return []
  const aus: Vorschlag[] = []
  for (const spez of specs) {
    const roh = felder[spez.key]
    if (roh === undefined || roh === null) continue
    if (spez.art === 'liste') {
      const erlaubt = new Set((spez.optionen ?? []).map((o) => o.value))
      const werte = (Array.isArray(roh) ? roh : [roh]).filter((w): w is string => typeof w === 'string' && erlaubt.has(w))
      if (werte.length) aus.push({ spez, wert: werte, an: true })
      continue
    }
    if (spez.art === 'auswahl') {
      if (typeof roh === 'string' && (spez.optionen ?? []).some((o) => o.value === roh)) aus.push({ spez, wert: roh, an: true })
      continue
    }
    const t = alsText(roh, spez)
    if (t !== null) aus.push({ spez, wert: t, an: true })
  }
  return aus
}

/** Lesbarer Wert für die Prüfansicht. */
export function anzeigeWert(v: Vorschlag): string {
  const label = (val: string) => v.spez.optionen?.find((o) => o.value === val)?.label ?? val
  if (Array.isArray(v.wert)) return v.wert.map(label).join(', ')
  return v.spez.art === 'auswahl' ? label(v.wert) : v.wert
}

/** Nur angehakte, nicht leere Vorschläge — als Text bzw. Liste je Feld. */
export function angenommeneWerte(vorschlaege: Vorschlag[]): Record<string, string | string[]> {
  const aus: Record<string, string | string[]> = {}
  for (const v of vorschlaege) {
    if (!v.an) continue
    if (Array.isArray(v.wert)) {
      if (v.wert.length) aus[v.spez.key] = v.wert
    } else if (v.wert.trim()) {
      aus[v.spez.key] = v.wert.trim()
    }
  }
  return aus
}

/** Deutsche Zahl (12.500 / 6,5) → number; ungültig → null. */
export function zuZahl(s: string): number | null {
  const t = s.trim().replace(/\s/g, '').replace(/€|km|ps/gi, '')
  if (!t) return null
  const ohneTausender = /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t) ? t.replace(/\./g, '') : t
  const n = Number(ohneTausender.replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

/** Zahl als ganze Zahl (für PS, km, Euro); ungültig → null. */
export function zuGanzzahl(s: string): number | null {
  const n = zuZahl(s)
  return n === null ? null : Math.round(n)
}

export const PRUEF_HINWEIS =
  'Automatisch erkannte Angaben. Bitte prüfe jeden Wert, bevor du ihn übernimmst. ' +
  'Angaben aus Bildern oder Sprache sind keine Prüfung am Fahrzeug.'
