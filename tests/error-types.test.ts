import {trackError} from '../src/analytics';
import {loadDemFile} from '../src/dem-import';
import {exportFailureMessage, exportFailureType, osmFailureType, uploadFailureType} from '../src/error-types';
import {fetchOsmLayers} from '../src/osm-layers';

const caught = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return e;
  }
  throw new Error('Expected a failure');
};

describe('exportFailureType', () => {
  it('spots memory, network and tile failures', () => {
    expect(exportFailureType(new RangeError('Array buffer allocation failed'))).toBe('memory');
    expect(exportFailureType(caught(() => new Float32Array(-1)))).toBe('memory');
    expect(exportFailureType(new TypeError('Failed to fetch'))).toBe('network');
    expect(exportFailureType(new Error('Mapterhorn tile 12/1/1 failed (503)'))).toBe('network');
    expect(exportFailureType(new Error('Tree data tile failed: 404'))).toBe('network');
    expect(exportFailureType({x: 1, y: 2, z: 3})).toBe('tiles');
  });
  it('falls back to other', () => {
    expect(exportFailureType(new Error('Maximum call stack size exceeded'))).toBe('other');
    expect(exportFailureType(new Error())).toBe('other');
    expect(exportFailureType(undefined)).toBe('other');
  });
});

describe('exportFailureMessage', () => {
  it('says why, and only gives the memory tip when memory ran out', () => {
    expect(exportFailureMessage('heightmap', 'memory', 'Try smaller tiles.')).toBe('Your browser ran out of memory making the heightmap. Try smaller tiles.');
    expect(exportFailureMessage('albedo image', 'memory')).toContain('smaller size');
    expect(exportFailureMessage('albedo image', 'tiles', 'TIP')).toBe('Could not make the albedo image because some map tiles failed to load. Please try again.');
    expect(exportFailureMessage('heightmap', 'network', 'TIP')).toMatch(/connection/);
    expect(exportFailureMessage('heightmap', 'other', 'TIP')).not.toContain('TIP');
  });
});

describe('osmFailureType', () => {
  const box = {south: 51.5, west: -0.1, north: 51.51, east: -0.09};
  const failWith = (status: number, body: string) => fetchOsmLayers(box, ['buildings'],
    (async () => ({ok: status === 200, status, text: async () => body})) as any).then(() => null, e => e);

  it.each([
    [429, '', 'rate-limited'],
    [504, '', 'timeout'],
    [200, '{"remark": "runtime error: Query timed out"}', 'timeout'],
    [200, '{"remark": "runtime error: Query ran out of memory"}', 'server-memory'],
    [200, '<html>', 'bad-response'],
    [400, '', 'http-400'],
  ])('names the failure for HTTP %s %s', async (status, body, type) => {
    expect(osmFailureType(await failWith(status, body))).toBe(type);
  });
  it('names unreachable servers, large areas and our own time limit', async () => {
    const offline = await fetchOsmLayers(box, ['buildings'], async () => { throw new TypeError('x'); }).catch(e => e);
    expect(osmFailureType(offline)).toBe('unreachable');
    const large = await fetchOsmLayers({south: 0, west: 0, north: 40, east: 40}, ['buildings'], null as any).catch(e => e);
    expect(osmFailureType(large)).toBe('too-large');
    expect(osmFailureType(new Error('signal is aborted'), true)).toBe('gave-up');
  });
});

describe('uploadFailureType', () => {
  const typeFor = (buffer: ArrayBuffer, name: string) => uploadFailureType(caught(() => loadDemFile(buffer, name)), name);

  it('names the failures loadDemFile reports', () => {
    expect(typeFor(new ArrayBuffer(8), 'N27E086.zip')).toBe('zip');
    expect(typeFor(new ArrayBuffer(8), 'photo.jpg')).toBe('file-type');
    expect(typeFor(new ArrayBuffer(8), 'heights.hgt')).toBe('hgt-name');
    expect(typeFor(new ArrayBuffer(10), 'N27E086.hgt')).toBe('hgt-size');
    expect(typeFor(new Uint8Array([0x49, 0x49, 42, 0, 255, 255, 0, 0]).buffer, 'a.tif')).toBe('tiff-corrupt');
  });
  it('separates coordinate system problems', () => {
    expect(uploadFailureType(new Error("This file uses UTM zone 31N (EPSG:32631), which isn't supported. Reproject it."))).toBe('crs-unsupported');
    expect(uploadFailureType(new Error("This GeoTIFF doesn't say which coordinate system it uses. Reproject it."))).toBe('crs-missing');
    expect(uploadFailureType(new Error("TIFF compression JPEG isn't supported. Re-save the file"))).toBe('tiff-compression');
  });
  it('never lets the file name decide the type', () => {
    expect(typeFor(new ArrayBuffer(8), 'TIFF compression.jpg')).toBe('file-type');
  });
});

describe('trackError', () => {
  const sent: string[] = [];
  beforeEach(() => {
    sent.length = 0;
    (globalThis as any).window = {goatcounter: {count: ({path}: {path: string}) => sent.push(path)}};
  });
  afterEach(() => {
    jest.restoreAllMocks();
    delete (globalThis as any).window;
  });

  it('counts the total and the type once per burst', () => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(1e6);
    for (let i = 0; i < 200; i++) trackError('tiles/aws', true);
    trackError('osm/timeout', true);
    expect(sent).toEqual(['error', 'error/tiles/aws', 'error/osm/timeout']);
    now.mockReturnValue(1e6 + 11000);
    trackError('tiles/aws', true);
    expect(sent.slice(3)).toEqual(['error', 'error/tiles/aws']);
  });
  it('leaves the total alone for failures nobody was shown', () => {
    jest.spyOn(Date, 'now').mockReturnValue(2e6);
    trackError('heightmap/memory');
    expect(sent).toEqual(['error/heightmap/memory']);
  });
});
