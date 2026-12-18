/**
 * KCR-20 (Live 18.12.2026): das Tageslimit für Check-Versuche antwortet mit 429 und
 * `{ fehler: { code: 'zu_viele_versuche', nachricht: 'Du hast heute sehr viele Analysen gestartet.
 * Bitte versuche es morgen wieder.' } }`. Angezeigt wurde stattdessen „Gerade sind viele Anfragen
 * unterwegs … versuche es erneut“ — ein sofortiger neuer Versuch scheitert aber bis zum Tageswechsel.
 * Für diesen bekannten, nutzerbezogenen Code gilt der fertige Servertext; alles andere bleibt beim
 * übergebenen allgemeinen Text (keine internen Fehlermeldungen in der Oberfläche).
 */
export function checkFehlertext(data: unknown, allgemein: string): string {
  const f = data && typeof data === 'object' ? (data as Record<string, unknown>).fehler : null
  if (f && typeof f === 'object') {
    const fehler = f as Record<string, unknown>
    if (fehler.code === 'zu_viele_versuche' && typeof fehler.nachricht === 'string' && fehler.nachricht.trim()) {
      return fehler.nachricht
    }
  }
  return allgemein
}
