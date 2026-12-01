// HIST-1 — ehrliche Lade- und Speicherzustände für Verlauf (Checks, Chats).
//
// Reine Logik ohne `import.meta`, DOM und festes `fetch`: Die Aufrufer reichen die
// Anfrage als Funktion herein. Dadurch ist alles mit gemocktem Fetch testbar
// (`npm run test:historie`), und `client.ts` bleibt die einzige Stelle, die die
// echte Basis-URL kennt.
//
// Vorher lieferten die Listen-Funktionen bei JEDEM Fehler `[]`: ein abgelaufenes
// Login, ein 5xx oder ein Netzfehler sah aus wie "noch keine Einträge". Und das
// Speichern eines Checks oder einer Chat-Nachricht schluckte jeden Fehler.

// ── Laden ────────────────────────────────────────────────────────────────────

export type LadeFehlerArt = 'anmeldung' | 'server' | 'netz'

export type ListenErgebnis<T> =
  | { ok: true; items: T[] }
  | { ok: false; fehler: LadeFehlerArt }

/** Unterscheidet "leer" (ok, items = []) von "nicht geladen" (ok = false). */
export async function ladeListe<T>(anfrage: () => Promise<Response>): Promise<ListenErgebnis<T>> {
  let res: Response
  try {
    res = await anfrage()
  } catch {
    return { ok: false, fehler: 'netz' }
  }
  if (res.status === 401 || res.status === 403) return { ok: false, fehler: 'anmeldung' }
  if (!res.ok) return { ok: false, fehler: 'server' }
  try {
    const daten: unknown = await res.json()
    if (!Array.isArray(daten)) return { ok: false, fehler: 'server' }
    return { ok: true, items: daten as T[] }
  } catch {
    return { ok: false, fehler: 'server' }
  }
}

export type EinzelErgebnis<T> =
  | { ok: true; wert: T }
  | { ok: false; fehler: LadeFehlerArt }

/** Wie `ladeListe`, für ein einzelnes Objekt (z. B. die Nachrichten einer Unterhaltung). */
export async function ladeEinzel<T>(anfrage: () => Promise<Response>): Promise<EinzelErgebnis<T>> {
  let res: Response
  try {
    res = await anfrage()
  } catch {
    return { ok: false, fehler: 'netz' }
  }
  if (res.status === 401 || res.status === 403) return { ok: false, fehler: 'anmeldung' }
  if (!res.ok) return { ok: false, fehler: 'server' }
  try {
    const daten: unknown = await res.json()
    if (daten === null || typeof daten !== 'object') return { ok: false, fehler: 'server' }
    return { ok: true, wert: daten as T }
  } catch {
    return { ok: false, fehler: 'server' }
  }
}

/** `subjekt` mit Verb, z. B. "Die Nachrichten dieser Unterhaltung konnten". */
export function ladeFehlerText(art: LadeFehlerArt, subjekt: string): string {
  const nichtGeloescht = 'Gespeicherte Einträge sind dadurch nicht gelöscht.'
  switch (art) {
    case 'anmeldung':
      return `${subjekt} nicht geladen werden, weil deine Anmeldung nicht mehr gilt. Bitte melde dich neu an. ${nichtGeloescht}`
    case 'netz':
      return `${subjekt} nicht geladen werden. Prüfe deine Verbindung und versuche es erneut. ${nichtGeloescht}`
    default:
      return `${subjekt} gerade nicht geladen werden. Das liegt am Server, nicht an deinen Einträgen. Bitte versuche es erneut. ${nichtGeloescht}`
  }
}

// ── Listen-Zustand (konto- und anfragegebunden) ──────────────────────────────

export type ListenPhase = 'laedt' | 'ok' | 'fehler'

export interface ListenZustand<T> {
  phase: ListenPhase
  items: T[]
  fehler: LadeFehlerArt | null
  /** Konto, zu dem `items` gehören. `null` = niemand angemeldet. */
  konto: number | null
  /** Laufende Anfragenummer. Nur die jeweils neueste darf den Zustand ändern. */
  anfrage: number
}

export function leereListe<T>(konto: number | null = null): ListenZustand<T> {
  return { phase: 'ok', items: [], fehler: null, konto, anfrage: 0 }
}

/** Beginnt ein Laden. Bei Kontowechsel werden Einträge des anderen Kontos verworfen. */
export function ladenBeginnt<T>(z: ListenZustand<T>, konto: number | null): ListenZustand<T> {
  const gleichesKonto = z.konto === konto
  return {
    phase: 'laedt',
    items: gleichesKonto ? z.items : [],
    fehler: null,
    konto,
    anfrage: z.anfrage + 1,
  }
}

/**
 * Übernimmt ein Ergebnis NUR, wenn es zur zuletzt gestarteten Anfrage und zum
 * aktuellen Konto gehört. Späte Antworten einer älteren Anfrage oder eines
 * anderen Kontos ändern nichts. Bei Fehler bleiben bereits geladene Einträge
 * desselben Kontos erhalten.
 */
export function ladenErgebnis<T>(
  z: ListenZustand<T>, konto: number | null, anfrage: number, ergebnis: ListenErgebnis<T>,
): ListenZustand<T> {
  if (z.konto !== konto || z.anfrage !== anfrage) return z
  if (ergebnis.ok) return { ...z, phase: 'ok', items: ergebnis.items, fehler: null }
  return { ...z, phase: 'fehler', fehler: ergebnis.fehler }
}

/** Entfernt einen Eintrag lokal (z. B. nach Löschen), ohne Phase oder Konto zu ändern. */
export function eintragEntfernen<T extends { id: number }>(z: ListenZustand<T>, id: number): ListenZustand<T> {
  return { ...z, items: z.items.filter((i) => i.id !== id) }
}

// ── Speichern ────────────────────────────────────────────────────────────────

/**
 * Warum ein Speichern scheiterte. Wichtig für die ehrliche Meldung:
 *  - `anmeldung`  Anfrage wurde vor dem Schreiben abgewiesen (401/403).
 *  - `abgelehnt`  Server hat die Anfrage abgelehnt (andere 4xx, z. B. zu groß).
 *  - `server`     Serverfehler (5xx): ob geschrieben wurde, ist nicht sicher.
 *  - `netz`       Keine Antwort (Timeout, Abbruch): geschrieben sein kann trotzdem.
 */
export type SpeicherFehlerArt = 'anmeldung' | 'abgelehnt' | 'server' | 'netz'

export class SpeicherFehler extends Error {
  readonly art: SpeicherFehlerArt
  constructor(art: SpeicherFehlerArt) {
    super(`Speichern fehlgeschlagen (${art})`)
    this.name = 'SpeicherFehler'
    this.art = art
  }
}

/** Führt ein schreibendes Request aus; wirft nur `SpeicherFehler`. */
export async function speichere<T>(anfrage: () => Promise<Response>): Promise<T> {
  let res: Response
  try {
    res = await anfrage()
  } catch {
    throw new SpeicherFehler('netz')
  }
  if (res.status === 401 || res.status === 403) throw new SpeicherFehler('anmeldung')
  if (res.status >= 500) throw new SpeicherFehler('server')
  if (!res.ok) throw new SpeicherFehler('abgelehnt')
  try {
    return (await res.json()) as T
  } catch {
    // Antwort 2xx, Inhalt nicht lesbar: geschrieben wurde sehr wahrscheinlich.
    // Nicht als Erfolg mit ID ausgeben, aber auch nicht als sicher verloren.
    throw new SpeicherFehler('server')
  }
}

export type SpeicherObjekt = 'check' | 'nachricht' | 'rueckfrage'

/**
 * Ehrlicher Hinweis. Er sagt nur, was bekannt ist: Die Anzeige bleibt erhalten,
 * der Eintrag ist (möglicherweise) nicht im Verlauf. Er behauptet weder, dass
 * Daten verloren sind, noch dass ein Kontingent zurückgegeben wird, und er
 * startet nichts neu.
 */
export function speicherHinweis(art: SpeicherFehlerArt, objekt: SpeicherObjekt): string {
  const was = objekt === 'check'
    ? 'Diese Analyse'
    : objekt === 'rueckfrage' ? 'Diese Rückfrage samt Antwort' : 'Dieser Austausch'
  const bleibt = objekt === 'check'
    ? 'Das Ergebnis bleibt hier sichtbar; die Analyse wurde nicht erneut ausgeführt.'
    : 'Die Antwort bleibt hier sichtbar.'
  switch (art) {
    case 'anmeldung':
      return `${was} konnte nicht im Verlauf gespeichert werden, weil deine Anmeldung nicht mehr gilt. ${bleibt} Melde dich neu an, wenn du sie später im Verlauf brauchst.`
    case 'abgelehnt':
      return `${was} wurde vom Server nicht im Verlauf gespeichert. ${bleibt} Bitte sichere den Inhalt bei Bedarf selbst.`
    case 'netz':
      return `${was} konnte wegen einer Verbindungsstörung nicht bestätigt im Verlauf gespeichert werden. ${bleibt} Ob sie dennoch gespeichert wurde, siehst du nach dem nächsten Laden des Verlaufs. Erneutes Speichern bieten wir nicht an, damit keine doppelten Einträge entstehen.`
    default:
      return `${was} konnte wegen eines Serverfehlers nicht bestätigt im Verlauf gespeichert werden. ${bleibt} Ob sie dennoch gespeichert wurde, siehst du nach dem nächsten Laden des Verlaufs. Erneutes Speichern bieten wir nicht an, damit keine doppelten Einträge entstehen.`
  }
}
