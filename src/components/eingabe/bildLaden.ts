import { MAX_BILD_SENDEN_BYTES, dataUrlBytes, pruefeBildDatei, zielMasse } from './eingabeLogik'

function alsDataUrl(datei: Blob): Promise<string> {
  return new Promise((ok, fehl) => {
    const r = new FileReader()
    r.onload = () => ok(r.result as string)
    r.onerror = () => fehl(new Error('Die Datei konnte nicht gelesen werden.'))
    r.readAsDataURL(datei)
  })
}

function ladeBildElement(url: string): Promise<HTMLImageElement> {
  return new Promise((ok, fehl) => {
    const img = new Image()
    img.onload = () => ok(img)
    img.onerror = () => fehl(new Error('dekodieren'))
    img.src = url
  })
}

/**
 * Liest ein Bild ein und verkleinert es im Browser (längste Kante 1600 px, JPEG):
 * weniger Upload, weniger Modellkosten, und Bildmetadaten wie der GPS-Ort aus
 * Handyfotos gehen dabei verloren. Kann der Browser das Format nicht darstellen
 * (z. B. HEIC außerhalb von Safari), wird das Original geschickt, sofern es klein
 * genug ist.
 */
export async function ladeUndVerkleinereBild(datei: File): Promise<string> {
  const istHeic = /\.(heic|heif)$/i.test(datei.name)
  const fehler = pruefeBildDatei(datei.type || (istHeic ? 'image/heic' : ''), datei.size)
  if (fehler) throw new Error(fehler)
  if (!datei.type && !istHeic) throw new Error('Bitte wähle ein Bild im Format JPG, PNG, WebP oder HEIC.')

  const original = await alsDataUrl(datei)
  let img: HTMLImageElement
  try {
    img = await ladeBildElement(original)
  } catch {
    if (dataUrlBytes(original) <= MAX_BILD_SENDEN_BYTES) return original
    throw new Error('Dieses Bild kann dein Browser nicht verarbeiten. Bitte speichere es als JPG oder PNG.')
  }
  const { breite, hoehe } = zielMasse(img.naturalWidth, img.naturalHeight)
  const canvas = document.createElement('canvas')
  canvas.width = breite
  canvas.height = hoehe
  const ctx = canvas.getContext('2d')
  if (!ctx) return original
  ctx.fillStyle = '#ffffff'            // transparente PNGs nicht schwarz werden lassen
  ctx.fillRect(0, 0, breite, hoehe)
  ctx.drawImage(img, 0, 0, breite, hoehe)
  const klein = canvas.toDataURL('image/jpeg', 0.85)
  if (dataUrlBytes(klein) > MAX_BILD_SENDEN_BYTES) throw new Error('Das Bild ist zu groß. Bitte wähle ein kleineres Bild.')
  return klein
}
