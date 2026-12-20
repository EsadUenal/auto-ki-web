import type { KiPreisschaetzung } from './components/kiPreisschaetzung'
export type SourceType = 'datenbank' | 'web' | 'gemischt' | 'gespräch' | 'unbekannt'
export type TrustLevel = 'hoch' | 'mittel' | 'niedrig' | 'keine' | 'unbekannt'

export interface SourceMeta {
  source: SourceType
  trust_level: TrustLevel
  belege?: unknown[]
  /**
   * True, wenn das Modell am Output-Limit gestoppt hat. Ohne dieses Signal
   * endete eine zu lange Antwort lautlos mitten im Satz und sah vollstaendig
   * aus. Das Backend haengt zusaetzlich einen Hinweis an den Antworttext, damit
   * die Kuerzung auch nach einem Reload noch erkennbar ist.
   */
  abgeschnitten?: boolean
}

/**
 * Zustand einer Assistenten-Nachricht, die KEINE vollstaendige Antwort ist:
 *  - 'fehler' / 'hinweis': es gibt keine Antwort, nur eine Meldung (Ausfall, Kontingent);
 *  - 'unvollstaendig': die Antwort ist nach bereits empfangenem Text abgebrochen.
 * Solche Nachrichten werden nicht als Austausch gespeichert und nicht als Verlauf weitergereicht.
 */
export type NachrichtenStatus = 'fehler' | 'hinweis' | 'unvollstaendig'

export interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  /** Nur in der laufenden Sitzung: angehängtes Bild (verkleinerte Data-URL) zur
   *  Anzeige in der eigenen Nachricht. Wird nicht gespeichert und nicht in den
   *  Verlauf übernommen; das Bild gilt nur für diese eine Frage. */
  bild?: string
  meta?: SourceMeta
  streaming?: boolean
  statusText?: string
  status?: NachrichtenStatus
}

export interface CarContext {
  id: string
  titel: string
  img?: string        // Karten-Thumbnail in Entdecken
  imgAussen?: string  // Außenansicht-Panel im Chat
  imgMotor?: string   // Motor-Panel im Chat
  imgInnen?: string   // Röntgen/Innen-Panel im Chat
}

export interface Conversation {
  id: string
  backendId?: number   // gesetzt sobald die Konversation in der DB existiert
  title: string
  messages: Message[]
  createdAt: Date
  carContext?: CarContext  // gesetzt wenn aus Entdecken geöffnet
}

// ---- Provenance / Evidence (Phase 1) ----
// Spiegelt app/models.py (EvidenceQuelle / Insight). Alle Felder optional an den
// Check-Results, damit ALTE gespeicherte Checks ohne Evidence weiter funktionieren.
export interface EvidenceQuelle {
  typ: string
  ref?: string | null
  url?: string | null
  titel?: string | null
  qualitaet?: string | null
}

// Marktvergleich 2.0 — deterministisch berechnete Preisbewertung. Nur am
// Marktvergleich-Insight gesetzt. Alle Felder optional/backward-compatible.
export interface Preisbeobachtung {
  preis_eur: number
  kilometerstand?: number | null
  baujahr?: number | null
  quelle_domain?: string | null
  quelle_url?: string | null
  vergleichbarkeit: string   // "sehr_aehnlich" | "aehnlich" | "bedingt" | "ungeeignet"
  gruende: string[]
  // Reliability-Sprint 3 (§10-§13): Herkunftsart der Recherche-Seite — "listing"
  // (Einzelinserat) | "category" (Such-/Übersichtsseite) | "unknown". Optional, da
  // alte gespeicherte Checks das Feld nicht kennen.
  source_type?: string
}

export interface Marktanalyse {
  gefunden: number
  verwendet: number
  anzahl_sehr_aehnlich: number
  anzahl_aehnlich: number
  anzahl_bedingt: number
  median_eur?: number | null
  spanne_min_eur?: number | null
  spanne_max_eur?: number | null
  angebot_eur?: number | null
  differenz_eur?: number | null
  differenz_pct?: number | null
  datenqualitaet: string
  methode?: string | null
  quellen_domains: string[]
  beobachtungen: Preisbeobachtung[]
}

// Reliability-Sprint: kanonisches, deterministisches Preisurteil (§6/§7/§13).
// Genau EINE Quelle für alle Preis-Ausgaben (Zusammenfassung, Bericht, Findings).
export interface PriceAssessment {
  verdict: 'deutlich_unter' | 'unter' | 'marktgerecht' | 'oberes_segment' | 'ueber' | 'deutlich_ueber' | 'unbekannt' | string
  label: string
  median_eur?: number | null
  lower_bound_eur?: number | null
  upper_bound_eur?: number | null
  difference_eur?: number | null
  difference_percent?: number | null
  position_in_range?: string
  confidence?: string
  recommendation?: string
  begruendung?: string
}

// Reliability-Sprint / P0-1: Ergebnis der Quality-Gate-Pipeline.
// Aktuell vom Backend ausgeliefert: "completed_high" | "completed_medium" |
// "completed_no_market" (P0-1 — Check technisch vollständig, kein belastbarer
// Marktpreis; KEIN Fehler). "research_failed" ist ein LEGACY-Wert: er kann in
// alten gespeicherten Checks noch vorkommen, wird vom aktuellen Backend-Pfad für
// den Kaufcheck aber praktisch nicht mehr ausgeliefert (siehe
// app/routers/kaufcheck.py — der Zweig bleibt nur als Sicherheitsnetz stehen).
// Frontend-Code darf sich NICHT mehr auf "research_failed" als Normalfall
// verlassen — nur noch als defensiver Alt-Daten-Fall behandeln.
export type ResearchStatus =
  | 'completed_high'
  | 'completed_medium'
  | 'completed_no_market'
  | 'research_failed' // legacy — alte gespeicherte Checks
  | string

// Identity-Trust-Gate (car_lookup.find_baureihe_mit_vertrauen): wie verlässlich
// die erkannte Baureihe ist. "niedrig" -> keine fahrzeugspezifischen Aussagen.
export type IdentitaetKonfidenz = 'hoch' | 'niedrig' | string

// Technischer Web-Fallback: woher die TECHNISCHEN Fahrzeugdaten stammen.
// Getrennt von `quelle` (Gesamtlage inkl. Marktdaten) und `vertrauen`.
export type TechnicalCoverage = 'db' | 'db_plus_web' | 'web' | 'partial' | string

// Die per Webrecherche BELEGTE Fahrzeugidentität (nur wenn der DB-Pfad kein
// belastbares Profil liefert und die Recherche das Fahrzeug als reales
// Serienfahrzeug bestätigt). `belegt=false` -> alle Detailfelder leer, keine
// fahrzeugspezifische Aussage möglich (z.B. Fantasiebezeichnung).
export interface WebVehicleIdentity {
  belegt: boolean
  marke?: string | null
  modell?: string | null
  generation?: string | null
  bauzeitraum_von?: number | null
  bauzeitraum_bis?: number | null
  motor?: string | null
  kraftstoff?: string | null
  leistung_ps?: number | null
  confidence?: string | null
  belegende_domains?: number | null
  quellen?: EvidenceQuelle[]
}

/**
 * Die einzige vom KaufCheck freigegebene Fahrzeugidentität. Die Feldwerte und
 * ihre Herkunft kommen vollständig vom Backend; die Oberfläche leitet daraus
 * weder Motor, Generation noch Antrieb eigenständig ab.
 */
export interface VehicleIdentity {
  make?: string | null
  model?: string | null
  model_variant?: string | null
  generation?: string | null
  year?: number | null
  engine_name?: string | null
  engine_code?: string | null
  fuel?: string | null
  powertrain?: string | null
  transmission?: string | null
  drivetrain?: string | null
  horsepower?: number | null
  field_evidence?: Record<string, {
    status?: 'provided' | 'plausible' | 'identified' | 'unknown' | string
    confidence?: string
    provenance?: string[]
    // Reliability-Review (Risiko 1): `status` ist eine vereinfachte Legacy-Sicht
    // auf `verification_state` (app/vehicle_identity.py::_STATUS_AUS_STATE) und
    // unterschlägt die wichtigste Unterscheidung — ob ein Feld unabhängig
    // bestätigt wurde oder nur aus EINER ungeprüften Quelle stammt (z.B.
    // "web_only"/status "web_verified" heißt im Backend selbst ausdrücklich
    // "über Webquellen plausibilisiert, am Fahrzeug nicht geprüft" — NICHT
    // bestätigt). `verification_state` liegt bereits auf der Leitung
    // (dasselbe Dict-Feld in `_feld_eintrag`), war im Contract bisher nur
    // nicht deklariert. Kein neues Backend-Feld — nur eine fehlende, bereits
    // tatsächlich gelieferte Eigenschaft ergänzt.
    verification_state?: 'user_only' | 'user_confirmed' | 'user_refined' | 'conflict'
      | 'reference_only' | 'web_only' | 'ambiguous' | 'unknown' | 'plausible' | string
    // Teilbestätigung einer zusammengesetzten Nutzerangabe (z.B. "5.0 V8" innerhalb von "5.0 V8, Heckantrieb"):
    // app/vehicle_identity.py setzt sie bei verification_state 'user_only'; das Feld bleibt user_only (KEINE
    // Vollbestätigung). Optional - ältere Antworten tragen es nicht.
    bestaetigte_teile?: string[]
    // GAS-1: nur am Feld `gas` (app/gasantrieb.py::feld_eintrag). Status, Nutzertext mit Herkunft und
    // Unsicherheit (z. B. "Nachrüstung möglich", Widerspruch). Optional - ältere Antworten tragen es nicht.
    gas_status?: string
    gas_hinweis?: string
  }>
  /** GAS-1: Gasantrieb ("CNG" | "LPG" | "GAS_UNBEKANNT"), nur bei Gasbezug gesetzt. Fehlt in älteren Antworten. */
  gas?: 'CNG' | 'LPG' | 'GAS_UNBEKANNT' | string | null
}

// P1-4 — ergänzender Fahrzeugkontext aus der ENFAL-Fahrzeugdatenbank. KEINE
// Evidence, KEINE Bewertung des Fahrzeugzustands — beschreibt die Baureihe
// allgemein (Segment, Erkennungsmerkmale, Herstellerintervalle). Alle Felder
// optional, nur echte Werte werden vom Backend gesetzt.
export interface Fahrzeugkontext {
  baureihe_id?: string | null
  generation?: string | null
  segment?: string | null
  vorgaenger?: string | null
  erkennung_generation?: string | null
  facelift_merkmale?: string | null
  wartung_oel_km?: number | null
  /** RC1: fahrzeugabhängig berechnetes Serviceintervall, z. B. "Condition Based Service (CBS)". */
  wartung_system?: string | null
  /** RC1: Einordnung des km-Werts — Orientierung, keine starre Herstellervorgabe. */
  wartung_oel_hinweis?: string | null
  wartung_hu_intervall?: string | null
}

/** RC1: HU-Termin, im Backend datumssicher gegen "heute" bewertet. */
export interface HuPruefung {
  angabe: string
  status: 'plausibel' | 'abgelaufen' | 'ungewoehnlich_weit' | 'unlesbar' | string
  monate_bis_faellig?: number | null
  hinweis: string
}

// P2-5 — EIN Wartungspunkt, dessen hinterlegtes Intervall in der Nähe der
// tatsächlichen Laufleistung liegt. AUSDRÜCKLICH KEINE Fälligkeitsaussage —
// ENFAL weiß nicht, wann der letzte Service war. `hinweis` ist der bereits vom
// Backend fertig formulierte, P2-5-konforme Text (nie "fällig"/"überfällig").
export interface Wartungshinweis {
  bauteil: string
  status: 'naehert_sich' | 'im_bereich' | 'darueber' | 'entfernt' | string
  // Reine ZEIT-Regel (die Quelle nennt keinen Kilometerpunkt): punkt_km/differenz_km sind null -- nie 0.
  // Status dort: 'darueber' = Zeitgrenze nach dem Baujahr belegbar erreicht, 'entfernt' = nur die Zeitfrage ist offen.
  punkt_km?: number | null
  punkt_bis_km?: number | null
  differenz_km?: number | null
  intervall_text: string
  hinweis: string
  herkunft: 'db_wartung' | 'web_wartung' | string
  evidence_id: string
  quellen?: EvidenceQuelle[]
  // N21 — strukturierte Kurzform. ALLE Felder optional: ältere Antworten tragen sie nicht; die Karte fällt dann auf
  // `status` + `hinweis` zurück und erfindet keinen Zeitstatus. `hinweis`/`intervall_text` bleiben die Vollansicht.
  km_status?: 'naehert_sich' | 'im_bereich' | 'darueber' | 'entfernt' | 'bedingt' | 'keine_kmregel' | string | null
  km_text?: string | null
  // 'erreicht' = Zeitschwelle nach dem Baujahr RECHNERISCH überschritten (kein Versäumnis, kein Rückstand).
  zeit_status?: 'erreicht' | 'grenzwertig' | 'unbekannt' | 'nicht_erreicht' | 'bedingt' | 'uneindeutig'
    | 'keine_zeitregel' | string | null
  zeit_text?: string | null
  intervall_kurz?: string | null
  kurz?: string | null
  handlung?: string | null
  grenzen?: string[]
  regeln?: WartungsRegelInfo[]
  // N22 — die Kurzform beruht auf einer wiederkehrenden Regel ("alle ..."): kein "Erstpunkt". Fehlt bei älteren Antworten.
  wiederkehrend?: boolean | null
}

// N21 — EINE Fundstelle einer Wartungsaussage; Erst-/Folgeintervall und bedingte Regeln bleiben getrennt.
export interface WartungsRegelInfo {
  art: 'grund' | 'bedingt' | string
  erstintervall?: string | null
  folgeintervall?: string | null
  folge_genannt?: boolean
  verknuepfung?: 'oder' | 'und' | 'unklar' | string | null
  einsatz?: string | null
  wortlaut: string
  // N22 — das Intervall ist laut Wortlaut eine Wiederholung ohne gesondertes Folgeintervall.
  wiederkehrend?: boolean
}

// P2-5 — Kilometerstand/Alter eingeordnet, plus relevante Wartungspunkte. KEINE
// Preisaussage, KEINE Modulo-Fälligkeit, KEINE Bewertung von km_pro_jahr
// (niedrig/hoch etc. — dafür gibt es bewusst keine belastbare Schwelle).
export interface Laufleistungskontext {
  kilometerstand?: number | null
  fahrzeugalter_jahre?: number | null
  km_pro_jahr?: number | null
  wartungshinweise: Wartungshinweis[]
  letzter_service_bekannt: boolean
}

// P1-3 — EINE konkrete, deterministisch abgeleitete Handlung vor dem Kauf.
// KEIN LLM beteiligt. `typ` trennt fahrzeugspezifisch (echte Evidence zu DIESEM
// Fahrzeug) von "basis" (allgemeiner Prüfstandard, behauptet nichts Konkretes).
export interface Kaufaktion {
  id: string
  bereich: 'besichtigung' | 'probefahrt' | 'verkaeuferfragen' | 'dokumente' | string
  typ: 'fahrzeugspezifisch' | 'basis' | string
  titel: string
  aktion: string
  prioritaet: 'kritisch' | 'hoch' | 'mittel' | 'basis' | string
  gruppe?: string | null
  hinweis?: string | null
  evidence_ids: string[]
  kategorie?: string | null
  schweregrad?: string | null
  kostenhinweis?: string | null
  rang: number
  // UI-03: Titel/Text beruhen auf einer ausdrücklichen Inseratangabe (auch an einem Datenbank-Wartungspunkt).
  inseratangabe?: boolean
}

// EINE der vier Checklisten — fahrzeugspezifische Punkte ZUERST, dann der
// allgemeine Prüfstandard. Bewusst getrennt, nicht vorab zusammengeworfen.
export interface Pruefliste {
  bereich: string
  export_title: string
  fahrzeug?: string | null
  fahrzeugspezifisch: Kaufaktion[]
  basis: Kaufaktion[]
}

// P1-3 — der vollständige Prüfplan: vier eigenständige Checklisten. Additiv:
// alte gespeicherte Checks ohne dieses Feld -> vier leere Prüflisten (Backend-
// Default), niemals `undefined` beim aktuellen Backend — trotzdem optional
// getypt, damit sehr alte Checks (vor P1-3) nicht brechen.
export interface Kaufaktionen {
  besichtigung: Pruefliste
  probefahrt: Pruefliste
  verkaeuferfragen: Pruefliste
  dokumente: Pruefliste
}

export interface Insight {
  id: string
  kategorie: string
  titel: string
  beschreibung: string
  quellen_typen: string[]
  quellen: EvidenceQuelle[]
  confidence: string
  schweregrad?: string | null
  // Nur Rückrufe: wie sicher der Rückruf GENAU DIESES Fahrzeug betrifft — getrennt
  // von confidence & schweregrad. Reliability-Sprint 3 (§27/§28): "confirmed_by_vin"
  // (aktuell nie erzeugt, keine VIN-Prüfung im System) | "variant_match" |
  // "series_only" | "unclear" | "incompatible" (wird backend-seitig ausgeblendet).
  // Alte gespeicherte Checks können noch "exakt"|"wahrscheinlich"|"unklar" enthalten.
  applicability?: string | null
  // Nur Rückrufe (F6, Backend `app/models.py`): True = ENFAL-Baureihen-Katalogeintrag
  // bekannt, False = canonical-only (nur Marke+Nameplate, keine ENFAL-Baureihe), null/
  // fehlend = Feld nicht gesetzt (alte gespeicherte Checks). Steuert, ob ein
  // "series_only"-Rückruf als "Baureihe" oder als "Modell" beschrieben werden darf.
  rueckruf_baureihe_bekannt?: boolean | null
  einfluss?: string | null
  // N21-T: kurze, verständliche Begründung (nur Wartungs-Insights; Backend `Insight.kurzbegruendung`, aus der strukturierten
  // Kurzform des zugehörigen Wartungshinweises). Der volle Quellenwortlaut bleibt in `beschreibung`. null/fehlend/leer =
  // ältere Antwort oder keine eindeutige Zuordnung -> bisherige Darstellung.
  kurzbegruendung?: string | null
  // Nur Marktvergleich-Insight: strukturierter deterministischer Marktvergleich.
  marktanalyse?: Marktanalyse | null
}

// Phase 2 — verdichtete Kern-Erkenntnis ("Das solltest du wissen"). Alle Felder
// optional an den Results, damit alte gespeicherte Checks weiter funktionieren.
export interface KeyFinding {
  id: string
  kategorie: string
  stufe: 'kritisch' | 'warnung' | 'chance' | 'info' | string
  icon?: string | null
  titel: string
  beschreibung: string
  wert?: string | null
  aktion?: string | null
  evidence_ids: string[]
  prioritaet: number
}

// ---- Phase 5: ENFAL Dealer ----
export type DealerStatus = 'beobachtung' | 'einkauf_geplant' | 'im_bestand' | 'verkauft'

export interface DealerFinance {
  einkaufspreis?: number | null
  nebenkosten?: number | null
  gesamteinsatz?: number | null
  geplanter_verkaufspreis?: number | null
  moegliche_bruttomarge?: number | null
  moegliche_marge_pct?: number | null
  tatsaechlicher_verkaufspreis?: number | null
  realisierte_bruttomarge?: number | null
  realisierte_marge_pct?: number | null
  hinweis: string
}

export interface DealerViraKauf {
  vorhanden: boolean
  kaufcheck_id?: number | null
  empfehlung?: string | null
  preis_bewertung?: string | null
  markt_median?: number | null
  markt_min?: number | null
  markt_max?: number | null
  risiko_hinweise: string[]
  key_findings_count: number
}

export interface DealerViraVerkauf {
  vorhanden: boolean
  verkaufscheck_id?: number | null
  empfohlener_preis?: number | null
  markt_median?: number | null
  inserat_qualitaet?: string | null
  hat_optimierung: boolean
}

export interface DealerTriage {
  empfehlung: string   // kaufen | nach_pruefung | vorsicht | nicht_empfohlen | unklar
  preis: string        // guenstig | marktgerecht | teuer | unklar
  risiko: string       // gering | mittel | erhoeht | pruefen | unklar
  marge_eur?: number | null
}

export interface DealerVehicle {
  id: number
  marke?: string | null
  modell?: string | null
  baureihe?: string | null
  motor?: string | null
  baujahr?: number | null
  kilometerstand?: number | null
  status: DealerStatus
  interne_notiz?: string | null
  kaufcheck_id?: number | null
  verkaufscheck_id?: number | null
  created_at?: string | null
  updated_at?: string | null
  sold_at?: string | null
  finanzen: DealerFinance
  vira: DealerViraKauf
  verkauf: DealerViraVerkauf
  triage: DealerTriage
  braucht_aufmerksamkeit: boolean
  aufmerksamkeit_gruende: string[]
}

export interface DealerSummary {
  fahrzeuge_gesamt: number
  beobachtung: number
  einkauf_geplant: number
  im_bestand: number
  verkauft: number
  gebundenes_kapital?: number | null
  geplante_bruttomarge?: number | null
  realisierte_bruttomarge?: number | null
  braucht_aufmerksamkeit: number
}

export interface DealerVehicleCreate {
  marke?: string
  modell?: string
  baureihe?: string
  motor?: string
  baujahr?: number
  kilometerstand?: number
  status?: DealerStatus
  einkaufspreis?: number
  nebenkosten?: number
  geplanter_verkaufspreis?: number
  interne_notiz?: string
}

export interface DealerVehicleUpdate {
  marke?: string
  modell?: string
  baureihe?: string
  motor?: string
  baujahr?: number
  kilometerstand?: number
  status?: DealerStatus
  einkaufspreis?: number | null
  nebenkosten?: number | null
  geplanter_verkaufspreis?: number | null
  tatsaechlicher_verkaufspreis?: number | null
  interne_notiz?: string | null
  verkaufscheck_id?: number | null
}

// ---- Gespeicherte Checks ----
export interface SavedKaufCheck {
  id: number
  eingabe: KaufCheckForm
  ergebnis: KaufCheckResult
}

export interface SavedVerkaufsCheck {
  id: number
  eingabe: VerkaufsCheckForm
  ergebnis: VerkaufsCheckResult
}

// ---- Kauf-Check ----
// Frontend form state (user-friendly field names)
export interface KaufCheckForm {
  marke: string
  modell: string
  baujahr: number
  kilometerstand: number
  motor: string
  /** Kraftstoff. Genau die vier Werte, die die Auswertung normalisiert
   *  (app/marktvergleich.py, app/car_lookup.py). Ist er gesetzt, verwirft der
   *  Marktvergleich Angebote mit anderem Kraftstoff hart. Mild-, Voll- und
   *  Plug-in-Hybrid landen dort alle auf "hybrid", deshalb steht hier nur die
   *  eine Hybrid-Option statt einer Genauigkeit, die nicht ausgewertet wird.
   *  GAS-1: dazu drei Gaswerte. Das Backend übernimmt sie an der Eingabegrenze in
   *  `antriebsgas` (app/models.py): Erdgas (CNG) und Autogas (LPG) getrennt, "gas"
   *  heißt ausdrücklich "Gasart unbekannt". */
  kraftstoff: '' | 'benzin' | 'diesel' | 'hybrid' | 'elektro' | 'cng' | 'lpg' | 'gas'
  /** Motorleistung in PS. Optional; ist sie gesetzt, schlägt sie im
   *  Marktvergleich die ungeprüfte Datenbank-Variante. */
  leistungPs: number | ''
  /** Getriebeart. Bewusst nur zwei Werte: ENFAL kann DSG, DKG, CVT und
   *  Wandlerautomatik nicht zuverlässig auseinanderhalten, und eine Auswahl,
   *  die nirgends ausgewertet wird, wäre Dekoration. Ist sie gesetzt, bestimmt
   *  sie die Probefahrt-Prüfhinweise (Kupplung vs. Fahrstufen) und wird gegen
   *  den Inseratstext auf Widerspruch geprüft. */
  getriebe: '' | 'automatik' | 'manuell'
  ausstattung: string   // comma/newline separated → split before sending
  preis: number
  beschreibung: string
  // Zusätzliche Angaben (optional), verbessern die Risikoeinschätzung
  unfallfrei: '' | 'ja' | 'nein' | 'unbekannt'
  vorbesitzer: number | ''
  tuevBis: string
  /** Verkäuferart laut Inserat. Wirkt AUSSCHLIESSLICH auf Unterlagen- und
   *  Nachfragepunkte der Checkliste — nicht auf Technik, Rückrufe oder Preis,
   *  und ohne rechtliche Aussagen. */
  verkaeuferart: '' | 'privat' | 'haendler'
  /** Servicehistorie laut Inserat. Ersetzt die alte Scheckheft-Checkbox.
   *  "vollstaendig_angegeben" heißt: das Inserat behauptet es — nicht, dass
   *  ENFAL es geprüft hätte. */
  servicehistorie: '' | 'vollstaendig_angegeben' | 'teilweise' | 'umfang_unklar' | 'nicht_vorhanden'
  /** LEGACY: die alte Scheckheft-Checkbox. Nicht mehr in der Oberfläche und
   *  nicht mehr im Request — aber in bereits gespeicherten Checks vorhanden.
   *  `mitLegacyServicehistorie` bildet sie beim Laden auf `servicehistorie` ab
   *  (src/components/kaufcheckFelder.ts). */
  scheckheft?: boolean
}

// Exact backend response shape
export interface KaufCheckResult {
  vehicle_identity?: VehicleIdentity | null
  accident_status?: string | null
  datenbasis?: string[]
  /** KaufCheck-Final-Stabilization (optional; alte Checks besitzen die Felder
   *  nicht): EINE Empfehlungsentscheidung und EINE deduplizierte
   *  Fahrzeugbezeichnung aus dem Backend — das Frontend rendert sie nur. */
  recommendation_state?: 'NORMAL' | 'LIMITED_ANALYSIS' | 'INSUFFICIENT_IDENTITY' | string | null
  empfehlung_anzeige?: string | null
  empfehlung_hinweis?: string | null
  /** N18 (optional; ältere Checks besitzen das Feld nicht): Datenarten ohne
   *  belastbaren Befund trotz gelaufener Technikrecherche, z.B. ["Schwachstellen",
   *  "Wartung"]. Nicht leer -> neutrale Hinweisbox statt Kauf-Optik. */
  technik_datenluecke?: string[] | null
  anzeige_titel?: string | null
  risiko_titel?: string
  bericht: string
  empfehlung: 'kaufen' | 'kaufen_nach_besichtigung' | 'nur_mit_werkstattpruefung' | 'preis_nachverhandeln' | 'hohes_risiko' | 'finger_weg' | 'unbekannt' | string
  preis_bewertung: 'extrem_guenstig' | 'guenstig' | 'marktgerecht' | 'teuer' | 'extrem_teuer' | 'unbekannt' | string
  marktpreis_min?: number
  marktpreis_max?: number
  baureihe_erkannt?: string
  motor_erkannt?: string
  quelle: string
  vertrauen: string
  belege: unknown[]
  // Phase 1 (optional; alte Checks besitzen diese Felder nicht)
  insights?: Insight[]
  empfehlung_evidence_ids?: string[]
  /** RC1: deterministische Begründung der Empfehlung — getrennt von den Risiken. */
  empfehlung_gruende?: string[]
  hu_pruefung?: HuPruefung | null
  preis_evidence_ids?: string[]
  risiko_evidence_ids?: string[]
  // Phase 2 (optional; alte Checks besitzen dieses Feld nicht)
  key_findings?: KeyFinding[]
  // Reliability-Sprint (optional; alte Checks besitzen diese Felder nicht)
  price_assessment?: PriceAssessment | null
  research_status?: ResearchStatus
  /** Grobe KI-Preisschätzung (kein Marktpreis, kein Urteil). Fehlt bei Altberichten, null ohne Spanne. */
  ki_preisschaetzung?: KiPreisschaetzung | null
  /** Vom Backend ausgestellter Nachweis des Laufs — beim Speichern zurueckreichen.
   *  Nur damit gilt ein gespeicherter Check serverseitig als echt (Security Block 2). */
  lauf_id?: string
  /** HIST-2A: vom Server gespeicherter Check (null = nicht gespeichert). */
  check_id?: number | null
  /** HIST-2A: "gespeichert" | "ausstehend" | "fehlgeschlagen" (fehlt bei älteren Servern). */
  speicher_status?: 'gespeichert' | 'ausstehend' | 'fehlgeschlagen' | string | null
  // KaufCheck-Backend-Freeze (P0-1/P1-3/P1-4/P2-5) — alle additiv, alte
  // gespeicherte Checks besitzen diese Felder nicht (defensiv optional).
  identitaet_konfidenz?: IdentitaetKonfidenz
  identitaet_match_art?: string | null
  technical_coverage?: TechnicalCoverage
  web_identitaet?: WebVehicleIdentity | null
  fahrzeugkontext?: Fahrzeugkontext | null
  laufleistungskontext?: Laufleistungskontext | null
  kaufaktionen?: Kaufaktionen
}

// Phase 4 — Inseratsanalyse & optimierte Version. Alle Felder optional an den
// Results, damit ALTE gespeicherte Checks ohne diese Daten weiter funktionieren.
export interface FehlendeAngabe {
  feld: string
  wichtigkeit: 'kritisch' | 'wichtig' | 'optional' | string
}

export interface ListingAnalyse {
  qualitaet: 'sehr_gut' | 'gut' | 'verbesserbar' | 'unvollstaendig' | string
  vorhanden: number
  gesamt: number
  staerken: string[]
  verkaufsargumente: string[]
  fehlende_angaben: FehlendeAngabe[]
  probleme: string[]
  verbesserungen: string[]
  preis_hinweis?: string | null
  titel_vorschlag?: string | null
  evidence_ids: string[]
}

export interface InseratOptimierung {
  titel: string
  beschreibung: string
  generiert_am?: string | null
  entfernte_behauptungen: string[]
}

// ---- Verkaufs-Check ----
export interface VerkaufsCheckForm {
  marke: string
  modell: string
  baujahr: number
  kilometerstand: number
  motor: string
  ausstattung: string
  zustand: string
  // Zusätzliche Angaben (optional) — verbessern Preiseinschätzung & Inseratsanalyse
  kraftstoff: string
  getriebe: string
  farbe: string
  preisVorstellung: number | ''
  maengel: string          // kommagetrennt → split vor dem Senden
  inseratText: string      // tatsächlicher Beschreibungstext des Inserats
  unfallfrei: '' | 'ja' | 'nein' | 'unbekannt'
  vorbesitzer: number | ''
  tuevBis: string
  scheckheft: boolean
  // RC1: weitere optionale Angaben ("verbessern dein Ergebnis"). Alle optional,
  // damit gespeicherte Alt-Checks unverändert laden (Merge mit EMPTY im View).
  erstzulassung: string
  variante: string
  karosserie: string
  antrieb: string
  schluessel: number | ''
  letzterServiceDatum: string
  letzterServiceKm: number | ''
  wartungsnachweise: '' | 'vollstaendig' | 'teilweise' | 'keine'
  zweiterRadsatz: boolean
  reifenZustand: '' | 'neuwertig' | 'gut' | 'mittel' | 'abgefahren'
  importStatus: '' | 'nein' | 'import' | 'reimport'
  tuning: string
  vorschaeden: string
  zustandInnen: '' | 'sehr_gut' | 'gut' | 'gebrauchsspuren' | 'maengel'
  zustandAussen: '' | 'sehr_gut' | 'gut' | 'gebrauchsspuren' | 'maengel'
  technischeMaengel: string     // kommagetrennt
  optischeMaengel: string       // kommagetrennt
  plz: string
  verkaufsziel: '' | 'schnell' | 'ausgewogen' | 'maximal'
  preisUntergrenze: number | ''
}

// ---- RC1: deterministischer Verkaufsfahrplan (app/verkaufsplan.py) ----

export interface PlanZeile { label: string; wert: string; quelle: string }
export interface PlanPunkt { titel: string; text: string; art?: string }
export interface PlanMinderer { titel: string; text: string; gewicht: 'hoch' | 'mittel' | 'gering' }
export interface PlanMassnahme {
  massnahme: string
  kategorie: 'lohnt' | 'optional' | 'lohnt_nicht'
  begruendung: string
}
export interface PlanKriterium { kriterium: string; erfuellt: boolean }

export interface MarktOrientierung {
  status: 'ok' | 'nicht_verfuegbar' | 'nicht_gespeichert'
  text: string
  grund?: string | null
  wert_eur?: number
  quelle?: string
  spezifitaet?: string
  unsicherheit?: 'normal' | 'erhoeht'
  hinweis?: string
  vergleich?: {
    preisvorstellung_eur: number
    differenz_eur: number
    differenz_pct: number
    anzeige: string
    einordnung: string
  } | null
}

export interface MarktDauer {
  status: 'ok'
  p25_tage: number
  median_tage: number
  p75_tage: number
  /** "grob", wenn zwei der drei Werte zusammenfallen (dünne Datenbasis). */
  aufloesung?: 'normal' | 'grob'
  text: string
  hinweis: string
  quelle: string
}

export interface Verkaufsplan {
  version: number
  fahrzeug: { titel: string; variante?: string | null; zeilen: PlanZeile[]; hinweise: string[]; belastbar: boolean }
  markt: { orientierung: MarktOrientierung | null; dauer: MarktDauer | null; strategie_hinweis?: string | null }
  strategie: { ziel: string; label: string; angegeben: boolean; schritte: string[] }
  werttreiber: PlanPunkt[]
  wertminderer: PlanMinderer[]
  vorbereitung: PlanMassnahme[]
  inserat: {
    titel: { art: string; text: string }[]
    kurzbeschreibung: string
    beschreibung: string
    faktenblock: string[]
  }
  fotoplan: { fotos: { nr: number; motiv: string; tipp: string }[]; hinweise: string[] }
  plattformen: { kanaele: { kanal: string; text: string }[]; hinweis: string }
  verhandlung: {
    preise: {
      preisvorstellung_eur?: number | null
      untergrenze_eur?: number | null
      spielraum_eur?: number | null
      hinweise: string[]
    }
    argumente: { einwand: string; antwort: string }[]
    fairness: string
  }
  dokumente: { dokument: string; pflicht: boolean }[]
  uebergabe: { punkte: string[]; abmeldung: string; hinweis: string }
  pruefhinweise: {
    schwachstellen: { titel: string; text: string; datenqualitaet: string }[]
    rueckrufe: { titel: string; text: string }[]
    hinweis?: string | null
  }
  inseratsqualitaet: {
    vollstaendigkeit: { vorhanden?: number | null; gesamt?: number | null }
    textqualitaet: { label: string; kriterien: PlanKriterium[] } | null
    transparenz: { label: string; kriterien: PlanKriterium[] }
  }
  naechste_schritte: string[]
}

export interface VerkaufsCheckResult {
  bericht: string
  schnellverkaufs_preis?: number
  maximal_preis?: number
  empfohlener_preis?: number
  verkaufsdauer_tage_schnell?: number | null
  verkaufsdauer_tage_maximal?: number | null
  // Reliability-Sprint §11: Vermarktungsdauer als Kategorie (keine erfundenen Tage).
  verkaufsdauer_schnell?: string | null
  verkaufsdauer_empfohlen?: string | null
  verkaufsdauer_maximal?: string | null
  marktpreis_min?: number
  marktpreis_max?: number
  baureihe_erkannt?: string
  motor_erkannt?: string
  quelle: string
  vertrauen: string
  belege: unknown[]
  // Phase 1 (optional; alte Checks besitzen diese Felder nicht)
  insights?: Insight[]
  preis_evidence_ids?: string[]
  strategie_evidence_ids?: string[]
  argument_evidence_ids?: string[]
  // Phase 2 (optional; alte Checks besitzen dieses Feld nicht)
  key_findings?: KeyFinding[]
  // Reliability-Sprint (optional; alte Checks besitzen diese Felder nicht)
  price_assessment?: PriceAssessment | null
  research_status?: ResearchStatus
  /** Grobe KI-Preisschätzung (kein Marktpreis, kein Urteil). Fehlt bei Altberichten, null ohne Spanne. */
  ki_preisschaetzung?: KiPreisschaetzung | null
  /** Vom Backend ausgestellter Nachweis des Laufs — beim Speichern zurueckreichen.
   *  Nur damit gilt ein gespeicherter Check serverseitig als echt (Security Block 2). */
  lauf_id?: string
  /** HIST-2A: vom Server gespeicherter Check (null = nicht gespeichert). */
  check_id?: number | null
  /** HIST-2A: "gespeichert" | "ausstehend" | "fehlgeschlagen" (fehlt bei älteren Servern). */
  speicher_status?: 'gespeichert' | 'ausstehend' | 'fehlgeschlagen' | string | null
  // Phase 4 (optional; alte Checks besitzen diese Felder nicht)
  listing_analyse?: ListingAnalyse | null
  inserat_optimierung?: InseratOptimierung | null
  /** RC1: deterministischer Verkaufsfahrplan. Alte Checks besitzen ihn nicht. */
  verkaufsplan?: Verkaufsplan | null
}
