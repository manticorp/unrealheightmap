// A best guess at the program an export is headed for, from its settings, so the
// popup after an export can link the right import guide. It follows the "which
// export?" table in guides.html; null means there's no good guess.

export type ExportKind = 'heightmap' | 'albedo' | 'mesh' | 'contours' | 'poster';

export type ExportTarget = {
  /** Fixed name, also used in analytics events. */
  id: 'unreal' | 'blender' | 'godot' | 'unity' | 'gis' | 'print',
  /** The question in the popup. */
  question: string,
  guide: string,
  guideLabel: string,
};

export type ExportSettings = {
  kind: ExportKind,
  /** Heightmap format: png16, exr16, exr32 or geotiff. */
  format?: string,
  /** Size of each file: the tile size when the export is tiled. */
  width?: number,
  height?: number,
  /** Tiles named _x00_y00 for Unreal. */
  unrealNaming?: boolean,
  normalMap?: string,
  meshFormat?: string,
};

/** Landscape sizes Epic recommends, plus the smaller ones that fit whole components. */
export const UNREAL_SIZES = [8129, 4033, 2017, 1009, 505, 253, 127];

const importing = (id: ExportTarget['id'], name: string, guide: string): ExportTarget =>
  ({id, question: `Importing into ${name}?`, guide, guideLabel: `${name} guide`});

const UNREAL = importing('unreal', 'Unreal Engine', 'guide-unreal.html');
const BLENDER = importing('blender', 'Blender', 'guide-blender.html');
const GODOT = importing('godot', 'Godot', 'guide-godot.html');
const UNITY = importing('unity', 'Unity', 'guide-unity.html');
const GIS = importing('gis', 'QGIS or another GIS', 'guide-other.html');
const PRINT: ExportTarget = {id: 'print', question: '3D printing it?', guide: 'guide-3d-printing.html', guideLabel: '3D printing guide'};

const isPowerOfTwo = (n: number) => n >= 32 && Number.isInteger(Math.log2(n));

export const guessTarget = (s: ExportSettings): ExportTarget | null => {
  if (s.kind === 'mesh') {
    if (s.meshFormat === 'stl' || s.meshFormat === '3mf') return PRINT;
    return s.meshFormat === 'obj' ? BLENDER : null; // every engine reads GLB
  }
  if (s.kind !== 'heightmap' && s.kind !== 'albedo') return null;
  if (s.format === 'geotiff') return GIS;

  const sides = [s.width ?? 0, s.height ?? 0];
  const powerOfTwo = sides.every(isPowerOfTwo);
  const powerOfTwoPlusOne = sides.every(n => isPowerOfTwo(n - 1));
  // Unreal can't import EXR landscapes; Godot needs EXR and likes these sizes
  if (s.format === 'exr16' || s.format === 'exr32') return powerOfTwo || powerOfTwoPlusOne ? GODOT : BLENDER;

  if (s.unrealNaming || sides.every(n => UNREAL_SIZES.includes(n))) return UNREAL;
  if (powerOfTwoPlusOne) return UNITY;
  return s.normalMap === 'directx' ? UNREAL : null;
};
