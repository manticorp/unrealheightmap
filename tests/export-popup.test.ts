import {existsSync} from 'fs';
import {join} from 'path';
import {ExportSettings, UNREAL_SIZES, guessTarget} from '../src/export-target';
import {addToTotals, describeTotals, readTotals} from '../src/export-totals';

describe('guessTarget', () => {
  const png = (width: number, height = width, more: Partial<ExportSettings> = {}): ExportSettings =>
    ({kind: 'heightmap', format: 'png16', width, height, normalMap: 'off', ...more});
  const id = (s: ExportSettings) => guessTarget(s)?.id ?? null;

  it('follows the sizes each engine uses', () => {
    for (const size of UNREAL_SIZES) expect(id(png(size))).toBe('unreal');
    expect(id(png(4033, 2017))).toBe('unreal');
    for (const size of [513, 1025, 2049, 4097]) expect(id(png(size))).toBe('unity');
  });
  it('does not guess when several programs fit', () => {
    expect(id(png(4096))).toBeNull();
    expect(id(png(1234, 987))).toBeNull();
    expect(id({kind: 'mesh', meshFormat: 'glb'})).toBeNull();
    expect(id({kind: 'poster', width: 1009, height: 1009})).toBeNull();
    expect(id({kind: 'contours', width: 1009, height: 1009})).toBeNull();
    expect(id({kind: 'heightmap'})).toBeNull();
  });
  it('uses Unreal tile names and DirectX normal maps as signs of Unreal', () => {
    expect(id(png(1024, 1024, {unrealNaming: true}))).toBe('unreal');
    expect(id(png(4096, 4096, {normalMap: 'directx'}))).toBe('unreal');
    expect(id(png(4096, 4096, {normalMap: 'opengl'}))).toBeNull();
  });
  it('goes by file format where that settles it', () => {
    expect(id(png(1009, 1009, {format: 'geotiff'}))).toBe('gis');
    expect(id(png(1009, 1009, {format: 'exr32'}))).toBe('blender'); // Unreal can't import EXR landscapes
    expect(id(png(2048, 2048, {format: 'exr32'}))).toBe('godot');
    expect(id(png(2049, 2049, {format: 'exr16'}))).toBe('godot');
    expect(id({kind: 'mesh', meshFormat: 'stl'})).toBe('print');
    expect(id({kind: 'mesh', meshFormat: '3mf'})).toBe('print');
    expect(id({kind: 'mesh', meshFormat: 'obj'})).toBe('blender');
  });
  it('links guides that exist', () => {
    const targets = [png(1009), png(1025), png(1, 1, {format: 'geotiff'}), png(1, 1, {format: 'exr32'}), png(1024, 1024, {format: 'exr32'})]
      .concat([{kind: 'mesh', meshFormat: 'stl'}]).map(guessTarget);
    expect(new Set(targets.map(t => t!.id)).size).toBe(6);
    for (const t of targets) expect(existsSync(join(__dirname, '..', t!.guide))).toBe(true);
  });
});

describe('export totals', () => {
  let store: Record<string, string>;
  beforeEach(() => {
    store = {};
    (globalThis as any).localStorage = {getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; }};
  });
  afterEach(() => { delete (globalThis as any).localStorage; });

  it('adds up and survives bad values', () => {
    addToTotals({bytes: 100});
    addToTotals({bytes: 50, pixels: 10});
    addToTotals({bytes: NaN, pixels: -5});
    expect(readTotals()).toEqual({bytes: 150, pixels: 10});
    store.exportTotals = 'not json';
    expect(readTotals()).toEqual({bytes: 0, pixels: 0});
  });
  it('copes with blocked storage', () => {
    delete (globalThis as any).localStorage;
    expect(() => addToTotals({bytes: 1})).not.toThrow();
    expect(readTotals()).toEqual({bytes: 0, pixels: 0});
  });
  it('describes totals in friendly units', () => {
    expect(describeTotals({bytes: 45.6e6, pixels: 3 * 4033 * 4033})).toEqual([
      'downloaded 46 MB of maps',
      "that's 49 million heightmap pixels",
      'enough for 49 km² of landscape in Unreal Engine (at 1 m per pixel)',
    ]);
    expect(describeTotals({bytes: 2.34e9, pixels: 505 * 505})).toEqual([
      'downloaded 2.3 GB of maps',
      "that's 255,025 heightmap pixels",
      'enough for 0.26 km² of landscape in Unreal Engine (at 1 m per pixel)',
    ]);
  });
  it('leaves out what has not been exported', () => {
    expect(describeTotals({bytes: 5e6, pixels: 0})).toEqual(['downloaded 5 MB of maps']);
    expect(describeTotals({bytes: 0, pixels: 0})).toEqual([]);
  });
});
