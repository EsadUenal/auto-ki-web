import { KI_PREISSCHAETZUNG_LABEL, formatKiSpanne, leseKiSpanne } from './kiPreisschaetzung'

/**
 * Optionale grobe KI-Preisschätzung. Rendert nichts, wenn das Backend keine
 * (gültige) Spanne geliefert hat — auch für ältere Berichte ohne das Feld.
 * Bewusst neutral: keine Farbe/Wertung, kein "günstig/teuer", kein Marktpreis.
 */
export function KiPreisschaetzungKarte({ schaetzung }: { schaetzung?: unknown }) {
  const spanne = leseKiSpanne(schaetzung)
  if (!spanne) return null
  return (
    <div className="bg-white border border-[#e6e1da] rounded-2xl p-5 sm:p-6 shadow-[0_16px_36px_-24px_rgba(40,25,10,0.28)]"
      data-testid="ki-preisschaetzung">
      <p className="text-[11px] font-bold tracking-[0.22em] uppercase text-[#a49c92]">
        {KI_PREISSCHAETZUNG_LABEL}
      </p>
      <p className="mt-3 text-2xl font-bold text-gray-900 tracking-tight">{formatKiSpanne(spanne)}</p>
      <p className="mt-2 text-xs text-gray-500 leading-relaxed">
        Grobe Orientierung aus deinen Fahrzeugangaben, ohne Abgleich mit Inseraten. Sie ist kein
        Marktpreis und bewertet weder deinen Preis noch die Empfehlung.
      </p>
    </div>
  )
}
