/** Havas brand identity (from havasfood.uz: logo.svg colours, Montserrat). */
export const HAVAS = {
  green: '#356C2D',
  greenDark: '#26521f',
  greenBright: '#30922f',
  yellow: '#FADF00',
  orange: '#E96023',
  ink: '#32373c',
} as const;

export const HAVAS_HEX = {
  green: 0x356c2d,
  greenDark: 0x26521f,
  yellow: 0xfadf00,
  orange: 0xe96023,
  ink: 0x32373c,
} as const;

export const FONT = 'Montserrat, "Segoe UI", system-ui, sans-serif';
export const LOGO_URL = 'brand/havas-logo.svg';

let logo: Promise<HTMLImageElement> | null = null;

/** The official logo as an image (for canvases: signs, price boards, receipts). */
export function loadLogo(): Promise<HTMLImageElement> {
  logo ??= new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('logo failed to load'));
    img.src = new URL(LOGO_URL, document.baseURI).href;
  });
  return logo;
}

/** Logo aspect ratio (width / height) of havas-logo.svg. */
export const LOGO_ASPECT = 17377.67 / 21367.09;
