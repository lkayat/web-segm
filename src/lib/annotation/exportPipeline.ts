import type { ParsedSeries } from '../dicomCase';
import type { ClassDefinition, LesionMetadata, ExamMetadata } from '../../types';
import type { PolygonContour, MidlinePolyline } from './types';
import { rasterizePolygon, polygonCentroid, sideOfMidline } from './rasterize';
import { buildNifti, gzipNifti, sformFromDicom, type NiftiAffineRow } from '../nifti';
import { regionForSlice } from '../../components/viewer/RegionTagger';

export interface ExportInputs {
  series: ParsedSeries;
  classes: ClassDefinition[];
  polygonsBySlice: Record<number, PolygonContour[]>;
  midlinesBySlice: Record<number, MidlinePolyline>;
  lesionMetadata: Record<string, LesionMetadata>;
  examMetadata: ExamMetadata | null;
  regionBoundaries: { apexMidEnd: number | null; midBaseEnd: number | null } | null;
}

export interface ExportedMaskFile {
  fileName: string;            // e.g. "T2_AX_prostate.nii.gz"
  classId: string;
  className: string;
  bytes: Uint8Array;           // gzipped NIfTI
  voxelCount: number;          // 1-pixels in the mask (for sanity checks)
}

export interface ExportedManifest {
  fileName: string;            // e.g. "T2_AX_seg.json"
  bytes: Uint8Array;           // UTF-8 JSON
}

export interface ExportResult {
  masks: ExportedMaskFile[];
  manifest: ExportedManifest;
}

function safeFilenameComponent(s: string): string {
  return s.replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, '_');
}

function buildSform(series: ParsedSeries): NiftiAffineRow[] | undefined {
  if (series.instances.length === 0) return undefined;
  const first = series.instances[0];
  const ipp = first.imagePositionPatient;
  const iop = first.imageOrientationPatient;
  if (!ipp || !iop || iop.length !== 6 || !series.pixelSpacing) return undefined;
  let sliceVector: [number, number, number] = [0, 0, series.sliceThickness ?? 1];
  if (series.instances.length > 1) {
    const ipp1 = series.instances[1].imagePositionPatient;
    if (ipp1) sliceVector = [ipp1[0] - ipp[0], ipp1[1] - ipp[1], ipp1[2] - ipp[2]];
  }
  return sformFromDicom({
    ippFirst: ipp,
    iop,
    pixelSpacing: series.pixelSpacing,
    sliceVector,
  });
}

function emitMask(opts: {
  baseFileName: string;
  classDef: ClassDefinition;
  series: ParsedSeries;
  data: Uint8Array;
  voxelCount: number;
  variant?: 'L' | 'R';
}): ExportedMaskFile {
  const className = opts.variant ? `${opts.classDef.id}_${opts.variant}` : opts.classDef.id;
  const fileName = `${opts.baseFileName}_${className}.nii.gz`;
  const sform = buildSform(opts.series);
  const sx = opts.series.pixelSpacing?.[0] ?? 1;
  const sy = opts.series.pixelSpacing?.[1] ?? 1;
  const sz = opts.series.sliceThickness ?? 1;
  const nifti = buildNifti({
    columns: opts.series.columns ?? 0,
    rows: opts.series.rows ?? 0,
    slices: opts.series.instances.length,
    pixelSpacingX: sx,
    pixelSpacingY: sy,
    sliceSpacing: sz,
    sform,
    data: opts.data,
  });
  return {
    fileName,
    classId: opts.classDef.id,
    className,
    bytes: gzipNifti(nifti),
    voxelCount: opts.voxelCount,
  };
}

function countOnes(arr: Uint8Array): number {
  let n = 0;
  for (let i = 0; i < arr.length; i++) if (arr[i]) n++;
  return n;
}

export function buildExport(
  caseName: string,
  inputs: ExportInputs
): ExportResult {
  const { series, classes, polygonsBySlice, midlinesBySlice, lesionMetadata, examMetadata, regionBoundaries } = inputs;
  const cols = series.columns ?? 0;
  const rows = series.rows ?? 0;
  const slices = series.instances.length;
  if (cols === 0 || rows === 0 || slices === 0) {
    throw new Error('Series geometry is incomplete — cannot export.');
  }
  const baseFileName = safeFilenameComponent(series.seriesDescription || series.seriesInstanceUid);

  // For each class, rasterize all polygons across all slices into a 3D mask.
  // Optionally split by midline (per slice) for classes marked splitByMidline.
  const masks: ExportedMaskFile[] = [];
  const classesUsed: ClassDefinition[] = [];
  for (const cls of classes) {
    if (!cls.visible) continue;
    const planeSize = cols * rows;
    const volumeSize = planeSize * slices;
    if (cls.splitByMidline) {
      const left = new Uint8Array(volumeSize);
      const right = new Uint8Array(volumeSize);
      let touched = false;
      for (let z = 0; z < slices; z++) {
        const slicePolys = polygonsBySlice[z]?.filter((p) => p.classId === cls.id) ?? [];
        if (slicePolys.length === 0) continue;
        const sliceMidline = midlinesBySlice[z] ?? null;
        const sliceOffset = z * planeSize;
        const tmp = new Uint8Array(planeSize);
        for (const poly of slicePolys) {
          tmp.fill(0);
          rasterizePolygon(poly, cols, rows, tmp);
          const c = polygonCentroid(poly.points);
          const side = sideOfMidline(c, sliceMidline);
          const target = side === 'L' ? left : right;
          // OR the rasterized polygon into the appropriate half.
          for (let i = 0; i < planeSize; i++) {
            if (tmp[i]) target[sliceOffset + i] = 1;
          }
          touched = true;
        }
      }
      if (touched) {
        const lOnes = countOnes(left);
        const rOnes = countOnes(right);
        if (lOnes > 0) masks.push(emitMask({ baseFileName, classDef: cls, series, data: left, voxelCount: lOnes, variant: 'L' }));
        if (rOnes > 0) masks.push(emitMask({ baseFileName, classDef: cls, series, data: right, voxelCount: rOnes, variant: 'R' }));
        classesUsed.push(cls);
      }
    } else {
      const vol = new Uint8Array(volumeSize);
      let touched = false;
      for (let z = 0; z < slices; z++) {
        const slicePolys = polygonsBySlice[z]?.filter((p) => p.classId === cls.id) ?? [];
        if (slicePolys.length === 0) continue;
        const sliceOffset = z * planeSize;
        const tmp = new Uint8Array(planeSize);
        for (const poly of slicePolys) {
          tmp.fill(0);
          rasterizePolygon(poly, cols, rows, tmp);
          for (let i = 0; i < planeSize; i++) {
            if (tmp[i]) vol[sliceOffset + i] = 1;
          }
        }
        touched = true;
      }
      if (touched) {
        const ones = countOnes(vol);
        if (ones > 0) {
          masks.push(emitMask({ baseFileName, classDef: cls, series, data: vol, voxelCount: ones }));
          classesUsed.push(cls);
        }
      }
    }
  }

  // Manifest
  const manifest = {
    version: '1.0',
    caseName,
    seriesInstanceUid: series.seriesInstanceUid,
    seriesDescription: series.seriesDescription,
    modality: series.modality,
    orientation: series.orientation,
    pixelSpacing: series.pixelSpacing,
    sliceThickness: series.sliceThickness,
    columns: cols,
    rows: rows,
    slices,
    sourceDicomFiles: series.instances.map((i) => i.fileName),
    classes: classesUsed.map((c) => ({
      id: c.id,
      name: c.name,
      color: c.color,
      splitByMidline: c.splitByMidline,
      isLesion: c.isLesion,
      files: masks.filter((m) => m.classId === c.id).map((m) => m.fileName),
    })),
    masks: masks.map((m) => ({
      fileName: m.fileName,
      classId: m.classId,
      className: m.className,
      voxelCount: m.voxelCount,
    })),
    lesionMetadata,
    examMetadata,
    regionBoundaries,
    midlines: Object.fromEntries(
      Object.entries(midlinesBySlice).map(([k, v]) => [k, v.points])
    ),
    createdAt: new Date().toISOString(),
    appVersion: '1.1.0',
  };
  const manifestText = JSON.stringify(manifest, null, 2);
  const manifestBytes = new TextEncoder().encode(manifestText);
  return {
    masks,
    manifest: {
      fileName: `${baseFileName}_seg.json`,
      bytes: manifestBytes,
    },
  };
}

/** Write the export result into the case folder. */
export async function writeExport(
  caseDir: FileSystemDirectoryHandle,
  result: ExportResult
): Promise<void> {
  const writeBytes = async (name: string, bytes: Uint8Array) => {
    const fh = await caseDir.getFileHandle(name, { create: true });
    const w = await fh.createWritable();
    // Wrap in a Blob to sidestep a TS lib quirk where Uint8Array<SharedArrayBuffer>
    // isn't assignable to FileSystemWriteChunkType.
    await w.write(new Blob([bytes as BlobPart]));
    await w.close();
  };
  for (const m of result.masks) {
    await writeBytes(m.fileName, m.bytes);
  }
  await writeBytes(result.manifest.fileName, result.manifest.bytes);
}
