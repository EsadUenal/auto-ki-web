/**
 * Eine Quelle für Preise und Kontingente, die Startseite, Plus-Abschnitt, Story und /pricing anzeigen
 * (Landingpage V2, L3). Vorher standen dieselben Zahlen an vier Stellen und konnten auseinanderlaufen.
 *
 * Die Werte entsprechen Pricing V1 und den Standardwerten des Backends (app/config.py:
 * CHAT_FREE/PLUS_LIMIT_MONATLICH, AUTOFINDER_FREE/PLUS_LIMIT_MONATLICH, AUTOFINDER_ANONYM_DEMO_PRO_TAG,
 * PLUS_KAUFCHECKS/VERKAUFSCHECKS_PRO_MONAT). Ändern nur nach ausdrücklicher Angebotsentscheidung;
 * Texte mit Mehrzahl ("KaufChecks") sind für die heutigen Werte formuliert.
 */
export const PREIS = {
  free: '0 €',
  kaufcheck: '5,99 €',
  verkaufscheck: '8,99 €',
  plus: '16,99 €',
} as const

export const KONTINGENT = {
  autofinderDemoProTag: 1,
  autofinderFree: 5,
  autofinderPlus: 50,
  chatFree: 5,
  chatPlus: 100,
  plusKaufchecks: 5,
  plusVerkaufschecks: 1,
} as const
