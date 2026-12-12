// Running totals of what this browser has exported, for the donation prompt.
// They stay in localStorage and are never sent anywhere.

export type ExportTotals = {bytes: number, pixels: number};

const KEY = 'exportTotals';

const positive = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0;

export const readTotals = (): ExportTotals => {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    return {bytes: positive(saved?.bytes), pixels: positive(saved?.pixels)};
  } catch (e) {
    return {bytes: 0, pixels: 0}; // blocked or corrupt storage
  }
};

export const addToTotals = (added: Partial<ExportTotals>) => {
  const totals = readTotals();
  totals.bytes += positive(added.bytes);
  totals.pixels += positive(added.pixels);
  try {
    localStorage.setItem(KEY, JSON.stringify(totals));
  } catch (e) {
    // Storage may be full or disabled; the prompt just leaves the totals out
  }
};

const number = (n: number) => n.toLocaleString('en-GB', {maximumFractionDigits: n < 1 ? 2 : n < 10 ? 1 : 0});

const bytesText = (bytes: number) => {
  const mb = bytes / 1e6;
  return mb >= 1000 ? `${number(mb / 1000)} GB` : `${number(mb)} MB`;
};

const pixelsText = (pixels: number) => {
  if (pixels >= 1e9) return `${number(pixels / 1e9)} billion`;
  if (pixels >= 1e6) return `${number(pixels / 1e6)} million`;
  return number(pixels);
};

/**
 * The totals as list items. Unreal landscapes are 1 m per pixel at the default
 * scale of 100, so a million heightmap pixels cover a square kilometre.
 */
export const describeTotals = ({bytes, pixels}: ExportTotals): string[] => {
  const lines: string[] = [];
  if (bytes >= 1e4) lines.push(`downloaded ${bytesText(bytes)} of maps`);
  if (pixels >= 1e4) {
    lines.push(`that's ${pixelsText(pixels)} heightmap pixels`);
    lines.push(`enough for ${number(pixels / 1e6)} km² of landscape in Unreal Engine (at 1 m per pixel)`);
  }
  return lines;
};
