// Passwort zurücksetzen (R-05): Logik, Routen, Datenschutz des Links, Anbindung an die Anmeldung.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PASSWORT_MIN_ZEICHEN, passwortFehler, tokenAusHash } from './passwortLogik.ts'

const lies = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')
const view = lies('./PasswortZuruecksetzenView.tsx')
const client = lies('../api/client.ts')
const app = lies('../App.tsx')
const login = lies('./LoginView.tsx')

test('Passwortregeln: gleiche Mindestlänge wie Registrierung, Wiederholung muss passen', () => {
  assert.equal(PASSWORT_MIN_ZEICHEN, 8)
  assert.match(login, /min\. 8 Zeichen/, 'Registrierung nennt dieselbe Grenze')
  assert.match(passwortFehler('kurz', 'kurz') ?? '', /mindestens 8 Zeichen/)
  assert.match(passwortFehler('langesPasswort', 'anderesPasswort') ?? '', /stimmen nicht überein/)
  assert.equal(passwortFehler('langesPasswort', 'langesPasswort'), null)
})

test('Token kommt aus dem Fragment und wird sofort aus der Adresszeile entfernt, eingelöst erst beim Absenden', () => {
  assert.equal(tokenAusHash('#token=abc_DEF-123'), 'abc_DEF-123')
  assert.equal(tokenAusHash(''), '')
  assert.equal(tokenAusHash('#andere=1'), '')
  assert.match(view, /window\.history\.replaceState\(null, '', window\.location\.pathname\)/)
  const effekt = view.slice(view.indexOf('useEffect('), view.indexOf('async function absenden', view.indexOf('useEffect(')))
  assert.doesNotMatch(effekt, /apiPasswortZuruecksetzen/, 'kein Einlösen beim Laden (StrictMode, Linkvorschau)')
})

test('API: Endpunkte und Felder wie im Backend, kein Token in der URL', () => {
  assert.match(client, /authFetch\('\/passwort-vergessen', \{ method: 'POST', body: JSON\.stringify\(\{ email \}\) \}\)/)
  assert.match(client, /authFetch\('\/passwort-zuruecksetzen', \{\s*method: 'POST', body: JSON\.stringify\(\{ token, neues_passwort: neuesPasswort \}\)/)
  assert.doesNotMatch(client, /passwort-zuruecksetzen\?token|passwort-zuruecksetzen\/\$\{/)
})

test('Routen öffentlich erreichbar und Anmeldung verlinkt „Passwort vergessen?“ nur im Login-Modus', () => {
  assert.match(app, /<Route path="\/passwort-vergessen" element=\{<PasswortVergessenView \/>\} \/>/)
  assert.match(app, /<Route path="\/passwort-zuruecksetzen" element=\{<PasswortNeuView \/>\} \/>/)
  assert.match(login, /\{mode === 'login' && \([\s\S]{0,200}to="\/passwort-vergessen"[\s\S]{0,200}Passwort vergessen\?/)
})

test('Texte: kein Hinweis, ob ein Konto existiert; Abmeldung auf allen Geräten wird erklärt; Doppelklick sperrt', () => {
  assert.match(view, /Wenn zu dieser Adresse ein Konto besteht|\{meldung\}/)
  assert.doesNotMatch(view, /kein Konto gefunden|nicht registriert|unbekannte Adresse/i)
  assert.match(view, /auf allen Geräten abgemeldet/)
  assert.equal((view.match(/if \(zustand === 'laeuft'\) return/g) ?? []).length, 2, 'beide Formulare gegen Mehrfachsenden')
  assert.match(view, /Neuen Link anfordern/)
})
