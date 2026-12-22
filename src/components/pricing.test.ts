import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { KONTINGENT, PREIS } from './angebot.ts'
import test from 'node:test'

/**
 * Struktureller Vertrag der finalen Consumer-Preisseite (Pricing V1 FINAL).
 *
 * Die Vorgängerfassung prüfte 9,99 / 7,99 und „kein Monatsabo". Beides ist mit
 * dieser Runde bewusst überholt: die Preise wurden gesenkt und ENFAL Plus ist
 * als einziges neues Abo hinzugekommen. Die Assertions sind deshalb nicht
 * gelockert, sondern auf den neuen Vertrag umgeschrieben.
 */

const pricing  = readFileSync(new URL('./PricingView.tsx', import.meta.url), 'utf8')
const sidebar  = readFileSync(new URL('./Sidebar.tsx', import.meta.url), 'utf8')
const app      = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8')
const settings = readFileSync(new URL('./SettingsView.tsx', import.meta.url), 'utf8')
const gate     = readFileSync(new URL('./PurchaseGate.tsx', import.meta.url), 'utf8')

test('A: Free zeigt 5 AutoFinder-Suchen pro Monat', () => {
  assert.match(pricing, /5 AutoFinder-Suchen pro Monat/)
  assert.match(pricing, /ENFAL Free/)
  assert.match(pricing, />0 €</)
})

test('B: Free zeigt 5 KI-Chat-Nachrichten pro Monat (SEC-05)', () => {
  assert.match(pricing, /'5 KI-Chat-Nachrichten pro Monat'/)
  assert.doesNotMatch(pricing, /'20 KI-Chat-Nachrichten/)
})

test('C: KaufCheck kostet 5,99 € einmalig', () => {
  // L3: Die Preisseite zeigt an dieser Stelle PREIS.kaufcheck; der Wert ist unverändert 5,99 €.
  assert.match(pricing, /title="KaufCheck"[\s\S]{0,120}price=\{PREIS\.kaufcheck\}/)
  assert.equal(PREIS.kaufcheck, '5,99 €')
  assert.match(pricing, /einmalig pro Check/)
})

test('D: VerkaufsCheck kostet 8,99 € einmalig', () => {
  assert.match(pricing, /title="VerkaufsCheck"[\s\S]{0,120}price=\{PREIS\.verkaufscheck\}/)
  assert.equal(PREIS.verkaufscheck, '8,99 €')
})

test('E: ENFAL Plus kostet 16,99 € pro Monat', () => {
  assert.match(pricing, /\{PREIS\.plus\}<\/span>/)
  assert.match(pricing, /\{PREIS\.plus\} pro Monat\. Verlängert sich/)
  assert.equal(PREIS.plus, '16,99 €')
  assert.match(pricing, /pro Monat/)
  assert.match(pricing, /ENFAL Plus/)
})

test('F/G/H/I: Plus nennt alle enthaltenen Kontingente', () => {
  assert.match(pricing, /`\$\{KONTINGENT\.plusKaufchecks\} KaufChecks pro Monat`/)
  assert.match(pricing, /`\$\{KONTINGENT\.plusVerkaufschecks\} VerkaufsCheck pro Monat`/)
  assert.match(pricing, /`\$\{KONTINGENT\.autofinderPlus\} AutoFinder-Suchen pro Monat`/)
  assert.match(pricing, /`\$\{KONTINGENT\.chatPlus\} KI-Chat-Nachrichten pro Monat`/)
  assert.deepEqual([KONTINGENT.plusKaufchecks, KONTINGENT.plusVerkaufschecks, KONTINGENT.autofinderPlus, KONTINGENT.chatPlus], [5, 1, 50, 100])
})

test('J: Autokosten ist in Free UND Plus unbegrenzt', () => {
  assert.match(pricing, /Autokosten unbegrenzt/)
  const treffer = pricing.match(/Autokosten unbegrenzt/g) || []
  assert.ok(treffer.length >= 2, 'in Free- und Plus-Liste genannt')
})

test('K: die alten Consumer-Preise sind vollständig verschwunden', () => {
  assert.doesNotMatch(pricing, /9,99|7,99/)
})

test('Guthaben-Zusage: Einzelchecks verfallen nicht, Plus-Kontingente schon', () => {
  assert.match(pricing, /Dein Guthaben verfällt nicht\./)
  // Plus-Kontingente werden je bezahltem Zeitraum neu gesetzt (app/plus.py),
  // Uebertrag gibt es nicht — genau das muss hier stehen.
  assert.match(pricing, /mit jedem Abrechnungszeitraum erneuert/)
  assert.match(pricing, /Einzeln gekaufte Checks behältst du dauerhaft/)
})

test('Abo-Transparenz ist fachlich korrekt formuliert', () => {
  // Automatische Verlängerung wird ausdrücklich genannt …
  assert.match(pricing, /Verlängert sich automatisch um einen Monat, bis du kündigst/)
  // … und die Kündigung wirkt zum Periodenende, nicht sofort. Ein "jederzeit
  // sofort beendbar" wäre gegenüber dem Stripe-Verhalten schlicht falsch.
  assert.match(pricing, /läuft Plus bis zum Ende des bezahlten Monats weiter/)
  assert.match(pricing, /Keine Mindestlaufzeit, keine Jahresbindung/)
  assert.doesNotMatch(pricing, /jederzeit sofort/)
})

test('Legacy-Abos werden auf der Preisseite nicht beworben', () => {
  assert.doesNotMatch(pricing, /\b(Light|Pro|Max)-Abo\b/)
  assert.doesNotMatch(pricing, /abo_typ/)
})

test('CTAs: Checks über den bestehenden Flow, Plus über den Checkout', () => {
  assert.match(pricing, /sessionStorage\.setItem\(RETURN_TO_KEY, path\)/)
  assert.match(pricing, /navigate\('\/login'\)/)
  assert.match(pricing, /cta="KaufCheck starten"/)
  assert.match(pricing, /cta="VerkaufsCheck starten"/)
  assert.match(pricing, /ENFAL Plus starten/)
  // Anonym: erst Login mit ReturnTo, dann zurück zur Preisseite.
  assert.match(pricing, /sessionStorage\.setItem\(RETURN_TO_KEY, '\/pricing'\)/)
  assert.match(pricing, /<PlusCheckout/)
})

test('kein Testmodus-Text auf der Preisseite', () => {
  assert.doesNotMatch(pricing, /Testmodus/)
})

test('Plus-Checkout sendet nur den Produktschlüssel, nie einen Betrag', () => {
  assert.match(gate, /apiKaufePlus\(agb, widerruf\)/)
  const block = gate.slice(gate.indexOf('export function PlusCheckout'))
  assert.doesNotMatch(block, /\b(preis|amount|unit_amount|betrag)\b\s*[:,]/i)
})

test('Pflicht-Zustimmungen auch beim Abo', () => {
  assert.match(gate, /disabled=\{!agb \|\| !widerruf \|\| laedt\}/)
  assert.match(gate, /Widerrufsrecht/)
})

test('Sidebar nennt den Bereich nur Preise', () => {
  assert.match(sidebar, /label: 'Preise'/)
  assert.doesNotMatch(sidebar, /Preise & Abo/)
})

test('Pricing ist öffentlich; Legacy-Abos bleiben in Settings verwaltbar', () => {
  assert.match(app, /path="\/pricing" element=\{<PricingView \/>\}/)
  assert.doesNotMatch(app, /path="\/pricing" element=\{<Guard/)
  // Plus zählt für Verwaltung/Kündigung als Abo, ohne abo_typ anzufassen.
  assert.match(settings, /const hatAbo = hatLegacyAbo \|\| !!user\.plus_aktiv/)
  assert.match(settings, /hatLegacyAbo = user\.abo_typ !== 'none'/)
})

// ── Öffentliche Seiten + E-Books: Release-Prüfung ─────────────────────────────

const ebooks = readFileSync(new URL('./EbookView.tsx', import.meta.url), 'utf8')
const appTsx = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8')

test('Produktnamen einheitlich: KaufCheck / VerkaufsCheck (keine Bindestrich-Varianten)', () => {
  assert.match(sidebar, /label: 'KaufCheck'/)
  assert.match(sidebar, /label: 'VerkaufsCheck'/)
  for (const q of [sidebar, kaufView(), verkaufView()]) {
    assert.doesNotMatch(q.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, ''), /['>]\s*(ENFAL · )?Kauf-Check|Verkaufs-Check['<]/)
  }
})

test('Sidebar: Logo führt zur Startseite, Abgemeldete sehen "Anmelden"', () => {
  assert.match(sidebar, /<Link to="\/" onClick=\{onMobileClose\}/)
  assert.match(sidebar, /\{!user && !isLoading && \(\s*<NavLink\s+to="\/login"/)
})

test('E-Books: keine E-Mail-Lieferung versprochen (es gibt keinen E-Mail-Versand)', () => {
  assert.doesNotMatch(ebooks, /per E-Mail|E-Mail zugeschickt|Download-Link per/)
  assert.match(ebooks, /„Meine E-Books“/)
})

test('E-Books: Ladefehler des Katalogs wird verständlich angezeigt', () => {
  assert.match(ebooks, /\.catch\(\(\) => setLadeFehler\(true\)\)/)
  assert.match(ebooks, /E-Books konnten gerade nicht geladen werden/)
})

test('Unbekannte Pfade zeigen eine 404-Seite statt einer leeren Fläche', () => {
  assert.match(appTsx, /<Route path="\*" element=\{<NichtGefunden \/>\} \/>/)
  assert.match(appTsx, /Diese Seite gibt es nicht\./)
})

function kaufView() { return readFileSync(new URL('./KaufCheckView.tsx', import.meta.url), 'utf8') }
function verkaufView() { return readFileSync(new URL('./VerkaufsCheckView.tsx', import.meta.url), 'utf8') }

test('Login/Registrierung: Netzwerk- und Proxyfehler erscheinen nie als Rohtext', () => {
  const client = readFileSync(new URL('../api/client.ts', import.meta.url), 'utf8')
  assert.match(client, /catch \{\s*\/\/[^\n]*\n[^\n]*\n\s*throw new Error\(BACKEND_NICHT_ERREICHBAR\)/)
  assert.match(client, /return authAntwort\(res, 'Die Anmeldung'\)/)
  assert.match(client, /return authAntwort\(res, 'Die Registrierung'\)/)
  assert.match(client, /await res\.json\(\)\.catch\(\(\) => null\)/)
})

// ── Pricing-/Entitlement-Audit: E-Books raus, Plus-Zustand, Kontingent-Copy ──
//
// Die Aussagen der Preisseite muessen zu dem passen, was der Server tatsaechlich
// tut. Geprueft wird deshalb nicht nur "steht da ein Text", sondern der
// jeweilige fachliche Kern: Check-Kontingente folgen dem Abrechnungszeitraum
// (app/plus.py, grant_periode auf invoice.paid), AutoFinder/Chat dem
// UTC-Kalendermonat (app/usage_limit.py), gekauftes Guthaben verfaellt nie.

test('Q: ein aktives Plus zeigt den Zustand statt eines zweiten Kaufknopfes', () => {
  // Der Server lehnt ein zweites Abo mit 409 ab (payments._hat_laufendes_abo) —
  // ein Kaufknopf koennte hier also nur in eine Fehlermeldung fuehren.
  assert.match(pricing, /user\?\.plus_aktiv \?/)
  assert.match(pricing, /ENFAL Plus aktiv/)
  assert.match(pricing, /Abo verwalten/)
  assert.match(pricing, /to="\/settings"/)
  // Der Kaufknopf existiert weiterhin — aber nur im Nicht-Plus-Zweig.
  const abZustand = pricing.slice(pricing.indexOf('user?.plus_aktiv ?'))
  const zweig = abZustand.indexOf(') : (')
  assert.ok(zweig > 0 && abZustand.indexOf('ENFAL Plus starten') > zweig,
    'der Kaufknopf steht im else-Zweig')
})

test('Q2: Plus-Kontingent-Copy trennt Abrechnungszeitraum und Kalendermonat', () => {
  assert.match(pricing, /mit jedem Abrechnungszeitraum erneuert/)
  assert.match(pricing, /nicht Genutztes wird\s*\r?\n?\s*nicht übertragen/)
  assert.match(pricing, /AutoFinder- und Chat-Kontingente zählen je Kalendermonat/)
  assert.match(pricing, /Einzeln gekaufte Checks behältst du dauerhaft/)
  // Die alte, fuer die Check-Kontingente falsche Formulierung ist weg:
  // sie verfallen zum Ende des BEZAHLTEN Zeitraums, nicht zum Monatsende.
  assert.doesNotMatch(pricing, /Monatliche Kontingente verfallen/)
})

test('Q3: Einmalkäufe sind als solche gekennzeichnet', () => {
  assert.match(pricing, /Einmal zahlen · kein Abo/)
  assert.match(pricing, /Dein Guthaben verfällt nicht\./)
})

test('S: die App-Sidebar führt keinen E-Books-Bereich mehr', () => {
  assert.doesNotMatch(sidebar, /ebooks/i)
  assert.doesNotMatch(sidebar, /BookOpen/)
})

test('T: es gibt keine zweite (mobile) Navigation mit E-Books', () => {
  // Mobile nutzt dieselbe Sidebar (Off-Canvas), es gibt keine getrennte Leiste.
  assert.match(app, /Menü öffnen/)
  // Nur ausfuehrbarer Code zaehlt — der Kommentar an der Route nennt EbookView
  // bewusst, weil die Datei fuer den spaeteren Verkauf erhalten bleibt.
  assert.doesNotMatch(app, /import EbookView/)
  assert.doesNotMatch(app, /<EbookView/)
  // und keine andere sichtbare App-Oberflaeche verlinkt noch dorthin
  for (const datei of ['SettingsView.tsx', 'HelpView.tsx', 'PricingView.tsx']) {
    const code = readFileSync(new URL(`./${datei}`, import.meta.url), 'utf8')
    assert.doesNotMatch(code, /\/ebooks/, datei)
  }
})

test('U: ein alter /ebooks-Aufruf landet kontrolliert, nicht auf einer leeren Fläche', () => {
  assert.match(app, /<Route path="\/ebooks" element=\{<Navigate to="\/pricing" replace \/>\} \/>/)
  // KEIN Link auf eine erfundene Sektion einer fremden Seite.
  assert.doesNotMatch(app, /getenfal\.de\/#?ebooks/)
})

test('V: die E-Book-Inhalte bleiben für den späteren Verkauf erhalten', () => {
  // Entfernt wurde die App-Navigation, nicht das Produkt.
  assert.ok(ebooks.length > 500, 'EbookView.tsx ist weiterhin vorhanden')
  const client = readFileSync(new URL('../api/client.ts', import.meta.url), 'utf8')
  assert.match(client, /apiListEbooks/)
  assert.match(client, /apiDownloadEbook/)
})
