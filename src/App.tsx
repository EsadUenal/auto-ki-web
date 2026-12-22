import { startTransition, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { Menu } from 'lucide-react'
import Sidebar from './components/Sidebar'
import ChatView from './components/ChatView'
import KaufCheckView from './components/KaufCheckView'
import VerkaufsCheckView from './components/VerkaufsCheckView'
import DealerView from './components/DealerView'
import DealerVehicleView from './components/DealerVehicleView'
import EntdeckenView from './components/EntdeckenView'
import PricingView from './components/PricingView'
import SettingsView from './components/SettingsView'
import HelpView from './components/HelpView'
import LoginView from './components/LoginView'
import LegalView from './components/LegalView'
import EmailBestaetigenView from './components/EmailBestaetigenView'
import { PasswortNeuView, PasswortVergessenView } from './components/PasswortZuruecksetzenView'
import BetaAcceptView from './components/BetaAcceptView'
import LandingView from './components/landing/LandingView'
import AutoFinderView from './components/autofinder/AutoFinderView'
import AutokostenView from './components/autokosten/AutokostenView'
import { setReturnTo, getAktiveSuche, AKTIVE_SUCHE_EVENT } from './components/autofinder/logic'
import { berechneSelection, parseHistorieZeit } from './components/sidebarSelection'
import Footer from './components/Footer'
import SplashScreen from './components/SplashScreen'
import RouteSeo from './seo/RouteSeo'
import { PrerenderContext } from './seo/prerender'
import { AuthProvider, useAuth } from './context/AuthContext'
import {
  apiAddMessage,
  apiCreateConversation,
  apiDeleteConversation,
  apiLadeKonversation,
  apiLadeKonversationen,
  apiPatchConversation,
  apiLadeChecks,
  apiGetCheck,
  apiDeleteCheck,
} from './api/client'
import type { ApiCheckSummary } from './api/client'
import {
  SpeicherFehler,
  eintragEntfernen, ladenBeginnt, ladenErgebnis, leereListe,
  type LadeFehlerArt, type ListenZustand, type SpeicherFehlerArt,
} from './api/historie'
import type { Conversation, Message, SavedKaufCheck, SavedVerkaufsCheck, KaufCheckForm, KaufCheckResult, VerkaufsCheckForm, VerkaufsCheckResult } from './types'

function newConversation(): Conversation {
  return {
    id: crypto.randomUUID(),
    title: 'Neuer Chat',
    messages: [],
    createdAt: new Date(),
  }
}

function titleFromMessages(messages: Message[]): string {
  const first = messages.find((m) => m.role === 'user')
  if (!first) return 'Neuer Chat'
  return first.content.slice(0, 42) + (first.content.length > 42 ? '…' : '')
}

// ── Auth-Gate pro Route ───────────────────────────────────────────────────────
// AutoFinder ist ein öffentliches Akquise-Feature und läuft in DERSELBEN
// App-Shell (Sidebar/Footer/Hintergrund) wie alle anderen Werkzeuge. Damit die
// Shell wiederverwendbar ist, ohne geschützte Routen zu öffnen, sitzt das
// Auth-Gate jetzt PRO ROUTE statt als ein Wrapper um die ganze Shell.
// `/autofinder` bekommt kein <Guard>, alle bisher geschützten Routen behalten es.
// Vor dem Redirect wird das Zielpfad als returnTo gemerkt, damit LoginView nach
// erfolgreichem Login DORTHIN zurückspringt (z. B. AutoFinder -> KaufCheck).
function Guard({ authed, loading, children }: { authed: boolean; loading: boolean; children: React.ReactNode }) {
  const location = useLocation()
  if (loading) return null   // Auth-Check läuft noch — kurzer Leerzustand statt Flackern
  if (authed) return <>{children}</>
  setReturnTo(location.pathname + location.search)
  return <Navigate to="/login" replace />
}

// ── Ersatzteilsuche: derzeit nicht im Angebot ────────────────────────────────
// Die Seite `ErsatzteileView` und der Backend-Suchcode bleiben im Repo erhalten, sind aber nicht Teil des
// Consumer-Angebots: die Route zeigt nur diesen Hinweis. Kein Formular, kein Tarifangebot, kein
// Freischaltversprechen, keine Suchanfrage. (Der Backend-Endpunkt ist zusätzlich für alle Tarife gesperrt.)
function ErsatzteileNichtVerfuegbar() {
  return (
    <div className="h-full overflow-y-auto flex items-center justify-center px-6 py-16">
      <div className="max-w-md text-center">
        <h1 className="text-2xl font-bold text-gray-900 tracking-[-0.02em]">Ersatzteilsuche</h1>
        <p className="mt-3 text-sm text-gray-500 leading-relaxed">
          Die Ersatzteilsuche ist derzeit nicht verfügbar.
        </p>
        <Link to="/" className="mt-6 inline-flex items-center justify-center rounded-xl bg-orange-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-600 transition-colors">
          Zur Startseite
        </Link>
      </div>
    </div>
  )
}

// ── 404 ───────────────────────────────────────────────────────────────────────
function NichtGefunden() {
  return (
    <div className="h-full overflow-y-auto flex items-center justify-center px-6 py-16">
      <div className="max-w-md text-center">
        <p className="text-[11px] font-bold tracking-[0.22em] uppercase text-gray-500">Fehler 404</p>
        <h1 className="mt-3 text-2xl font-bold text-gray-900 tracking-[-0.02em]">Diese Seite gibt es nicht.</h1>
        <p className="mt-3 text-sm text-gray-500 leading-relaxed">
          Vielleicht ist der Link veraltet oder falsch geschrieben.
        </p>
        <Link to="/" className="mt-6 inline-flex items-center justify-center rounded-xl bg-orange-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-600 transition-colors">
          Zur Startseite
        </Link>
      </div>
    </div>
  )
}

// getenfal.de und app.getenfal.de laufen aus demselben Build (siehe nginx.conf
// im selben Repo, dieselbe app.* Erkennung fuer den noindex-Header) — nur zur
// Laufzeit per Hostname zu unterscheiden.
function istAppDomain(): boolean {
  return /^app\./i.test(window.location.hostname)
}

// ── Startseite ────────────────────────────────────────────────────────────────
// Muss innerhalb des AuthProvider stehen (nutzt useAuth).
function Startseite() {
  const { user, isLoading } = useAuth()
  // Beim Build-Prerender gibt es keinen Auth-Check: die Startseite wird als die
  // Marketingseite gerendert, die ein Besucher ohne Konto sieht.
  const prerender = useContext(PrerenderContext)
  if (isLoading && !prerender) return null   // kurzer Leerzustand statt Flackern
  // RC1-Bug: "/" leitete JEDEN eingeloggten Besucher auf /chat um — auch auf
  // getenfal.de. Architektur verlangt: getenfal.de bleibt die oeffentliche
  // Website, unabhaengig von einer bestehenden Session (nur app.getenfal.de
  // ist die Anwendung).
  if (user && istAppDomain()) return <Navigate to="/chat" replace />
  return <LandingView />
}

// ── Inner app — muss innerhalb von AuthProvider sein um useAuth() zu nutzen ──

function AppContent() {
  const { user, isLoading } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [mobileNavOpen, setMobileNavOpen] = useState(false)

  // Welche gespeicherte AutoFinder-Suche gerade offen ist, weiss nur die
  // AutoFinder-Seite — sie meldet es ueber ein Event (kein Raten in der Sidebar).
  const [afSucheId, setAfSucheId] = useState<string | null>(getAktiveSuche())
  useEffect(() => {
    const sync = () => setAfSucheId(getAktiveSuche())
    window.addEventListener(AKTIVE_SUCHE_EVENT, sync)
    return () => window.removeEventListener(AKTIVE_SUCHE_EVENT, sync)
  }, [])

  // Bei jedem Seitenwechsel die mobile Sidebar automatisch schließen (z.B. wenn
  // eine Navigation programmatisch erfolgt, nicht nur per Klick in der Sidebar).
  useEffect(() => {
    setMobileNavOpen(false)
  }, [location.pathname])

  const [conversations, setConversations] = useState<Conversation[]>(() => [newConversation()])
  const [activeId, setActiveId] = useState<string>(conversations[0].id)
  const [pendingAutoMessage] = useState<string | null>(null)
  // HIST-1: Check-Liste mit Phase (lädt/ok/Fehler), Konto- und Anfragebindung.
  const [checksListe, setChecksListe] = useState<ListenZustand<ApiCheckSummary>>(() => leereListe<ApiCheckSummary>())
  const myChecks = checksListe.items
  const checksRef = useRef(checksListe)
  // Konto der aktuellen Sitzung; späte Antworten eines anderen Kontos werden verworfen.
  const kontoRef = useRef<number | null>(null)
  // HIST-1: Unterhaltungsliste — nur Phase/Fehler (die Einträge leben in `conversations`).
  const [konvPhase, setKonvPhase] = useState<{ laedt: boolean; fehler: LadeFehlerArt | null }>({ laedt: false, fehler: null })
  const konvAnfrageRef = useRef(0)
  // HIST-1: Pro Unterhaltung (lokale ID) Lade- bzw. Speicherzustand der Nachrichten.
  const [nachrichtenFehler, setNachrichtenFehler] = useState<Record<string, LadeFehlerArt>>({})
  const [speicherFehlerChat, setSpeicherFehlerChat] = useState<Record<string, SpeicherFehlerArt>>({})
  const [savedKaufCheck, setSavedKaufCheck] = useState<SavedKaufCheck | null>(null)
  const [savedVerkaufsCheck, setSavedVerkaufsCheck] = useState<SavedVerkaufsCheck | null>(null)

  // Refs damit Callbacks auf aktuellen State zugreifen ohne Stale-Closures
  const conversationsRef = useRef(conversations)
  conversationsRef.current = conversations
  const activeIdRef = useRef(activeId)
  activeIdRef.current = activeId

  const activeConv = conversations.find((c) => c.id === activeId) ?? conversations[0]

  // ── Listen laden (konto- und anfragegebunden) ───────────────────────────────
  const ladeChecks = useCallback(async () => {
    const konto = kontoRef.current
    checksRef.current = ladenBeginnt(checksRef.current, konto)
    const nr = checksRef.current.anfrage
    setChecksListe(checksRef.current)
    const erg = await apiLadeChecks()
    const neu = ladenErgebnis(checksRef.current, konto, nr, erg)
    if (neu !== checksRef.current) {
      checksRef.current = neu
      setChecksListe(neu)
    }
  }, [])

  const ladeKonversationen = useCallback(async () => {
    const konto = kontoRef.current
    const nr = ++konvAnfrageRef.current
    setKonvPhase((p) => ({ laedt: true, fehler: p.fehler }))
    const erg = await apiLadeKonversationen()
    // Späte Antwort: anderes Konto (Logout/Wechsel) oder neuere Anfrage -> ignorieren.
    if (kontoRef.current !== konto || konvAnfrageRef.current !== nr) return
    if (!erg.ok) {
      // Bereits geladene Unterhaltungen desselben Kontos bleiben erhalten.
      setKonvPhase({ laedt: false, fehler: erg.fehler })
      return
    }
    setKonvPhase({ laedt: false, fehler: null })
    if (erg.items.length === 0) return   // leere Standardkonversation behalten
    const loaded: Conversation[] = erg.items.map((c) => {
      let carContext: Conversation['carContext']
      try {
        const raw = localStorage.getItem(`carCtx_${c.id}`)
        carContext = raw ? JSON.parse(raw) : undefined
      } catch {
        carContext = undefined
      }
      return {
        id: crypto.randomUUID(),
        backendId: c.id,
        title: c.title,
        messages: [],
        createdAt: parseHistorieZeit(c.created_at) ?? new Date(),
        carContext,
      }
    })
    const aktuell = conversationsRef.current
    const nurLeer = aktuell.every((c) => !c.backendId && c.messages.length === 0 && !c.carContext)
    if (nurLeer) {
      setConversations(loaded)
      setActiveId(loaded[0].id)
      return
    }
    // Wiederholtes Laden bei vorhandenen Einträgen: nichts verdoppeln, nichts verwerfen.
    const bekannt = new Set(aktuell.filter((c) => c.backendId).map((c) => c.backendId))
    const neue = loaded.filter((c) => !bekannt.has(c.backendId))
    if (neue.length > 0) setConversations((prev) => [...prev, ...neue])
  }, [])

  useEffect(() => {
    kontoRef.current = user?.id ?? null
    if (!user) {
      const fresh = newConversation()
      setConversations([fresh])
      setActiveId(fresh.id)
      checksRef.current = leereListe<ApiCheckSummary>(null)
      setChecksListe(checksRef.current)
      konvAnfrageRef.current += 1
      setKonvPhase({ laedt: false, fehler: null })
      setNachrichtenFehler({})
      setSpeicherFehlerChat({})
      setSavedKaufCheck(null)
      setSavedVerkaufsCheck(null)
      return
    }
    // Kontowechsel ohne Logout dazwischen (vorher war ein ANDERES Konto geladen):
    // nichts vom vorigen Konto übernehmen. Beim ersten Login (vorher niemand) bleibt
    // die vorhandene Unterhaltung unangetastet; sonst zeigte `activeId` ins Leere.
    const vorherigesKonto = checksRef.current.konto
    if (vorherigesKonto !== null && vorherigesKonto !== user.id) {
      const behalten = conversationsRef.current.filter((c) => !c.backendId && c.messages.length > 0)
      const neu = behalten.length > 0 ? behalten : [newConversation()]
      setConversations(neu)
      setActiveId(neu[0].id)
      setNachrichtenFehler({})
      setSpeicherFehlerChat({})
    }
    void ladeChecks()
    void ladeKonversationen()
    // Nur bei Kontowechsel neu laden, nicht bei jedem Aktualisieren des User-Objekts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id])

  // ── Nachrichten lazily laden wenn leere Backend-Konversation aktiv wird ─────
  const loadingRef = useRef<string | null>(null)

  const ladeNachrichten = useCallback(async (localId: string) => {
    const conv = conversationsRef.current.find((c) => c.id === localId)
    if (!conv?.backendId || conv.messages.length > 0) return
    if (loadingRef.current === localId) return
    loadingRef.current = localId
    const konto = kontoRef.current
    setNachrichtenFehler((p) => {
      if (!(localId in p)) return p
      const { [localId]: _weg, ...rest } = p
      return rest
    })
    const erg = await apiLadeKonversation(conv.backendId)
    if (loadingRef.current === localId) loadingRef.current = null
    if (kontoRef.current !== konto) return   // Kontowechsel/Logout während der Anfrage
    if (!erg.ok) {
      setNachrichtenFehler((p) => ({ ...p, [localId]: erg.fehler }))
      return
    }
    const messages: Message[] = erg.wert.messages.map((m) => ({
      id: String(m.id),
      role: m.role,
      content: m.content,
    }))
    // Nur die Unterhaltung, aus der die Anfrage stammt (lokale ID) — nie die gerade aktive.
    setConversations((prev) =>
      prev.map((c) => (c.id === localId && c.messages.length === 0 ? { ...c, messages } : c))
    )
  }, [])

  useEffect(() => {
    void ladeNachrichten(activeId)
  }, [activeId, ladeNachrichten])

  // ── Nachrichten im Backend persistieren (nach jeder vollständigen Antwort) ──
  const handleSaveExchange = useCallback(async (
    userText: string,
    assistantText: string,
    conversationId?: string,
  ) => {
    // Die Unterhaltung, in der der Austausch entstanden ist — nicht die gerade
    // aktive. Wechselt der Nutzer waehrend des Streams, landete die Antwort
    // sonst im falschen Thread.
    const convId = conversationId ?? activeIdRef.current
    const conv = conversationsRef.current.find((c) => c.id === convId)
    if (!conv) return

    const konto = kontoRef.current
    let backendId = conv.backendId

    // HIST-1: Speichern ist nicht mehr still. Ein Fehler wird der Unterhaltung
    // zugeordnet (lokale ID) und im Chat gemeldet; die Antwort bleibt sichtbar.
    // KEIN automatischer Retry: ein Timeout kann nach erfolgreichem Schreiben
    // eintreten, ein zweiter Versuch erzeugte doppelte Nachrichten.
    try {
      if (!backendId) {
        // Neue Konversation: im Backend anlegen
        const title = conv.title !== 'Neuer Chat'
          ? conv.title
          : (userText.slice(0, 42) + (userText.length > 42 ? '…' : ''))
        const apiConv = await apiCreateConversation(title)
        backendId = apiConv.id
        if (kontoRef.current !== konto) return   // Konto hat während der Anfrage gewechselt
        if (conv.carContext) {
          try {
            localStorage.setItem(`carCtx_${backendId}`, JSON.stringify(conv.carContext))
          } catch { /* privater Modus/voll: Kontext geht nur lokal verloren */ }
        }
        const neueId = backendId
        setConversations((prev) =>
          prev.map((c) => (c.id === convId ? { ...c, backendId: neueId } : c))
        )
      } else if (conv.title === 'Neuer Chat') {
        // Bestehende Backend-Konversation ohne Titel: updaten
        const title = userText.slice(0, 42) + (userText.length > 42 ? '…' : '')
        apiPatchConversation(backendId, title).catch(() => {})
      }

      // User- und Assistenten-Nachricht speichern. Die Antwort wird nur nach
      // erfolgreich bestätigter Frage gespeichert (keine verwaiste Antwort).
      await apiAddMessage(backendId, 'user', userText)
      await apiAddMessage(backendId, 'assistant', assistantText)
    } catch (e) {
      if (kontoRef.current !== konto) return
      const art: SpeicherFehlerArt = e instanceof SpeicherFehler ? e.art : 'server'
      setSpeicherFehlerChat((p) => ({ ...p, [convId]: art }))
    }
  }, [])

  // ── Konversations-Aktionen ───────────────────────────────────────────────────

  const refreshChecks = useCallback(() => {
    void ladeChecks()
  }, [ladeChecks])

  const handleSelectCheck = useCallback(async (id: number, typ: 'kauf' | 'verkauf') => {
    try {
      const full = await apiGetCheck(id)
      if (typ === 'kauf') {
        setSavedKaufCheck({
          id: full.id,
          eingabe: full.eingabe as unknown as KaufCheckForm,
          ergebnis: full.ergebnis as unknown as KaufCheckResult,
        })
        setSavedVerkaufsCheck(null)
        navigate('/kaufcheck')
      } else {
        setSavedVerkaufsCheck({
          id: full.id,
          eingabe: full.eingabe as unknown as VerkaufsCheckForm,
          ergebnis: full.ergebnis as unknown as VerkaufsCheckResult,
        })
        setSavedKaufCheck(null)
        navigate('/verkaufscheck')
      }
    } catch {
      // Fehler still ignorieren — Check nicht mehr vorhanden
    }
  }, [navigate])

  const handleDeleteConv = useCallback(async (localId: string) => {
    const conv = conversationsRef.current.find((c) => c.id === localId)
    if (conv?.backendId) {
      apiDeleteConversation(conv.backendId).catch(() => {})
      localStorage.removeItem(`carCtx_${conv.backendId}`)
    }

    const remaining = conversationsRef.current.filter((c) => c.id !== localId)
    if (activeIdRef.current === localId) {
      if (remaining.length > 0) {
        setActiveId(remaining[0].id)
      } else {
        const fresh = newConversation()
        setConversations([fresh])
        setActiveId(fresh.id)
        return
      }
    }
    setConversations(remaining)
  }, [])

  const handleRenameConv = useCallback((localId: string, newTitle: string) => {
    if (!newTitle.trim()) return
    const conv = conversationsRef.current.find((c) => c.id === localId)
    if (conv?.backendId) apiPatchConversation(conv.backendId, newTitle.trim()).catch(() => {})
    setConversations((prev) =>
      prev.map((c) => c.id === localId ? { ...c, title: newTitle.trim() } : c)
    )
  }, [])

  const handleDeleteCheck = useCallback(async (id: number) => {
    apiDeleteCheck(id).catch(() => {})
    checksRef.current = eintragEntfernen(checksRef.current, id)
    setChecksListe(checksRef.current)
    // Wird genau der geoeffnete Check geloescht, darf die Ansicht nicht auf
    // einem nicht mehr existierenden Objekt stehen bleiben: zurueck auf die
    // Werkzeug-Startseite (der `key` an der Route erzwingt den sauberen
    // Neuaufbau, sonst bliebe der alte Bericht stehen).
    setSavedKaufCheck((prev) => (prev?.id === id ? null : prev))
    setSavedVerkaufsCheck((prev) => (prev?.id === id ? null : prev))
  }, [])

  const handleNewChat = useCallback(() => {
    // Leere lokale Konversation (kein Backend, keine Nachrichten) wiederverwenden
    // statt neue Leiche anzuhäufen
    const emptyLocal = conversationsRef.current.find(
      (c) => !c.backendId && c.messages.length === 0 && !c.carContext
    )
    if (emptyLocal) {
      setActiveId(emptyLocal.id)
      navigate('/chat')
      return
    }
    const conv = newConversation()
    setConversations((prev) => [conv, ...prev])
    setActiveId(conv.id)
    navigate('/chat')
  }, [navigate])

  const handleEntdeckenSelect = useCallback((carId: string, titel: string, img?: string, imgAussen?: string, imgMotor?: string, imgInnen?: string) => {
    // Existierende leere Auto-Konversation desselben Modells wiederverwenden
    const existing = conversationsRef.current.find(
      (c) => c.carContext?.id === carId && !c.backendId && c.messages.length === 0
    )
    if (existing) {
      setActiveId(existing.id)
      navigate('/chat')
      return
    }
    const conv = {
      ...newConversation(),
      title: titel,
      carContext: { id: carId, titel, img, imgAussen, imgMotor, imgInnen },
    }
    // Andere leere lokale Konversationen vor dem Hinzufügen entfernen
    setConversations((prev) => [
      conv,
      ...prev.filter((c) => c.backendId !== undefined || c.messages.length > 0),
    ])
    setActiveId(conv.id)
    navigate('/chat')
  }, [navigate])

  const handleSelectConv = useCallback((id: string) => {
    setActiveId(id)
    navigate('/chat')
  }, [navigate])

  const handleMessagesUpdate = useCallback(
    (messages: Message[]) => {
      const id = activeIdRef.current
      setConversations((prev) =>
        prev.map((c) =>
          c.id === id
            ? {
                ...c,
                messages,
                title: c.title === 'Neuer Chat' ? titleFromMessages(messages) : c.title,
              }
            : c
        )
      )
    },
    []
  )

  // In der Sidebar stehen nur Konversationen mit Inhalt — eine frische, leere
  // "Neuer Chat"-Konversation ist kein History-Eintrag und darf deshalb auch
  // keinen markieren.
  const sidebarConversations = conversations.filter(
    (c) => c.backendId !== undefined || c.messages.length > 0
  )
  const selection = berechneSelection({
    pfad: location.pathname,
    chatId: sidebarConversations.some((c) => c.id === activeId) ? activeId : null,
    kaufCheckId: savedKaufCheck?.id ?? null,
    verkaufCheckId: savedVerkaufsCheck?.id ?? null,
    autofinderSucheId: afSucheId,
  })

  return (
    // h-full statt h-screen: iOS Safari rechnet 100vh ohne seine Leisten. Die Huelle waere dann hoeher als
    // der sichtbare Bereich, das Dokument liesse sich verschieben und der Menuekopf verschwaende.
    <div className="flex h-full overflow-hidden bg-white">
      <Sidebar
        conversations={sidebarConversations}
        selection={selection}
        onNewChat={handleNewChat}
        onSelectConv={handleSelectConv}
        onDeleteConv={handleDeleteConv}
        onRenameConv={handleRenameConv}
        checks={myChecks}
        checksLadeFehler={checksListe.phase === 'fehler' ? checksListe.fehler : null}
        checksLaedt={checksListe.phase === 'laedt'}
        onChecksNeuLaden={() => { void ladeChecks() }}
        konvLadeFehler={konvPhase.fehler}
        konvLaedt={konvPhase.laedt}
        onKonvNeuLaden={() => { void ladeKonversationen() }}
        onSelectCheck={handleSelectCheck}
        onDeleteCheck={handleDeleteCheck}
        mobileOpen={mobileNavOpen}
        onMobileClose={() => setMobileNavOpen(false)}
      />
      <main className="flex-1 overflow-hidden flex flex-col min-w-0">
        {/* Mobile-Topbar — nur < md sichtbar, öffnet die Off-Canvas-Sidebar.
            Auf Desktop (md+) ist die Sidebar immer sichtbar, diese Leiste entfällt. */}
        <div className="md:hidden flex items-center gap-3 h-14 px-4 border-b border-gray-100 shrink-0">
          <button
            onClick={() => setMobileNavOpen(true)}
            aria-label="Menü öffnen"
            className="p-2 -ml-2 rounded-lg text-gray-600 hover:bg-gray-100 active:bg-gray-200 transition-colors"
          >
            <Menu size={20} />
          </button>
          <img src="/logo.svg" alt="ENFAL" className="w-6 h-6 rounded-md" />
          <span className="font-semibold text-sm text-gray-900 tracking-tight">ENFAL</span>
        </div>
        <div className="flex-1 min-h-0 overflow-hidden">
        <Routes>
          {/* AutoFinder + Autokosten — öffentliche, kostenlose Werkzeuge, KEIN
              <Guard>. Laufen trotzdem in dieser Shell (Sidebar/Footer/Hinter-
              grund) wie jedes andere Werkzeug. Autokosten ist rein deterministisch
              (kein Backend, keine Nutzerdaten). */}
          <Route path="/autofinder" element={<AutoFinderView />} />
          <Route path="/autokosten" element={<AutokostenView />} />

          <Route
            path="/chat"
            element={
              <Guard authed={!!user} loading={isLoading}>
                <ChatView
                  conversation={activeConv}
                  onMessagesUpdate={handleMessagesUpdate}
                  onSaveExchange={handleSaveExchange}
                  ladeFehler={nachrichtenFehler[activeConv.id] ?? null}
                  onLadenWiederholen={() => { void ladeNachrichten(activeConv.id) }}
                  speicherFehler={speicherFehlerChat[activeConv.id] ?? null}
                  onSpeicherHinweisSchliessen={() => setSpeicherFehlerChat((p) => {
                    const { [activeConv.id]: _weg, ...rest } = p
                    return rest
                  })}
                  autoMessage={pendingAutoMessage}
                  onAutoMessageDone={() => {}}
                />
              </Guard>
            }
          />
          <Route path="/kaufcheck" element={
            <Guard authed={!!user} loading={isLoading}>
              <KaufCheckView
                key={savedKaufCheck?.id ?? 'neu'}
                savedCheck={savedKaufCheck}
                onCheckSaved={refreshChecks}
                onClearSaved={() => setSavedKaufCheck(null)}
              />
            </Guard>
          } />
          <Route path="/verkaufscheck" element={
            <Guard authed={!!user} loading={isLoading}>
              <VerkaufsCheckView
                key={savedVerkaufsCheck?.id ?? 'neu'}
                savedCheck={savedVerkaufsCheck}
                onCheckSaved={refreshChecks}
                onClearSaved={() => setSavedVerkaufsCheck(null)}
              />
            </Guard>
          } />
          {/* Phase 5: Dealer-Bereich nur bei effektiver Berechtigung (MAX-Tarif ODER
              manueller Override). Backend erzwingt zusätzlich 403 — Guard ist Komfort. */}
          <Route
            path="/dealer"
            element={
              <Guard authed={!!user} loading={isLoading}>
                {user?.dealer_access ? <DealerView /> : <Navigate to="/chat" replace />}
              </Guard>
            }
          />
          <Route
            path="/dealer/:id"
            element={
              <Guard authed={!!user} loading={isLoading}>
                {user?.dealer_access ? <DealerVehicleView onOpenCheck={handleSelectCheck} /> : <Navigate to="/chat" replace />}
              </Guard>
            }
          />
          <Route
            path="/entdecken"
            element={
              <Guard authed={!!user} loading={isLoading}>
                <EntdeckenView onCarSelect={handleEntdeckenSelect} />
              </Guard>
            }
          />
          {/* E-Books sind aus der App genommen (Produktentscheidung): sie werden
              spaeter auf der oeffentlichen Seite getenfal.de verkauft. Die Route
              bleibt nur als kontrollierte Umleitung, damit ein alter Link oder ein
              Lesezeichen keine leere Flaeche zeigt. Inhalte (EbookView, API-Client,
              Backend-Router, Dateien) bleiben fuer den Marketing-Pass erhalten. */}
          <Route path="/ebooks" element={<Navigate to="/pricing" replace />} />
          <Route path="/ersatzteile" element={<ErsatzteileNichtVerfuegbar />} />
          <Route path="/pricing" element={<PricingView />} />
          <Route path="/settings" element={<Guard authed={!!user} loading={isLoading}><SettingsView /></Guard>} />
          <Route path="/help" element={<Guard authed={!!user} loading={isLoading}><HelpView /></Guard>} />
          {/* Unbekannte Pfade: verständlicher Hinweis statt leerer Fläche.
              SEO: die App-Shell trägt dafür bereits noindex (src/seo/seo.ts). */}
          <Route path="*" element={<NichtGefunden />} />
        </Routes>
        </div>
        <Footer />
      </main>
    </div>
  )
}

// ── Root App ──────────────────────────────────────────────────────────────────

export default function App() {
  const [showSplash, setShowSplash] = useState(true)
  const [appMounted, setAppMounted] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => startTransition(() => setAppMounted(true)), 150)
    return () => clearTimeout(t)
  }, [])

  return (
    <>
      {showSplash && (
        <SplashScreen onDone={() => setShowSplash(false)} />
      )}

      {appMounted && (
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      )}
    </>
  )
}

/** Routenbaum ohne Router — genutzt vom Client (BrowserRouter) und vom
 *  Build-Prerender (StaticRouter, src/entry-prerender.tsx). */
export function AppRoutes() {
  return (
    <AuthProvider>
      <RouteSeo />
      <Routes>
        {/* Startseite: Marketing fuer Besucher ohne Konto, bewusst OHNE
            App-Shell (keine Sidebar) — eine Werkzeugnavigation sagt
            jemandem ohne Konto nichts. Eingeloggte Nutzer landen
            weiterhin im Chat, genau wie bisher: fuer sie ist "/" der
            Einstieg in die App, nicht eine Verkaufsseite. */}
        <Route path="/" element={<Startseite />} />
        <Route path="/login" element={<LoginView />} />
        {/* Rechtsseiten öffentlich (ohne Login) erreichbar — Impressum &
            Datenschutz müssen für jeden zugänglich sein. Eigenständig,
            ohne App-Shell (reiner Rechtstext). */}
        <Route path="/impressum" element={<LegalView page="impressum" />} />
        <Route path="/datenschutz" element={<LegalView page="datenschutz" />} />
        <Route path="/agb" element={<LegalView page="agb" />} />
        <Route path="/widerruf" element={<LegalView page="widerruf" />} />
        {/* Landeseite des Bestätigungslinks aus der Registrierungsmail —
            ohne Login erreichbar (Link kann in anderem Browser landen). */}
        <Route path="/email-bestaetigen" element={<EmailBestaetigenView />} />
        {/* Passwort zuruecksetzen (R-05): ohne Login erreichbar, persoenliche Einmal-Links, nie indexieren. */}
        <Route path="/passwort-vergessen" element={<PasswortVergessenView />} />
        <Route path="/passwort-zuruecksetzen" element={<PasswortNeuView />} />
        {/* Landeseite des persoenlichen Closed-Beta-Links. Ohne Login
            erreichbar: wer eingeladen ist, hat oft noch gar kein Konto —
            die Seite fuehrt ihn dann zur Anmeldung und loest danach ein. */}
        <Route path="/beta" element={<BetaAcceptView />} />
        {/* Die ENFAL-App-Shell. Kein Blanket-Auth-Gate mehr — der Schutz
            sitzt pro Route (<Guard>), damit die öffentliche /autofinder-
            Seite dieselbe Shell nutzen kann. */}
        <Route path="/*" element={<AppContent />} />
      </Routes>
    </AuthProvider>
  )
}
