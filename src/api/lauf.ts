// HIST-2A — bezahlte Check-Läufe: Kennung, Status und ehrliche Folgeschritte.
//
// Reine Logik ohne `import.meta` (testbar mit `npm run test:historie`).
//
// Der Client erzeugt die Laufkennung VOR dem Request. Der Server legt den Lauf
// darunter an (gleicher Commit wie die Kontingententnahme) und speichert den Check
// selbst, bevor er antwortet. Geht die Antwort verloren, fragt der Client den
// Status dieser Kennung ab — er startet nie blind eine neue, bezahlte Analyse.


/** 32 Hex-Zeichen, wie der Server sie erwartet. */
export function neueLaufId(): string {
  return crypto.randomUUID().replace(/-/g, '')
}

/** Die Antwort des Laufs fehlt: Ob er abgeschlossen wurde, weiß nur der Server. */
export class LaufUnklarError extends Error {
  readonly laufId: string
  constructor(laufId: string) {
    super('Ausgang des Laufs unklar')
    this.name = 'LaufUnklarError'
    this.laufId = laufId
  }
}

/** Statuscodes, bei denen der Server den Lauf womöglich noch abgeschlossen hat. */
export function istAusgangUnklar(status: number): boolean {
  return status === 502 || status === 504
}

export type LaufZustand = 'laufend' | 'ergebnis' | 'abgeschlossen' | 'erstattet' | 'legacy_offen' | 'geloescht'

export interface LaufStatus {
  lauf_id: string
  typ: 'kauf' | 'verkauf'
  status: LaufZustand | string
  check_id: number | null
}

// Bewusst ohne Import aus ./historie: Node lädt in den Tests keine endungslosen Imports.
export type LaufAbfrage =
  | { ok: true; wert: LaufStatus }
  | { ok: false; fehler: 'anmeldung' | 'server' | 'netz' | 'nicht_gestartet' }

/** 404 heißt hier: zu dieser Kennung gibt es keinen eigenen Lauf (nichts gestartet, nichts berechnet). */
export async function ladeLaufStatus(anfrage: () => Promise<Response>): Promise<LaufAbfrage> {
  let res: Response
  try {
    res = await anfrage()
  } catch {
    return { ok: false, fehler: 'netz' }
  }
  if (res.status === 404) return { ok: false, fehler: 'nicht_gestartet' }
  if (res.status === 401 || res.status === 403) return { ok: false, fehler: 'anmeldung' }
  if (!res.ok) return { ok: false, fehler: 'server' }
  try {
    const daten: unknown = await res.json()
    if (daten === null || typeof daten !== 'object') return { ok: false, fehler: 'server' }
    return { ok: true, wert: daten as LaufStatus }
  } catch {
    return { ok: false, fehler: 'server' }
  }
}

export type LaufSchritt = 'oeffnen' | 'speichern' | 'warten' | 'nicht_berechnet' | 'geloescht' | 'unbekannt'

/** Was der Client mit einem Laufstatus tun darf — nie eine neue Analyse. */
export function schrittNachStatus(s: Pick<LaufStatus, 'status' | 'check_id'>): LaufSchritt {
  if (s.check_id != null) return 'oeffnen'
  switch (s.status) {
    case 'ergebnis':
    case 'legacy_offen':
      return 'speichern'
    case 'laufend':
      return 'warten'
    case 'erstattet':
      return 'nicht_berechnet'
    case 'geloescht':
      return 'geloescht'
    default:
      return 'unbekannt'
  }
}

export type SpeicherZustand = 'ausstehend' | 'fehlgeschlagen' | 'unklar'

/** Hinweis nach dem Lauf. Sagt nur, was der Server bestätigt hat. */
export function laufHinweis(zustand: SpeicherZustand): string {
  switch (zustand) {
    case 'ausstehend':
      return 'Die Analyse ist auf dem Server gesichert, steht aber noch nicht in deinem Verlauf. '
        + 'Du kannst sie jetzt im Verlauf speichern, ohne neue Analyse und ohne erneute Abbuchung.'
    case 'fehlgeschlagen':
      return 'Die Analyse wird hier angezeigt, ihre Speicherung im Verlauf ist aber nicht bestätigt. '
        + 'Prüfe den Status später; es wird keine neue Analyse gestartet.'
    default:
      return 'Die Antwort des Servers ist nicht angekommen. Ob die Analyse abgeschlossen wurde, prüfen wir über ihren Status. '
        + 'Es wird keine neue Analyse gestartet und nichts erneut abgebucht.'
  }
}

/** Text zum abgefragten Status (für die Schritte ohne direkte Aktion). */
export function statusText(schritt: LaufSchritt | 'nicht_gestartet' | 'fehler'): string {
  switch (schritt) {
    case 'warten':
      return 'Die Analyse läuft noch oder ihr Ausgang ist noch offen. Bitte prüfe den Status in ein paar Minuten erneut.'
    case 'nicht_berechnet':
      return 'Dieser Lauf wurde ohne gespeichertes Ergebnis beendet und dir nicht berechnet.'
    case 'geloescht':
      return 'Du hast diesen Check gelöscht. Er wird nicht wiederhergestellt.'
    case 'nicht_gestartet':
      return 'Zu diesem Versuch wurde kein Lauf gestartet. Es wurde nichts berechnet.'
    case 'fehler':
      return 'Der Status konnte gerade nicht abgefragt werden. Bitte versuche es erneut.'
    default:
      return 'Der Status ist unbekannt. Bitte prüfe deinen Verlauf.'
  }
}
