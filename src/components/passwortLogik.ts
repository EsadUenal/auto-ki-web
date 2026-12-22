// Reine Logik für „Passwort zurücksetzen“ (R-05), ohne JSX: in Node-Tests importierbar.

/** Gleiche Mindestlänge wie Registrierung und Backend (PASSWORT_MIN_ZEICHEN). */
export const PASSWORT_MIN_ZEICHEN = 8

/** Fehler im neuen Passwort, sonst null. */
export function passwortFehler(pw: string, wiederholung: string): string | null {
  if (pw.length < PASSWORT_MIN_ZEICHEN) return `Das Passwort muss mindestens ${PASSWORT_MIN_ZEICHEN} Zeichen haben.`
  if (pw !== wiederholung) return 'Die Passwörter stimmen nicht überein.'
  return null
}

/** Token aus dem Fragment eines Links (#token=...); leer, wenn keiner vorhanden ist. */
export function tokenAusHash(hash: string): string {
  return new URLSearchParams(hash.replace(/^#/, '')).get('token')?.trim() ?? ''
}
