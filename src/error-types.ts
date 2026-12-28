// Short, fixed names for what went wrong, used in analytics event paths such as
// error/osm/timeout. Never put free text (file names, coordinates, raw messages)
// in these: they are sent to GoatCounter.

const messageOf = (e: unknown): string => {
  if (typeof e === 'string') return e;
  const message = (e as {message?: unknown} | null | undefined)?.message;
  return typeof message === 'string' ? message : '';
};

/** Why an export failed. Tile loaders reject with the tile rather than an Error, hence "tiles". */
export const exportFailureType = (e: unknown): 'memory' | 'network' | 'tiles' | 'other' => {
  if (e && typeof e === 'object' && !(e instanceof Error) && !messageOf(e)) return 'tiles';
  const message = messageOf(e);
  if (/allocat|out of memory|array (buffer )?length/i.test(message)) return 'memory';
  if (/failed to fetch|networkerror|load failed|failed:? \(?\d{3}\)?/i.test(message)) return 'network';
  return 'other';
};

/**
 * What to tell someone whose export failed. `what` is e.g. "heightmap";
 * `memoryTip` says how to make an export like theirs need less memory.
 */
export const exportFailureMessage = (what: string, type: ReturnType<typeof exportFailureType>, memoryTip = 'Try a smaller size.') => {
  switch (type) {
    case 'memory': return `Your browser ran out of memory making the ${what}. ${memoryTip}`;
    case 'network': return `Could not make the ${what} because a download failed. Please check your connection and try again.`;
    case 'tiles': return `Could not make the ${what} because some map tiles failed to load. Please try again.`;
    default: return `Could not make the ${what}. Please try again, or try a smaller size.`;
  }
};

/** Why OpenStreetMap features couldn't be downloaded (see fetchOsmLayers for the messages). */
export const osmFailureType = (e: unknown, aborted = false) => {
  if (aborted) return 'gave-up';
  const message = messageOf(e);
  if (/too large/i.test(message)) return 'too-large';
  if (/rate limiting/i.test(message)) return 'rate-limited';
  if (/timed out/i.test(message)) return 'timeout';
  if (/out of memory/i.test(message)) return 'server-memory';
  if (/could not reach/i.test(message)) return 'unreachable';
  if (/unreadable/i.test(message)) return 'bad-response';
  const status = /HTTP (\d{3})/.exec(message);
  return status ? `http-${status[1]}` : 'other';
};

const UPLOAD_FAILURES: [RegExp, string][] = [
  [/unzip the file/i, 'zip'],
  [/isn't a file type/i, 'file-type'],
  [/must keep their original name/i, 'hgt-name'],
  [/isn't a valid \.hgt/i, 'hgt-size'],
  [/no georeferencing/i, 'no-georeferencing'],
  [/doesn't say which coordinate system/i, 'crs-missing'],
  [/which isn't supported\. /i, 'crs-unsupported'],
  [/coordinates are out of range/i, 'bad-coordinates'],
  [/no valid heights/i, 'no-heights'],
  [/TIFF compression/i, 'tiff-compression'],
  [/predictor|samples aren't supported|BigTIFF/i, 'tiff-format'],
  [/TIFF|LZW/i, 'tiff-corrupt'],
];

/** Why an uploaded elevation file couldn't be used (see dem-import.ts and tiff.ts for the messages). */
export const uploadFailureType = (e: unknown, filename = '') => {
  // Messages can quote the file name, which mustn't decide the type
  const message = filename ? messageOf(e).split(filename).join('') : messageOf(e);
  const known = UPLOAD_FAILURES.find(([pattern]) => pattern.test(message));
  if (known) return known[1];
  return exportFailureType(e) === 'memory' ? 'memory' : 'other';
};
