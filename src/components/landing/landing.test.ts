// Landingpage-Tests. Wie im übrigen Repo ohne Test-Framework (siehe AGENTS.md):
// Node-eigener Runner, strukturelle Prüfung der Quelldateien.
//
//     npm run test:landing
//
// Der Schwerpunkt liegt bewusst auf dem, was eine Marketingseite kaputtmachen
// kann, ohne dass es beim Draufschauen auffällt:
//   1. Zahlen, die vom eingefrorenen Pricing V1 abweichen
//   2. Behauptungen, die das Produkt nicht deckt, und Links auf Routen oder
//      Bereiche, die es nicht (mehr) gibt
//   3. Bewegung, die Inhalte verschluckt statt sie zu zeigen
//   4. Aufrufe, die auf einer Marketingseite Geld kosten würden

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { KONTINGENT, PREIS } from '../angebot.ts'

const here = dirname(fileURLToPath(import.meta.url))
const lies = (p: string) => readFileSync(join(here, p), 'utf8')

const view = lies('LandingView.tsx')
const header = lies('LandingHeader.tsx')
const footer = lies('LandingFooter.tsx')
const links = lies('links.ts')
const fixture = lies('heroFixture.ts')
const showcase = lies('showcase.ts')
const motion = lies('motion.ts')
const heroDemo = lies('HeroDemo.tsx')
const ablauf = lies('AblaufKarten.tsx')
const storyPanels = lies('StoryPanels.tsx')
const plusStage = lies('PlusStage.tsx')
const styles = lies('styles.ts')
const identitaet = lies('StageIdentitaet.tsx')
const untergrund = lies('StageUntergrund.tsx')
const appTsx = readFileSync(join(here, '..', '..', 'App.tsx'), 'utf8')

/**
 * ALLE Quellen der Landingpage.
 *
 * Bewusst die ganze Fläche und nicht nur LandingView.tsx: mit der zweiten
 * Fassung sind Hero-Demo, Story-Bühnen und Plus in eigene Dateien gewandert.
 * Eine Prüfung, die nur die Hauptdatei liest, würde ab jetzt grün melden, was
 * sie gar nicht mehr sieht.
 */
const DATEIEN = [
  view, header, footer, links, fixture, showcase,
  motion, heroDemo, ablauf, storyPanels, plusStage, styles,
  identitaet, untergrund,
]
const alles = DATEIEN.join('\n')

/**
 * Dieselben Quellen OHNE Kommentare.
 *
 * Das ist kein Detail: diese Dateien ERKLAEREN ausfuehrlich, was sie bewusst
 * nicht tun — "keine Sidebar", "keine Testimonials, keine Marktfuehrerschaft",
 * "Parts, Entdecken und E-Books tauchen bewusst NICHT auf", "/register gibt es
 * nicht". Eine Wortsuche ueber den Rohtext findet genau diese Erklaerungen und
 * meldet damit das Gegenteil dessen, was sie pruefen soll. Geprueft gehoert,
 * was ausgeliefert wird.
 *
 * Bewusst einfacher Stripper (kein Parser): Blockkommentare und
 * Zeilenkommentare, wobei ein `//` nach einem Doppelpunkt stehen bleibt, damit
 * URLs nicht zerschnitten werden.
 */
const ohneKommentare = (q: string) =>
  q.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

const codeAlles = DATEIEN.map(ohneKommentare).join('\n')
const codeView = ohneKommentare(view)
const codeHeader = ohneKommentare(header)
const codeFooter = ohneKommentare(footer)
const codeMotion = ohneKommentare(motion)

// ── A) Genau ein H1 ─────────────────────────────────────────────────────────

test('A: die Seite hat genau ein <h1>', () => {
  const h1 = alles.match(/<h1[\s>]/g) ?? []
  assert.equal(h1.length, 1, `gefunden: ${h1.length}`)
})

test('A: Überschriften-Hierarchie ohne Sprung (h2/h3 vorhanden, kein h4)', () => {
  assert.match(view, /<h2/)
  assert.match(alles, /<h3/)
  assert.doesNotMatch(alles, /<h4/)
})

// ── B/C/T) CTAs ─────────────────────────────────────────────────────────────

test('B: der kostenlose Einstiegs-CTA ist vorhanden', () => {
  assert.match(view, /Kostenlos starten/)
})

test('C: der AutoFinder-CTA zeigt auf /autofinder', () => {
  assert.match(links, /AUTOFINDER_ROUTE = '\/autofinder'/)
  assert.match(view, /AutoFinder ausprobieren/)
  assert.match(alles, /to=\{AUTOFINDER_ROUTE\}/)
})

test('T: der Register-CTA öffnet den Registrieren-Modus einer EXISTIERENDEN Route', () => {
  assert.match(links, /REGISTER_ROUTE = '\/login\?modus=register'/)
  assert.doesNotMatch(codeAlles, /["'`]\/register["'`]/)
  assert.match(appTsx, /<Route path="\/login"/)
  assert.doesNotMatch(appTsx, /<Route path="\/register"/)
})

test('T: Header und Abschluss-CTA nutzen beide denselben Register-Weg', () => {
  assert.match(header, /to=\{REGISTER_ROUTE\}/)
  assert.match(view, /to=\{REGISTER_ROUTE\}/)
})

// ── D/E/F) Kostenlose Kontingente ───────────────────────────────────────────

test('D: die eine anonyme Demo-Suche wird korrekt erwähnt (pro Tag, ohne Konto)', () => {
  assert.match(view, /1 Suche kostenlos testen, ganz ohne Konto/)
  // L3: Zahl kommt aus angebot.ts (unverändert 1).
  assert.match(view, /`\$\{KONTINGENT\.autofinderDemoProTag\} Demo-Suche pro Tag ohne Konto`/)
  assert.equal(KONTINGENT.autofinderDemoProTag, 1)
  assert.doesNotMatch(alles, /Demo-Suche pro Monat/)
})

test('E: Free-Konto nennt 5 AutoFinder-Suchen pro Monat', () => {
  assert.match(view, /`\$\{KONTINGENT\.autofinderFree\} Suchen pro Monat mit kostenlosem Konto`/)
  assert.match(view, /\$\{KONTINGENT\.autofinderFree\} AutoFinder-Suchen/)
  assert.equal(KONTINGENT.autofinderFree, 5)
})

test('F: Free-Konto nennt 5 KI-Chat-Nachrichten pro Monat (SEC-05)', () => {
  assert.match(view, /`\$\{KONTINGENT\.chatFree\} Nachrichten pro Monat im kostenlosen Konto`/)
  assert.match(view, /\$\{KONTINGENT\.chatFree\} KI-Chat-Nachrichten/)
  assert.equal(KONTINGENT.chatFree, 5)
  assert.doesNotMatch(view, /20 (KI-Chat-)?Nachrichten/)
})

test('E/F: kein "unbegrenzt" bei AutoFinder oder Chat — nur bei Autokosten', () => {
  // Jede Nennung von "unbegrenzt" muss sich auf Autokosten beziehen. Geprueft
  // wird das rohe Umfeld inklusive Markup: in PlusStage steht das Wort in einem
  // eigenen <span>, ein reines Buchstabenfenster davor waere leer.
  const quelle = ohneKommentare(alles)
  const stellen = [...quelle.matchAll(/unbegrenzt/g)]
  assert.ok(stellen.length > 0, 'keine Aussage zu "unbegrenzt" gefunden')
  for (const t of stellen) {
    const davor = quelle.slice(Math.max(0, t.index! - 160), t.index!)
    assert.match(davor, /Autokosten/,
      `"unbegrenzt" bezieht sich nicht auf Autokosten: …${davor.slice(-60)}unbegrenzt`)
  }
  assert.doesNotMatch(codeAlles, /(AutoFinder|KI-Chat)[^.]{0,25}unbegrenzt/)
})

// ── G/H/I) Preise ───────────────────────────────────────────────────────────

test('G: KaufCheck kostet 5,99 € einmalig', () => {
  assert.match(alles, /preis: PREIS\.kaufcheck, zusatz: 'einmalig'/)
  assert.match(alles, /Für \$\{PREIS\.kaufcheck\} einmalig\./)
  assert.equal(PREIS.kaufcheck, '5,99 €')
  assert.match(alles, /einmalig/)
})

test('H: VerkaufsCheck kostet 8,99 € einmalig', () => {
  // V2: Preis steht in der VerkaufsCheck-Produktkarte (mit „einmalig pro Check“) und im Preisabschnitt.
  assert.match(view, /titel: 'VerkaufsCheck', to: VERKAUFSCHECK_ROUTE[\s\S]{0,400}preis: PREIS\.verkaufscheck, zusatz: 'einmalig pro Check'/)
  assert.match(view, /preis: PREIS\.verkaufscheck, zusatz: 'einmalig'/)
  assert.equal(PREIS.verkaufscheck, '8,99 €')
  assert.match(view, /einmalig pro Check/)
})

test('I: ENFAL Plus kostet 16,99 € pro Monat', () => {
  assert.match(alles, /preis: PREIS\.plus, zusatz: 'pro Monat'/)
  assert.equal(PREIS.plus, '16,99 €')
  assert.match(alles, /pro Monat/)
})

// ── J/K/L/M) Plus-Kontingente ───────────────────────────────────────────────

test('J/K/L/M: Plus nennt 5 KaufChecks, 1 VerkaufsCheck, 50 AutoFinder, 100 Chat', () => {
  // Entscheidung 7: die Plus-Kontingente stehen genau einmal, im Preisvergleich.
  assert.deepEqual([KONTINGENT.plusKaufchecks, KONTINGENT.plusVerkaufschecks, KONTINGENT.autofinderPlus, KONTINGENT.chatPlus], [5, 1, 50, 100])
  assert.match(view, /\$\{KONTINGENT\.plusKaufchecks\} KaufChecks \/ Monat/)
  assert.match(view, /\$\{KONTINGENT\.plusVerkaufschecks\} VerkaufsCheck \/ Monat/)
  assert.match(view, /\$\{KONTINGENT\.autofinderPlus\} AutoFinder-Suchen \/ Monat/)
  assert.match(view, /\$\{KONTINGENT\.chatPlus\} KI-Chat-Nachrichten \/ Monat/)
})

test('Plus: kein Übertrag wird ehrlich benannt, gekaufte Checks bleiben', () => {
  assert.match(plusStage, /sammeln\s+sich nicht an/)
  assert.match(plusStage, /gekaufte Checks behältst du dauerhaft/)
})

test('Plus: monatlich kündbar ohne unhaltbares "sofort"-Versprechen', () => {
  assert.match(plusStage, /[Mm]onatlich kündbar/)
  assert.match(plusStage, /keine Mindestlaufzeit/)
  assert.match(codeView, /bis zum Ende des bereits/)
  assert.match(codeView, /bezahlten Monats weiter/)
  assert.doesNotMatch(codeAlles, /jederzeit sofort (kündbar|beendbar)/)
})

test('Plus: wiederholt weder Preis noch Kontingente und zeigt keine erfundene Nutzung', () => {
  // Entscheidung 7: Preis und Kontingente stehen direkt darüber in der
  // Preisübersicht. Der Plus-Abschnitt sagt nur noch, für wen Plus ist und
  // welche Regeln gelten.
  const code = ohneKommentare(plusStage)
  assert.doesNotMatch(code, /KONTINGENT|PREIS\.|PLUS_KONTINGENTE|useZaehler/)
  assert.doesNotMatch(showcase, /PLUS_KONTINGENTE/)
  // keine Verbrauchsanzeige und keine Datenquelle, aus der ein Verbrauch stammen könnte
  assert.doesNotMatch(code, /verbleibend|genutzt_|usage|kontingent_rest/i)
  assert.doesNotMatch(code, /useAuth|apiPayments|entitlement/i)
  // Plus folgt direkt auf die Preisübersicht.
  const v = ohneKommentare(view)
  const nachPreisen = v.slice(v.indexOf('<Abschnitt id="preise">'))
  assert.ok(nachPreisen.indexOf('<PlusStage />') > 0, 'Plus fehlt nach den Preisen')
  assert.ok(nachPreisen.indexOf('<PlusStage />') < nachPreisen.indexOf('<AblaufKarten />'), 'Plus nicht direkt nach den Preisen')
})

// ── N/O) Alte Preise ────────────────────────────────────────────────────────

test('N/O: die alten Consumer-Preise 9,99 / 7,99 kommen nicht mehr vor', () => {
  assert.doesNotMatch(alles, /9,99|7,99/)
})

// ── P/Q) Nicht-Consumer-Bereiche ────────────────────────────────────────────

test('P: kein Link auf Ersatzteile/Parts', () => {
  assert.doesNotMatch(codeAlles, /ersatzteile|Ersatzteil|\bParts\b/i)
})

test('Q: kein Link auf Entdecken', () => {
  assert.doesNotMatch(codeAlles, /entdecken/i)
})

test('P/Q: auch Dealer und E-Books werden nicht beworben', () => {
  assert.doesNotMatch(codeAlles, /\/dealer|E-Books|ebooks/i)
})

// ── R) Keine riskanten Fahrzeug-Assets ──────────────────────────────────────

test('R: keine fremden Fahrzeugbilder, Marktplatz- oder Stock-Assets', () => {
  assert.doesNotMatch(alles, /mobile\.de|autoscout|stock|unsplash|pexels|shutterstock/i)
  for (const m of alles.matchAll(/<img[^>]*src=["'{]([^"'}\s]*)/g)) {
    assert.match(m[1], /logo\.svg/, `unerwartetes Bild: ${m[1]}`)
  }
  assert.doesNotMatch(alles, /background-image:\s*url\(/i)
  assert.doesNotMatch(alles, /url\(['"]?https?:/i)
})

test('R: die Fahrzeugidentitaet ist Teil der Buehne, kein eingeklebtes Panel', () => {
  // `autofinder/VehicleIdentityPanel` ist fuer die Ergebnisliste gebaut und
  // bringt eigenen Hintergrund, eigenes Raster und eine harte Trennkante mit.
  // Im Hero las sich das als Bild, das in eine weisse Karte geklebt wurde.
  assert.doesNotMatch(codeAlles, /VehicleIdentityPanel/)
  assert.match(heroDemo, /<StageIdentitaet /)
  assert.match(storyPanels, /<StageIdentitaet /)
  // Die Identitaet bringt selbst KEINEN Kasten mit …
  const code = ohneKommentare(identitaet)
  assert.doesNotMatch(code, /\bbg-\[#|\bborder-r\b|backgroundImage/)
  // … Untergrund, Raster und Wasserzeichen gehoeren der Buehne.
  assert.match(untergrund, /backgroundImage/)
  assert.match(untergrund, /maskImage/)
  assert.match(heroDemo, /<StageUntergrund /)
  assert.match(storyPanels, /<StageUntergrund /)
})

test('R: Identitaet und Analyse liegen in DEMSELBEN Buehnen-Container', () => {
  // Beide Spalten in einem gemeinsamen `relative`-Container, darin der
  // geteilte Untergrund und die weiche Naht. Nur so lesen sie als eine Flaeche.
  for (const [name, quelle] of Object.entries({ HeroDemo: heroDemo, StoryPanels: storyPanels })) {
    const abschnitt = quelle.slice(quelle.indexOf('<StageUntergrund'), quelle.indexOf('<StageIdentitaet') + 200)
    assert.match(abschnitt, /<StageUntergrund /, `${name}: kein geteilter Untergrund`)
    assert.match(abschnitt, /<StageNaht \/>/, `${name}: keine weiche Naht`)
    assert.match(abschnitt, /<StageIdentitaet /, `${name}: Identitaet nicht in der Buehne`)
  }
})

test('R: die Naht ist ein Verlauf, keine harte Kante', () => {
  const naht = untergrund.slice(untergrund.indexOf('export function StageNaht'))
  assert.match(naht, /linear-gradient\(to bottom, transparent/)
  assert.match(naht, /w-px/)
  assert.doesNotMatch(naht, /border-r|border-l/)
})

test('R: das Wasserzeichen laeuft ueber die Naht, statt eine Box zu betonen', () => {
  // Ein Element, das die Trennung ueberquert, ist das staerkste Signal
  // dafuer, dass darunter kein zweites Bild liegt.
  const code = ohneKommentare(untergrund)
  assert.match(code, /left-\[9\.5rem\]/)          // Identitaet ist 15rem breit
  assert.match(code, /rgba\(40,25,10,0\.045\)/)   // sehr zurueckhaltend
})

test('R: die Vorschaudaten sind echt und ungeschönt übernommen', () => {
  assert.match(fixture, /marke: 'BMW'/)
  assert.match(fixture, /user_fit: 93/)
  // auch das Unbequeme: NEAR_BUDGET statt eines glatten Treffers
  assert.match(fixture, /budget_status: 'NEAR_BUDGET'/)
  assert.match(fixture, /image_url: ''/)
})

test('R: die Autokosten der Story kommen aus der ECHTEN Produktrechnung', () => {
  // Nicht nachgebaute Zahlen: ändert sich die Formel, ändert sich die Seite mit.
  assert.match(showcase, /import \{ berechne.*\} from '\.\.\/autokosten\/logic'/)
  assert.match(showcase, /export const SHOWCASE_KOSTEN = berechne\(SHOWCASE_KOSTEN_FORM\)/)
  assert.doesNotMatch(showcase, /gesamtMonat:\s*\d/)   // kein hartkodiertes Ergebnis
})

test('R: die Beispielrechnung weist ihre Annahmen aus', () => {
  assert.match(storyPanels, /Beispielrechnung/)
  assert.match(storyPanels, /sind Annahmen/)
})

// ── S) Routen ───────────────────────────────────────────────────────────────

test('S: der Preis-Teaser verlinkt auf /pricing', () => {
  assert.match(links, /PRICING_ROUTE = '\/pricing'/)
  assert.match(view, /Alle Preise ansehen/)
  assert.match(alles, /to=\{PRICING_ROUTE\}/)
  assert.match(appTsx, /<Route path="\/pricing"/)
})

test('S: alle Produkt-CTAs zeigen auf existierende Routen', () => {
  const routen = ['/autofinder', '/autokosten', '/kaufcheck', '/verkaufscheck', '/pricing', '/login']
  for (const r of routen) {
    assert.match(appTsx, new RegExp(`<Route path="${r}"`), `Route fehlt: ${r}`)
  }
})

// ── U) Footer ───────────────────────────────────────────────────────────────

test('U: der Footer führt alle Rechtsseiten und den Support', () => {
  for (const l of ['/impressum', '/datenschutz', '/agb', '/widerruf']) {
    assert.ok(footer.includes(l), `Footer-Link fehlt: ${l}`)
    assert.match(appTsx, new RegExp(`<Route path="${l}"`), `Route fehlt: ${l}`)
  }
  assert.match(links, /SUPPORT_MAILTO = 'mailto:/)
  assert.match(codeFooter, /href=\{SUPPORT_MAILTO\}/)
  assert.match(codeFooter, /Kontakt \/ Support/)
  assert.match(footer, /Preise/)
  assert.match(footer, /Hilfe/)
  assert.match(footer, /Anmelden/)
})

// ── V) Keine Fake-Claims ────────────────────────────────────────────────────

test('V: keine erfundenen Zahlen, Bewertungen oder Superlative', () => {
  const verboten = [
    /\d[\d.,]*\s*(\+\s*)?(zufriedene\s+)?(Nutzer|Kunden|Bewertungen|Downloads)/i,
    /\d+\s*%\s*(Genauigkeit|zufrieden|Trefferquote)/i,
    /Marktführer|Testsieger|Nummer 1|#1\b/i,
    /garantiert|Garantie|100\s*%\s*sicher/i,
    /Testimonial|Kundenstimme/i,
    /5\s*Sterne|★/,
  ]
  for (const re of verboten) {
    assert.doesNotMatch(codeAlles, re, `unbelegbare Behauptung: ${re}`)
  }
})

test('V: keine Werkstattprüfung-Ersatz-Behauptung, sondern der Gegenteil-Hinweis', () => {
  assert.match(footer, /ersetzt keine technische Fahrzeugprüfung/)
})

test('V: die Schwachstelle der stärkeren Modelle wird dem 118i NICHT zugeschrieben', () => {
  // In der Datenbank steht eine Bremsen-Schwachstelle, die nur M135i/128ti
  // betrifft. Sie hier zu zeigen wäre eine Falschaussage über ein reales
  // Fahrzeug — auch auf einer Marketingseite.
  assert.doesNotMatch(codeAlles, /M135i|128ti/)
})

// ── Motion ──────────────────────────────────────────────────────────────────

test('Motion: die Seite bringt sichtbare Bewegung mit', () => {
  assert.match(motion, /export function useInView/)
  assert.match(motion, /export function useZaehler/)
  assert.match(motion, /export function useSequenz/)
  assert.match(motion, /export function usePhasen/)
  assert.match(motion, /export function useDunkelDarunter/)
  // und sie wird auch benutzt
  assert.match(heroDemo, /usePhasen\(/)
  assert.match(storyPanels, /useZaehler\(/)
  assert.match(storyPanels, /useSequenz\(/)
  assert.match(ablauf, /useInView</)
  assert.match(view, /useInView</)
  assert.match(header, /useDunkelDarunter\(\)/)
  // kein toter Hook: der frühere Fortschrittsrechner ist mit den
  // Schritt-Markern überflüssig geworden und wurde entfernt.
  assert.doesNotMatch(motion, /useScrollFortschritt/)
  // ebenso der Fortschrittsrechner der früheren Scroll-Story (Entscheidung 7)
  assert.doesNotMatch(motion, /useStoryFortschritt/)
})

test('Ablauf: vier Karten Finden, Verstehen, Prüfen, Entscheiden mit ihren Werkzeugen', () => {
  // Entscheidung 7 vom 22.12.2026: kompakte Karten statt Scroll-Story.
  const erwartet = [
    ['finden', 'Finden', 'AutoFinder', 'PanelFinden'],
    ['verstehen', 'Verstehen', 'Autokosten', 'PanelVerstehen'],
    ['pruefen', 'Prüfen', 'KaufCheck', 'PanelPruefen'],
    ['entscheiden', 'Entscheiden', 'Ergebnis', 'PanelEntscheiden'],
  ]
  let letzte = -1
  for (const [id, schritt, produkt, panel] of erwartet) {
    const re = new RegExp(`id: '${id}', schritt: '${schritt}', produkt: '${produkt}'[\\s\\S]{0,600}Panel: ${panel},`)
    const m = ablauf.match(re)
    assert.ok(m, `Karte fehlt oder falsch belegt: ${schritt}`)
    assert.ok(m!.index! > letzte, `Reihenfolge stimmt nicht bei ${schritt}`)
    letzte = m!.index!
  }
  assert.match(view, /<AblaufKarten \/>/)
  assert.match(ablauf, /<section id="ablauf"/)
  assert.match(header, /href: '#ablauf'/)
})

test('Ablauf: natürliches Scrollen, nichts klebt und nichts hält an', () => {
  // Gilt für alle Abschnitte unterhalb des Kopfs. Nur der Seitenkopf darf kleben.
  const flaechen = { LandingView: view, AblaufKarten: ablauf, PlusStage: plusStage, StoryPanels: storyPanels, HeroDemo: heroDemo }
  for (const [name, quelle] of Object.entries(flaechen)) {
    const code = ohneKommentare(quelle)
    assert.doesNotMatch(code, /\bsticky\b|position:\s*'sticky'/, `${name}: klebendes Element`)
    assert.doesNotMatch(code, /h-screen|\d+\s*vh|\bvh`/, `${name}: Höhe an der Bildschirmhöhe (Scrollstrecke)`)
    assert.doesNotMatch(code, /scrollTo\(|scrollY|addEventListener\('(scroll|wheel)'/, `${name}: greift ins Scrollen ein`)
    assert.doesNotMatch(code, /Weiterscrollen|snap-mandatory|snap-y/, `${name}: erzwungene Zwischenschritte`)
  }
  assert.doesNotMatch(ohneKommentare(motion), /useStoryFortschritt|addEventListener\('scroll'/)
})

test('Ablauf: die Produktvorschauen sind verkleinert, nicht bedienbar und für Screenreader verborgen', () => {
  const code = ohneKommentare(ablauf)
  assert.match(code, /const VORSCHAU_BREITE = 520/)
  assert.match(code, /transform: `scale\(\$\{skala\}\)`/)
  assert.match(code, /Math\.min\(1, breite \/ VORSCHAU_BREITE\)/)
  assert.match(code, /aria-hidden="true"\s+data-ablauf-vorschau/)
  assert.match(code, /pointer-events-none origin-top-left select-none/)
  // feste, kompakte Höhe statt der früheren Bühne über die halbe Bildschirmhöhe
  assert.match(code, /h-32 min-w-0 overflow-hidden rounded-xl p-3 sm:h-40 lg:h-44/)
  // Ohne min-w-0 bestimmt die 520 px breite Vorschau die Spaltenbreite (Telefon-Überlauf).
  assert.match(code, /<li key=\{k\.id\} className=\{`min-w-0 /)
  assert.match(code, /flex h-full min-w-0 flex-col/)
  // In den Bühnen gibt es nichts Fokussierbares, das hinter aria-hidden verschwände.
  assert.doesNotMatch(ohneKommentare(storyPanels), /<a |<Link|<button|tabIndex/)
})

test('Ablauf: eine Spalte auf dem Telefon, zwei auf dem Tablet, vier auf dem Desktop', () => {
  assert.match(ablauf, /grid gap-4 sm:grid-cols-2 lg:grid-cols-4/)
  assert.match(ablauf, /<ol className="mt-10 grid/)
})

test('Ablauf: der KaufCheck ist die einzige hervorgehobene Karte', () => {
  const treffer = ablauf.match(/hervor: true/g) ?? []
  assert.equal(treffer.length, 1)
  assert.match(ablauf, /Panel: PanelPruefen, dunkel: true, hervor: true/)
})

test('Produkte: der KaufCheck ist als zentrales Produkt hervorgehoben und mobil zuerst', () => {
  assert.match(view, /titel: 'KaufCheck', to: KAUFCHECK_ROUTE[\s\S]{0,700}hervor: true,/)
  assert.equal((view.match(/hervor: true/g) ?? []).length, 2, 'KaufCheck-Karte und Plus-Preis')
  assert.match(view, /className=\{w\.hervor \? 'order-first md:order-none' : ''\}/)
  assert.match(view, /Kernstück von ENFAL/)
  // Der Hero nennt den KaufCheck zuerst.
  const hero = ohneKommentare(view).slice(ohneKommentare(view).indexOf('<h1'))
  assert.ok(hero.indexOf('Der KaufCheck prüft') < hero.indexOf('Der AutoFinder'), 'KaufCheck nicht zuerst im Hero')
})

test('Copy: keine unbelegten Vergleichs- oder Neuheitsversprechen', () => {
  assert.doesNotMatch(codeAlles, /zum ersten Mal|bis auf den Kilometer|Bestes Verhältnis|einzigartig|revolution/i)
})

test('Motion: bewegt werden nur transform und opacity', () => {
  // Kein Animieren von width/height/top/left — das erzwingt Layout pro Frame.
  const verdaechtig = /transition(-property)?:\s*(width|height|top|left|margin)/i
  assert.doesNotMatch(codeAlles, verdaechtig)
  assert.match(codeMotion, /transform:/)
  assert.match(codeMotion, /opacity:/)
})

test('Motion: keine Bewegung haengt an Scroll-Ereignissen', () => {
  // Ein `scroll`-Listener waere nicht verlaesslich und haelt die Seite
  // auf Trab; Bewegung startet beim Sichtbarwerden (IntersectionObserver).
  assert.doesNotMatch(codeAlles, /addEventListener\('scroll'/)
  assert.match(codeMotion, /new IntersectionObserver/)
})

test('D: jede Ablauf-Karte hat einen fokussierbaren Link mit sichtbarem Fokus', () => {
  // Echte Links statt klickbarer <div>: mit der Tastatur erreichbar.
  assert.match(ablauf, /<Link\s+to=\{k\.cta\.to\}/)
  assert.match(ablauf, /\$\{FOKUS_RING\}/)
  assert.equal((ablauf.match(/cta: \{ label: '/g) ?? []).length, 4)
  assert.match(ablauf, /cta: \{ label: 'KaufCheck starten', to: KAUFCHECK_ROUTE \}/)
})

test('G: der Header faerbt sich ueber dunklen Flaechen mit', () => {
  assert.match(header, /data-header-dunkel=\{dunkel \? 'ja' : 'nein'\}/)
  assert.match(header, /backgroundColor: dunkel \? 'rgba\(17,16,20/)
  assert.match(header, /transition-colors duration-500/)
  // Gemessen wird die tatsaechliche Flaeche, nicht eine Liste von Sektionen:
  // die Story-Buehne ist mal hell und mal dunkel.
  assert.match(motion, /elementFromPoint/)
  assert.match(motion, /helligkeit < 110/)
  // Die Messung laeuft nicht, waehrend die Seite im Hintergrund liegt.
  assert.match(motion, /document\.hidden \? stoppen\(\) : starten\(\)/)
})

test('G: die dunklen Flaechen sind als solche ausgewiesen', () => {
  assert.match(plusStage, /data-dark-section=""/)
  assert.match(view, /data-dark-section=""/)
})

test('Motion: der klebende Seitenkopf haengt an keinem Vorfahren mit overflow', () => {
  // `overflow-x: hidden` zwingt `overflow-y` auf `auto`. Der Container wird
  // dadurch zum Scroll-Kontext, und `position: sticky` klebt an ihm statt am
  // Fenster. Das hat die fruehere Story einmal lautlos gekippt; heute klebt nur
  // noch der Seitenkopf.
  assert.match(header, /className="sticky top-0/)
  assert.doesNotMatch(codeView, /overflow-x-hidden/)
  assert.match(view, /KEIN `overflow-x-hidden`/)
})

// ── Reduzierte Bewegung ─────────────────────────────────────────────────────

test('Reduced Motion: wird erkannt und überall berücksichtigt', () => {
  assert.match(motion, /prefers-reduced-motion: reduce/)
  // Die Komponenten mit eigenem Zustand fragen selbst ab …
  for (const [name, quelle] of Object.entries({
    HeroDemo: heroDemo, AblaufKarten: ablauf, PlusStage: plusStage, LandingView: view,
  })) {
    assert.match(quelle, /useReducedMotion\(\)/, `${name} fragt reduzierte Bewegung nicht ab`)
  }
  // … die vier Buehnen bekommen den Wert als Prop gereicht (ein Hook je Buehne
  // waere vierfach dieselbe Abfrage) und reichen ihn an jede Animation weiter.
  assert.match(storyPanels, /interface PanelProps \{[\s\S]*?reduziert: boolean/)
  assert.match(storyPanels, /reduziert \? undefined :/)
  assert.match(ablauf, /reduziert=\{reduziert\}/)
})

test('Reduced Motion: der Ruhezustand zeigt den ENDzustand, nicht einen leeren', () => {
  // Zähler stehen sofort auf dem Zielwert …
  // Reduzierte Bewegung UND Build-Prerender (kein window) zeigen den Endwert.
  assert.match(motion, /useState\(reduziert \|\| typeof window === 'undefined' \? ziel : 0\)/)
  assert.match(motion, /if \(reduziert\) \{ setWert\(ziel\); return \}/)
  // … Sequenzen sind sofort vollständig …
  assert.match(motion, /useState\(reduziert \? anzahl : 0\)/)
  // … und die Hero-Demo steht auf der letzten, aussagekräftigen Phase.
  assert.match(motion, /useState\(reduziert \? anzahl - 1 : 0\)/)
  // Reveal blendet nichts aus, wenn Bewegung reduziert ist.
  assert.match(motion, /if \(reduziert\) return \{ className: '', style: \{\} \}/)
})

test('Reduced Motion: kein Dauer-Autoplay', () => {
  // Das Intervall der Hero-Demo startet bei reduzierter Bewegung gar nicht.
  const phasen = motion.slice(motion.indexOf('export function usePhasen'))
  assert.match(phasen, /if \(reduziert\) \{ setPhase\(anzahl - 1\); return \}/)
  assert.match(phasen.indexOf('setInterval') > phasen.indexOf('if (reduziert)') ? 'ok' : 'falsch', /ok/)
})

// ── Inhalte bleiben im DOM (SEO) ────────────────────────────────────────────

test('SEO: Inhalte werden nicht durch Animation aus dem DOM entfernt', () => {
  // Reveal setzt Opazität/Transform — es rendert NICHT bedingt.
  assert.doesNotMatch(view, /sichtbar &&\s*</)
  assert.doesNotMatch(ablauf, /(aktiv|sichtbar) &&\s*</)
  // Kein Canvas, kein Text nur in Bildern.
  assert.doesNotMatch(codeAlles, /<canvas|getContext\(/)
})

test('SEO: die tragenden Texte stehen als echter Fliesstext in der Seite', () => {
  assert.match(view, /Gebrauchtwagen finden, prüfen und verkaufen\./)
  assert.match(view, /Drei Werkzeuge für drei Fragen/)
  assert.match(ablauf, /Finden, verstehen, prüfen, entscheiden/)
  assert.match(ablauf, /titel: 'Das passende Modell finden'/)
  assert.match(ablauf, /titel: 'Die laufenden Kosten kennen'/)
  assert.match(ablauf, /titel: 'Das konkrete Fahrzeug prüfen'/)
  assert.match(ablauf, /titel: 'Mit allen Informationen entscheiden'/)
  assert.match(view, /frage: 'Wie verkaufe ich gut\?', titel: 'VerkaufsCheck'/)
  assert.match(view, /Dein nächstes Auto beginnt mit einer besseren Entscheidung\./)
})

test('SEO: eigener Titel und Meta-Description kommen zentral aus seo.ts', () => {
  const seo = readFileSync(join(here, '..', '..', 'seo', 'seo.ts'), 'utf8')
  assert.match(seo, /path: '\/',\s*title: 'ENFAL: Autos finden, prüfen und besser entscheiden'/)
  assert.match(seo, /START_BESCHREIBUNG/)
  // Genau EINE Stelle setzt den Titel: RouteSeo im Routenbaum, nicht die Seite selbst.
  assert.match(appTsx, /<RouteSeo \/>/)
  assert.doesNotMatch(view, /document\.title/)
})

// ── Keine Kosten ────────────────────────────────────────────────────────────

test('Kosten: die Landingpage löst keinen einzigen Provider-Aufruf aus', () => {
  assert.doesNotMatch(codeAlles, /apiAutoFinder|apiChat|runKaufCheck|runVerkaufsCheck|createCheckout|PurchaseGate/)
  assert.doesNotMatch(codeAlles, /from '\.\.\/\.\.\/api\/client'/)
  assert.doesNotMatch(codeAlles, /\bfetch\s*\(|XMLHttpRequest|EventSource|WebSocket/)
  // Die einzige Produktlogik, die importiert wird, ist der rein lokale
  // Autokosten-Rechner — er rechnet, er ruft nichts auf.
  const importe = [...codeAlles.matchAll(/from '(\.\.\/[^']+)'/g)].map((m) => m[1])
  // L3: angebot.ts ist reine Datendatei (Preise/Kontingente) und als einziger weiterer Import erlaubt.
  const erlaubt = /autofinder\/(logic|VehicleIdentityPanel)|autokosten\/logic|^\.\.\/angebot$/
  for (const i of importe) {
    assert.match(i, erlaubt, `unerwarteter Import aus dem Produktcode: ${i}`)
  }
})

// ── Struktur / Shell / Performance ──────────────────────────────────────────

test('Landingpage läuft auf "/" ausserhalb der App-Shell (keine Sidebar)', () => {
  assert.match(appTsx, /<Route path="\/" element=\{<Startseite \/>\}/)
  assert.doesNotMatch(codeView, /Sidebar/)
  assert.doesNotMatch(codeHeader, /Sidebar/)
})

// Seit dem RC1-Routing-Fix gilt das nur noch auf der APP-Domain: getenfal.de
// bleibt die oeffentliche Website, auch mit bestehender Session — nur
// app.getenfal.de ist die Anwendung. Beide laufen aus demselben Build.
test('eingeloggte Nutzer landen auf der App-Domain im Chat', () => {
  assert.match(appTsx, /if \(user && istAppDomain\(\)\) return <Navigate to="\/chat" replace \/>/)
})

test('auf der oeffentlichen Domain bleibt "/" die Landingpage', () => {
  assert.match(appTsx, /function istAppDomain\(\)/)
  assert.match(appTsx, /\^app\\\./)
})

test('Performance: keine externen Fonts, Skripte, Videos oder Motion-Bibliothek', () => {
  assert.doesNotMatch(codeAlles, /fonts\.googleapis|fonts\.gstatic|@font-face/i)
  assert.doesNotMatch(codeAlles, /framer-motion|gsap|lottie|react-spring|animejs/i)
  assert.doesNotMatch(codeAlles, /<video|\.mp4|\.webm|WebGL|three\.js/i)
})

test('Performance: die Bewegung kommt ohne neue Abhängigkeit aus', () => {
  const pkg = JSON.parse(readFileSync(join(here, '..', '..', '..', 'package.json'), 'utf8'))
  const deps = Object.keys(pkg.dependencies ?? {})
  for (const verboten of ['framer-motion', 'gsap', 'lottie-web', 'react-spring', '@react-spring/web']) {
    assert.ok(!deps.includes(verboten), `neue Motion-Abhängigkeit: ${verboten}`)
  }
})

test('Accessibility: Icon-only-Buttons tragen ein aria-label, Deko ist versteckt', () => {
  assert.match(header, /aria-label="Menü öffnen"/)
  assert.match(header, /aria-label="Menü schließen"/)
  assert.match(header, /aria-expanded=\{offen\}/)
  assert.match(header, /role="dialog"/)
  const iconsOhneAria = alles.match(/<(Search|Sparkles|Check|Gauge|ShoppingCart|ArrowRight|Loader2)\s+size=\{\d+\}(?![^>]*aria-hidden)/g)
  assert.equal(iconsOhneAria, null, `dekoratives Icon ohne aria-hidden: ${iconsOhneAria}`)
})

test('Accessibility: die Vorschauen sind aria-hidden, die Aussage steht im Fliesstext', () => {
  // Sonst läse ein Screenreader jede Vorschau als zweiten Inhalt vor.
  assert.match(ablauf, /aria-hidden="true"\s+data-ablauf-vorschau/)
  assert.match(ablauf, /aria-labelledby="ablauf-titel"/)
  assert.match(ablauf, /<h2 id="ablauf-titel"/)
})

// ── Polish-Pass: Hero-Groesse und menschliche Copy ──────────────────────────

test('A: die Fahrzeugidentitaet im Hero ist vollstaendig', () => {
  // Marke, Modell, Generation, Motor, Baujahr und Leistung muessen alle da
  // sein — sonst wirkt die Vorschau wie ein halber Screenshot.
  assert.match(heroDemo, /\{k\.marke\} \{k\.modell\}/)
  assert.match(heroDemo, /\{k\.generation\} · \{k\.motor\} · Baujahre \{k\.baujahr_von\}/)
  assert.match(heroDemo, /\{k\.leistung_ps\} PS/)
  assert.match(heroDemo, /\{k\.kraftstoff\}/)
  assert.match(heroDemo, /Passung/)
  assert.match(heroDemo, /Preisorientierung/)
})

test('A: die Hero-Demo kann ihren Inhalt nicht mehr abschneiden', () => {
  // Die beiden Phasen liegen in DERSELBEN Gitterzelle. Ein Grid nimmt die
  // Hoehe des groesseren Kindes an; die frueheren `absolute`-Ebenen in einem
  // Container mit fester Mindesthoehe haben "Weitere Treffer" abgeschnitten.
  const code = ohneKommentare(heroDemo)
  assert.match(code, /<div className="grid">/)
  assert.match(code, /col-start-1 row-start-1/)
  assert.doesNotMatch(code, /min-h-\[\d+px\]/)
  assert.doesNotMatch(code, /absolute inset-0/)
})

test('B: "Weitere Treffer" ist vollstaendig vorhanden', () => {
  assert.match(heroDemo, /Weitere Treffer/)
  assert.match(heroDemo, /SHOWCASE_WEITERE\.map/)
  assert.match(showcase, /export const SHOWCASE_WEITERE/)
  const eintraege = showcase.slice(showcase.indexOf('SHOWCASE_WEITERE'))
    .split('\n').filter((z) => /marke: '/.test(z)).length
  assert.equal(eintraege, 3, `erwartet 3 weitere Treffer, gefunden ${eintraege}`)
})

test('E: keine Gedankenstriche in der sichtbaren Copy', () => {
  // Em-Dashes lassen Marketingtext generiert wirken. Geprueft wird der
  // ausgelieferte Code; in Kommentaren duerfen sie stehen bleiben.
  const treffer: string[] = []
  for (const [name, quelle] of Object.entries({
    LandingView: view, LandingHeader: header, LandingFooter: footer,
    HeroDemo: heroDemo, AblaufKarten: ablauf, StoryPanels: storyPanels,
    PlusStage: plusStage, showcase, links, styles,
  })) {
    const code = ohneKommentare(quelle)
    const n = (code.match(/\u2014/g) ?? []).length
    if (n > 0) treffer.push(`${name}: ${n}`)
  }
  assert.deepEqual(treffer, [], `Gedankenstriche in sichtbarer Copy: ${treffer.join(', ')}`)
})

test('F: Preisbereiche behalten ihren Bis-Strich', () => {
  // Der Halbgeviertstrich in Zahlenbereichen ist typografisch richtig und
  // faellt ausdruecklich NICHT unter die Em-Dash-Regel.
  assert.match(showcase, /'12\.000 \u2013 22\.000 \u20ac'/)
  assert.match(heroDemo, /\{preisVon\}\u2013\{preisBis\}/)
  assert.match(showcase, /baujahre: '2019\u20132021'/)
})

test('Copy: der Abschlusssatz ist der menschlich formulierte', () => {
  assert.match(view, /Starte kostenlos\. Ohne Zahlungsdaten und ohne Abo\./)
  assert.doesNotMatch(ohneKommentare(view), /Starte kostenlos \u2014/)
})

test('Produktaussage: nur der tatsächlich vorhandene Übergang AutoFinder → KaufCheck', () => {
  // Einen Übergang AutoFinder → Autokosten gibt es nicht; die Seite darf ihn nicht versprechen.
  assert.match(view, /wandert ohne Abtippen in den KaufCheck\./)
  assert.doesNotMatch(view, /in die Kostenrechnung und in den KaufCheck|AutoFinder → Autokosten → KaufCheck/)
})

// ── L3: Preise und Kontingente aus einer Quelle ───────────────────────────────
test('L3: Preis-Literale stehen nur in angebot.ts, Werte unverändert (Pricing V1)', async () => {
  const { readdirSync, readFileSync, statSync } = await import('node:fs')
  const { join } = await import('node:path')
  const { fileURLToPath } = await import('node:url')
  const src = fileURLToPath(new URL('../../', import.meta.url))
  const dateien: string[] = []
  const lauf = (d: string) => {
    for (const n of readdirSync(d)) {
      const p = join(d, n)
      if (statSync(p).isDirectory()) lauf(p)
      else if (/\.(ts|tsx)$/.test(n) && !/\.test\.ts$/.test(n) && n !== 'angebot.ts') dateien.push(p)
    }
  }
  lauf(src)
  const treffer = dateien.filter((p) => /\b(5,99|8,99|16,99) ?€/.test(readFileSync(p, 'utf8')))
  assert.deepEqual(treffer, [], 'Preise nur über PREIS aus angebot.ts')
  const { PREIS, KONTINGENT } = await import('../angebot.ts')
  assert.deepEqual(PREIS, { free: '0 €', kaufcheck: '5,99 €', verkaufscheck: '8,99 €', plus: '16,99 €' })
  assert.deepEqual(KONTINGENT, {
    autofinderDemoProTag: 1, autofinderFree: 5, autofinderPlus: 50, chatFree: 5, chatPlus: 100,
    plusKaufchecks: 5, plusVerkaufschecks: 1,
  })
})

test('L3: angebot.ts ist reine Daten: keine Importe, kein Netz, keine Logik', () => {
  const quelle = readFileSync(join(here, '../angebot.ts'), 'utf8')
  assert.doesNotMatch(quelle, /^import /m)
  assert.doesNotMatch(quelle, /fetch|XMLHttpRequest|EventSource|WebSocket|function /)
})

// ── Landingpage V2: Struktur und Produktaussagen ─────────────────────────────
test('V2: drei Hauptwerkzeuge sind mit eigener Frage, eigenem Preis und eigener Route unterschieden', () => {
  assert.match(view, /frage: 'Welches Auto passt zu mir\?', titel: 'AutoFinder', to: AUTOFINDER_ROUTE/)
  assert.match(view, /frage: 'Taugt dieses Fahrzeug\?', titel: 'KaufCheck', to: KAUFCHECK_ROUTE/)
  assert.match(view, /frage: 'Wie verkaufe ich gut\?', titel: 'VerkaufsCheck', to: VERKAUFSCHECK_ROUTE/)
  assert.match(view, /preis: PREIS\.kaufcheck, zusatz: 'einmalig pro Check'/)
})

test('V2: Preise stehen vor dem Ablauf und sind aus der ersten Ansicht per Sprunglink erreichbar', () => {
  const v = ohneKommentare(view)
  assert.ok(v.indexOf('<Abschnitt id="preise">') < v.indexOf('<AblaufKarten />'), 'Preisabschnitt vor dem Ablauf')
  // und im Seitenkopf steht „Preise“ direkt nach „Produkte“
  assert.ok(header.indexOf("href: '#preise'") < header.indexOf("href: '#ablauf'"), 'Navigation folgt der Seitenreihenfolge')
  assert.ok(v.indexOf('id="produkte"') < v.indexOf('<Abschnitt id="preise">'), 'Produkte vor den Preisen')
  assert.match(v, /<a href="#preise"[\s\S]{0,200}Preise ansehen/)
})

test('V2: VerkaufsCheck verspricht keine Wertermittlung, nur die grobe KI-Schätzung ohne Vergleichsinserate', () => {
  assert.doesNotMatch(ohneKommentare(alles), /Was ist dein Fahrzeug wert/)
  assert.match(view, /Grobe KI-Preisschätzung, keine externen Vergleichsinserate/)
})

test('Mobiles Menü: Fokus in den Dialog, Escape schließt, Fokus zurück zum Menüknopf (Tastatur, WCAG 2.1.2/2.4.3)', () => {
  const kopf = readFileSync(new URL('./LandingHeader.tsx', import.meta.url), 'utf8')
  assert.match(kopf, /role="dialog" aria-modal="true"/)
  assert.match(kopf, /schliessenKnopf\.current\?\.focus\(\)/, 'Fokus beim Öffnen auf "Menü schließen"')
  assert.match(kopf, /e\.key === 'Escape'\) setOffen\(false\)/, 'Escape schließt')
  assert.match(kopf, /document\.removeEventListener\('keydown', taste\)/, 'Listener wird entfernt')
  assert.match(kopf, /knopf\?\.focus\(\)/, 'Fokus kehrt zum Menüknopf zurück')
  assert.match(kopf, /ref=\{menueKnopf\}[\s\S]{0,80}aria-label="Menü öffnen"/)
  assert.match(kopf, /ref=\{schliessenKnopf\}[\s\S]{0,80}aria-label="Menü schließen"/)
})
