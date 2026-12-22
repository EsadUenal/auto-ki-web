import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiPasswortVergessen, apiPasswortZuruecksetzen } from '../api/client'
import { PASSWORT_MIN_ZEICHEN, passwortFehler, tokenAusHash } from './passwortLogik'

// Passwort zurücksetzen (R-05). Zwei Seiten in einer Datei:
//  /passwort-vergessen      Adresse eingeben; die Antwort ist immer gleich (kein Hinweis,
//                           ob ein Konto existiert).
//  /passwort-zuruecksetzen  Landeseite des Links aus der Mail. Der Token steht im Fragment
//                           (#token=...), wird beim Laden gelesen und sofort aus der
//                           Adresszeile entfernt; eingelöst wird er erst beim Absenden.

function tokenAusFragment(): string {
  return typeof window === 'undefined' ? '' : tokenAusHash(window.location.hash)
}

const feld = 'w-full rounded-xl border border-gray-300 px-4 py-3 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-200'
const knopf = 'w-full rounded-xl bg-orange-500 px-4 py-3 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-50'

function Rahmen({ titel, children }: { titel: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex items-center justify-center px-6 py-16 bg-gray-50">
      <div className="max-w-md w-full">
        <p className="text-[11px] font-bold tracking-[0.22em] uppercase text-gray-500 text-center">Passwort</p>
        <h1 className="mt-3 text-2xl font-bold text-gray-900 tracking-[-0.02em] text-center">{titel}</h1>
        <div className="mt-6">{children}</div>
        <p className="mt-6 text-center text-sm">
          <Link to="/login" className="text-orange-600 hover:underline">Zur Anmeldung</Link>
        </p>
      </div>
    </div>
  )
}

export function PasswortVergessenView() {
  const [email, setEmail] = useState('')
  const [zustand, setZustand] = useState<'' | 'laeuft' | 'gesendet' | 'fehler'>('')
  const [meldung, setMeldung] = useState('')

  async function absenden(e: React.FormEvent) {
    e.preventDefault()
    if (zustand === 'laeuft') return
    setZustand('laeuft')
    try {
      setMeldung(await apiPasswortVergessen(email.trim()))
      setZustand('gesendet')
    } catch (err) {
      setMeldung(err instanceof Error ? err.message : '')
      setZustand('fehler')
    }
  }

  if (zustand === 'gesendet') {
    return (
      <Rahmen titel="Bitte sieh in dein Postfach.">
        <p role="status" className="text-sm text-gray-600 leading-relaxed text-center">{meldung}</p>
        <p className="mt-3 text-xs text-gray-500 text-center">Der Link ist eine Stunde gültig und kann einmal verwendet werden.</p>
      </Rahmen>
    )
  }
  return (
    <Rahmen titel="Passwort vergessen?">
      <form onSubmit={absenden} className="space-y-4">
        <p className="text-sm text-gray-600 leading-relaxed">
          Gib die E-Mail-Adresse deines ENFAL-Kontos ein. Wir schicken dir einen Link, mit dem du ein neues Passwort festlegst.
        </p>
        <div>
          <label htmlFor="pw-vergessen-email" className="block text-xs font-medium text-gray-600 mb-1.5">E-Mail-Adresse</label>
          <input id="pw-vergessen-email" type="email" required autoComplete="email" value={email}
            onChange={(e) => setEmail(e.target.value)} className={feld} />
        </div>
        {zustand === 'fehler' && <p role="alert" className="text-sm text-red-700">{meldung || 'Das hat nicht geklappt. Bitte versuche es gleich noch einmal.'}</p>}
        <button type="submit" disabled={zustand === 'laeuft' || !email.trim()} className={knopf}>
          {zustand === 'laeuft' ? 'Wird gesendet …' : 'Link anfordern'}
        </button>
      </form>
    </Rahmen>
  )
}

export function PasswortNeuView() {
  const token = useRef<string | null>(null)
  const [hatToken, setHatToken] = useState(true)
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [zustand, setZustand] = useState<'' | 'laeuft' | 'ok' | 'fehler'>('')
  const [meldung, setMeldung] = useState('')

  useEffect(() => {
    if (token.current !== null) return
    token.current = tokenAusFragment()
    window.history.replaceState(null, '', window.location.pathname)
    setHatToken(!!token.current)
  }, [])

  async function absenden(e: React.FormEvent) {
    e.preventDefault()
    if (zustand === 'laeuft') return
    const f = passwortFehler(pw, pw2)
    if (f) { setMeldung(f); setZustand('fehler'); return }
    setZustand('laeuft')
    try {
      await apiPasswortZuruecksetzen(token.current ?? '', pw)
      setZustand('ok')
    } catch (err) {
      setMeldung(err instanceof Error ? err.message : '')
      setZustand('fehler')
    }
  }

  if (!hatToken) {
    return (
      <Rahmen titel="Kein gültiger Link erkannt.">
        <p className="text-sm text-gray-600 text-center">Öffne den Link bitte direkt aus der E-Mail oder <Link to="/passwort-vergessen" className="text-orange-600 hover:underline">fordere einen neuen an</Link>.</p>
      </Rahmen>
    )
  }
  if (zustand === 'ok') {
    return (
      <Rahmen titel="Neues Passwort gespeichert.">
        <p role="status" className="text-sm text-gray-600 text-center leading-relaxed">
          Du bist jetzt auf allen Geräten abgemeldet. Melde dich mit deinem neuen Passwort an.
        </p>
      </Rahmen>
    )
  }
  return (
    <Rahmen titel="Neues Passwort festlegen">
      <form onSubmit={absenden} className="space-y-4">
        <div>
          <label htmlFor="pw-neu" className="block text-xs font-medium text-gray-600 mb-1.5">Neues Passwort (mindestens {PASSWORT_MIN_ZEICHEN} Zeichen)</label>
          <input id="pw-neu" type="password" required autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} className={feld} />
        </div>
        <div>
          <label htmlFor="pw-neu-2" className="block text-xs font-medium text-gray-600 mb-1.5">Neues Passwort wiederholen</label>
          <input id="pw-neu-2" type="password" required autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} className={feld} />
        </div>
        {zustand === 'fehler' && (
          <p role="alert" className="text-sm text-red-700">
            {meldung || 'Das hat nicht geklappt.'}{' '}
            {/abgelaufen|ungültig/i.test(meldung) && <Link to="/passwort-vergessen" className="underline">Neuen Link anfordern</Link>}
          </p>
        )}
        <button type="submit" disabled={zustand === 'laeuft'} className={knopf}>
          {zustand === 'laeuft' ? 'Wird gespeichert …' : 'Passwort speichern'}
        </button>
      </form>
    </Rahmen>
  )
}
