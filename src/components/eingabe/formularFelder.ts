/**
 * Je Formular: welche Felder Bild/Sprache befüllen dürfen (Beschriftung, Art,
 * erlaubte Werte) und wie geprüfte Werte typgerecht ins Formular kommen.
 * Die Feldschlüssel entsprechen den Formularfeldern und der Feldliste des
 * Backends (app/eingabe_auslesen.py, ZIELFELDER). Leere/ungültige Werte
 * überschreiben nie eine bestehende Eingabe.
 */
import type { KaufCheckForm, VerkaufsCheckForm } from '../../types'
import type { AutoFinderForm } from '../autofinder/logic'
import type { AutokostenForm } from '../autokosten/logic'
import { zuGanzzahl, zuZahl, type FeldSpez, type Option } from './eingabeLogik.ts'

const o = (value: string, label = value): Option => ({ value, label })
const JA_NEIN_UNBEKANNT = [o('ja', 'Ja'), o('nein', 'Nein'), o('unbekannt', 'Unbekannt')]

export const KAUFCHECK_FELDER: FeldSpez[] = [
  { key: 'marke', label: 'Marke', art: 'text' },
  { key: 'modell', label: 'Modell', art: 'text' },
  { key: 'baujahr', label: 'Baujahr', art: 'zahl' },
  { key: 'kilometerstand', label: 'Kilometerstand', art: 'zahl', einheit: 'km' },
  { key: 'motor', label: 'Motor / Antrieb', art: 'text' },
  { key: 'kraftstoff', label: 'Kraftstoff', art: 'auswahl', optionen: [o('benzin', 'Benzin'), o('diesel', 'Diesel'), o('hybrid', 'Hybrid'), o('elektro', 'Elektro'), o('cng', 'Erdgas (CNG)'), o('lpg', 'Autogas (LPG)'), o('gas', 'Gas, Art unbekannt')] },
  { key: 'leistungPs', label: 'Leistung', art: 'zahl', einheit: 'PS' },
  { key: 'getriebe', label: 'Getriebe', art: 'auswahl', optionen: [o('automatik', 'Automatik'), o('manuell', 'Schaltgetriebe')] },
  { key: 'ausstattung', label: 'Ausstattung', art: 'langtext' },
  { key: 'preis', label: 'Angebotspreis', art: 'zahl', einheit: '€' },
  { key: 'beschreibung', label: 'Inserat-Text', art: 'langtext' },
  { key: 'unfallfrei', label: 'Unfallfrei laut Inserat', art: 'auswahl', optionen: JA_NEIN_UNBEKANNT },
  { key: 'vorbesitzer', label: 'Vorbesitzer', art: 'zahl' },
  { key: 'tuevBis', label: 'HU bis', art: 'text' },
  { key: 'verkaeuferart', label: 'Verkäufer', art: 'auswahl', optionen: [o('privat', 'Privat'), o('haendler', 'Händler')] },
  { key: 'servicehistorie', label: 'Servicehistorie', art: 'auswahl', optionen: [o('vollstaendig_angegeben', 'Vollständig angegeben'), o('teilweise', 'Teilweise vorhanden'), o('umfang_unklar', 'Vorhanden, Umfang unklar'), o('nicht_vorhanden', 'Nicht vorhanden')] },
]

/** Felder, die im KaufCheck unter „Weitere Angaben“ liegen (werden dann aufgeklappt). */
export const KAUFCHECK_WEITERE = ['unfallfrei', 'vorbesitzer', 'tuevBis', 'verkaeuferart', 'servicehistorie']

type Werte = Record<string, string | string[]>
const txt = (w: Werte, k: string): string | undefined => (typeof w[k] === 'string' ? (w[k] as string) : undefined)

export function kaufcheckUebernehmen(form: KaufCheckForm, w: Werte): KaufCheckForm {
  const f = { ...form }
  for (const k of ['marke', 'modell', 'motor', 'ausstattung', 'beschreibung', 'tuevBis'] as const) {
    const v = txt(w, k); if (v) f[k] = v
  }
  for (const k of ['baujahr', 'kilometerstand', 'preis'] as const) {
    const v = txt(w, k); const n = v !== undefined ? zuGanzzahl(v) : null; if (n !== null && n >= 0) f[k] = n
  }
  for (const k of ['leistungPs', 'vorbesitzer'] as const) {
    const v = txt(w, k); const n = v !== undefined ? zuGanzzahl(v) : null; if (n !== null && n >= 0) f[k] = n
  }
  const ks = txt(w, 'kraftstoff'); if (ks) f.kraftstoff = ks as KaufCheckForm['kraftstoff']
  const gt = txt(w, 'getriebe'); if (gt) f.getriebe = gt as KaufCheckForm['getriebe']
  const uf = txt(w, 'unfallfrei'); if (uf) f.unfallfrei = uf as KaufCheckForm['unfallfrei']
  const va = txt(w, 'verkaeuferart'); if (va) f.verkaeuferart = va as KaufCheckForm['verkaeuferart']
  const sh = txt(w, 'servicehistorie'); if (sh) f.servicehistorie = sh as KaufCheckForm['servicehistorie']
  return f
}

export const VERKAUFSCHECK_FELDER: FeldSpez[] = [
  { key: 'marke', label: 'Marke', art: 'text' },
  { key: 'modell', label: 'Modell', art: 'text' },
  { key: 'baujahr', label: 'Baujahr', art: 'zahl' },
  { key: 'kilometerstand', label: 'Kilometerstand', art: 'zahl', einheit: 'km' },
  { key: 'motor', label: 'Motor / Antrieb', art: 'text' },
  { key: 'kraftstoff', label: 'Kraftstoff', art: 'auswahl', optionen: ['Benzin', 'Diesel', 'Hybrid', 'Elektro', 'LPG/CNG'].map((v) => o(v)) },
  { key: 'getriebe', label: 'Getriebe', art: 'auswahl', optionen: [o('Automatik'), o('Schaltgetriebe')] },
  { key: 'farbe', label: 'Farbe', art: 'text' },
  { key: 'ausstattung', label: 'Ausstattung', art: 'langtext' },
  { key: 'preisVorstellung', label: 'Preisvorstellung', art: 'zahl', einheit: '€' },
  { key: 'unfallfrei', label: 'Unfallfrei', art: 'auswahl', optionen: JA_NEIN_UNBEKANNT },
  { key: 'vorbesitzer', label: 'Vorbesitzer', art: 'zahl' },
  { key: 'tuevBis', label: 'TÜV bis', art: 'text' },
  { key: 'erstzulassung', label: 'Erstzulassung', art: 'text' },
  { key: 'variante', label: 'Variante / Ausstattungslinie', art: 'text' },
  { key: 'karosserie', label: 'Karosserie', art: 'text' },
  { key: 'antrieb', label: 'Antrieb', art: 'auswahl', optionen: [o('Front', 'Frontantrieb'), o('Heck', 'Heckantrieb'), o('Allrad')] },
  { key: 'schluessel', label: 'Anzahl Schlüssel', art: 'zahl' },
  { key: 'technischeMaengel', label: 'Technische Mängel', art: 'text' },
  { key: 'optischeMaengel', label: 'Optische Mängel', art: 'text' },
  { key: 'inseratText', label: 'Beschreibungstext', art: 'langtext' },
  { key: 'plz', label: 'PLZ', art: 'text' },
]

export const VERKAUFSCHECK_WEITERE = ['unfallfrei', 'vorbesitzer', 'tuevBis', 'farbe', 'erstzulassung', 'variante',
  'karosserie', 'antrieb', 'schluessel', 'technischeMaengel', 'optischeMaengel', 'inseratText', 'plz']

export function verkaufscheckUebernehmen(form: VerkaufsCheckForm, w: Werte): VerkaufsCheckForm {
  const f = { ...form }
  for (const k of ['marke', 'modell', 'motor', 'kraftstoff', 'getriebe', 'farbe', 'ausstattung', 'tuevBis', 'erstzulassung',
    'variante', 'karosserie', 'antrieb', 'technischeMaengel', 'optischeMaengel', 'inseratText', 'plz'] as const) {
    const v = txt(w, k); if (v) f[k] = v
  }
  for (const k of ['baujahr', 'kilometerstand'] as const) {
    const v = txt(w, k); const n = v !== undefined ? zuGanzzahl(v) : null; if (n !== null && n >= 0) f[k] = n
  }
  for (const k of ['preisVorstellung', 'vorbesitzer', 'schluessel'] as const) {
    const v = txt(w, k); const n = v !== undefined ? zuGanzzahl(v) : null; if (n !== null && n >= 0) f[k] = n
  }
  const uf = txt(w, 'unfallfrei'); if (uf) f.unfallfrei = uf as VerkaufsCheckForm['unfallfrei']
  return f
}

export const AUTOFINDER_FELDER: FeldSpez[] = [
  { key: 'budget_min', label: 'Budget von', art: 'zahl', einheit: '€' },
  { key: 'budget_max', label: 'Budget bis', art: 'zahl', einheit: '€' },
  { key: 'baujahr_von', label: 'Baujahr ab', art: 'zahl' },
  { key: 'baujahr_bis', label: 'Baujahr bis', art: 'zahl' },
  { key: 'marken_bevorzugt', label: 'Bevorzugte Marken', art: 'text' },
  { key: 'marken_ausschliessen', label: 'Marken ausschließen', art: 'text' },
  { key: 'karosserie', label: 'Karosserie', art: 'liste', optionen: [o('kleinwagen', 'Kleinwagen'), o('kompakt', 'Kompakt'), o('limousine', 'Limousine'), o('kombi', 'Kombi'), o('suv', 'SUV'), o('van', 'Van'), o('coupe', 'Coupé'), o('cabrio', 'Cabrio'), o('pickup', 'Pickup')] },
  { key: 'kraftstoff', label: 'Kraftstoff', art: 'liste', optionen: ['Benzin', 'Diesel', 'Elektro', 'Mild-Hybrid', 'Plug-in-Hybrid'].map((v) => o(v)) },
  { key: 'getriebe', label: 'Getriebe', art: 'liste', optionen: [o('manuell', 'Manuell'), o('automatik', 'Automatik')] },
  { key: 'antrieb', label: 'Antrieb', art: 'liste', optionen: [o('Front', 'Front'), o('Heck', 'Heck'), o('Allrad', 'Allrad')] },
  { key: 'leistung_min_ps', label: 'Leistung ab', art: 'zahl', einheit: 'PS' },
  { key: 'leistung_max_ps', label: 'Leistung bis', art: 'zahl', einheit: 'PS' },
  { key: 'nutzung', label: 'Nutzung', art: 'auswahl', optionen: [o('stadt', 'Stadt'), o('gemischt', 'Gemischt'), o('langstrecke', 'Langstrecke')] },
  { key: 'km_pro_jahr', label: 'Kilometer pro Jahr', art: 'zahl', einheit: 'km' },
]

export function autofinderUebernehmen(form: AutoFinderForm, w: Werte): AutoFinderForm {
  const f = { ...form }
  for (const k of ['budget_min', 'budget_max', 'baujahr_von', 'baujahr_bis', 'leistung_min_ps', 'leistung_max_ps', 'km_pro_jahr'] as const) {
    const v = txt(w, k); const n = v !== undefined ? zuGanzzahl(v) : null; if (n !== null && n >= 0) f[k] = String(n)
  }
  for (const k of ['marken_bevorzugt', 'marken_ausschliessen', 'nutzung'] as const) {
    const v = txt(w, k); if (v) f[k] = v
  }
  for (const k of ['karosserie', 'kraftstoff', 'getriebe', 'antrieb'] as const) {
    const v = w[k]; if (Array.isArray(v) && v.length) f[k] = v
  }
  return f
}

export const AUTOKOSTEN_FELDER: FeldSpez[] = [
  { key: 'kaufpreis', label: 'Kaufpreis', art: 'zahl', einheit: '€' },
  { key: 'kraftstoff', label: 'Kraftstoffart', art: 'auswahl', optionen: [o('benzin', 'Benzin'), o('diesel', 'Diesel'), o('elektro', 'Elektro')] },
  { key: 'verbrauch', label: 'Verbrauch', art: 'zahl', einheit: '/100 km' },
  { key: 'kmProJahr', label: 'Fahrleistung pro Jahr', art: 'zahl', einheit: 'km' },
  { key: 'preisBenzin', label: 'Benzinpreis', art: 'zahl', einheit: '€/l' },
  { key: 'preisDiesel', label: 'Dieselpreis', art: 'zahl', einheit: '€/l' },
  { key: 'preisStrom', label: 'Strompreis', art: 'zahl', einheit: '€/kWh' },
  { key: 'versicherungJahr', label: 'Versicherung pro Jahr', art: 'zahl', einheit: '€' },
  { key: 'steuerJahr', label: 'Kfz-Steuer pro Jahr', art: 'zahl', einheit: '€' },
  { key: 'wartungJahr', label: 'Wartung pro Jahr', art: 'zahl', einheit: '€' },
  { key: 'reifenJahr', label: 'Reifen pro Jahr', art: 'zahl', einheit: '€' },
  { key: 'garageMonat', label: 'Garage pro Monat', art: 'zahl', einheit: '€' },
  { key: 'wertverlustJahr', label: 'Wertverlust pro Jahr', art: 'zahl', einheit: '€' },
  { key: 'budgetMonat', label: 'Monatsbudget', art: 'zahl', einheit: '€' },
]

/** Autokosten-Felder sind Texte in deutscher Schreibweise (Komma als Dezimaltrenner). */
export function autokostenUebernehmen(form: AutokostenForm, w: Werte): AutokostenForm {
  const f = { ...form }
  const ks = txt(w, 'kraftstoff')
  if (ks === 'benzin' || ks === 'diesel' || ks === 'elektro') f.kraftstoff = ks
  for (const k of ['kaufpreis', 'verbrauch', 'kmProJahr', 'preisBenzin', 'preisDiesel', 'preisStrom', 'versicherungJahr',
    'steuerJahr', 'wartungJahr', 'reifenJahr', 'garageMonat', 'wertverlustJahr', 'budgetMonat'] as const) {
    const v = txt(w, k); const n = v !== undefined ? zuZahl(v) : null
    if (n !== null && n >= 0) f[k] = String(n).replace('.', ',')
  }
  return f
}
