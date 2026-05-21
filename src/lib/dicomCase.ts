import dicomParser from 'dicom-parser';

export type SeriesOrientation = 'axial' | 'sagittal' | 'coronal' | 'oblique' | 'unknown';

export interface SeriesInstance {
  sopInstanceUid: string;
  fileName: string;
  fileHandle: FileSystemFileHandle;
  instanceNumber: number;
  imagePositionPatient: [number, number, number] | null;
  imageOrientationPatient: number[] | null;
  sliceLocation: number | null;
}

export interface ParsedSeries {
  seriesInstanceUid: string;
  seriesDescription: string;
  modality: string;
  seriesNumber: number;
  pixelSpacing: [number, number] | null;
  sliceThickness: number | null;
  rows: number | null;
  columns: number | null;
  orientation: SeriesOrientation;
  windowCenter: number | null;
  windowWidth: number | null;
  instances: SeriesInstance[];
}

const CONFIG_FOLDER = '.web-segm';
const DICOM_EXTENSIONS = ['.dcm', '.dicom', '.ima'];

function looksLikeDicomName(name: string): boolean {
  const lower = name.toLowerCase();
  if (DICOM_EXTENSIONS.some((ext) => lower.endsWith(ext))) return true;
  if (/^\d{1,5}$/.test(lower)) return true;
  if (/^im\d+$/.test(lower)) return true;
  if (/^\d+\.\d+/.test(lower)) return true;
  return false;
}

async function collectFiles(
  dir: FileSystemDirectoryHandle,
  out: FileSystemFileHandle[],
  depth = 0,
  maxDepth = 4
): Promise<void> {
  if (depth > maxDepth) return;
  // @ts-expect-error - async iterator
  for await (const entry of dir.values()) {
    if (entry.kind === 'file' && looksLikeDicomName(entry.name)) {
      out.push(entry as FileSystemFileHandle);
    } else if (entry.kind === 'directory' && entry.name !== CONFIG_FOLDER) {
      await collectFiles(entry as FileSystemDirectoryHandle, out, depth + 1, maxDepth);
    }
  }
}

function safeString(ds: any, tag: string): string {
  try {
    const v = ds.string(tag);
    return v ?? '';
  } catch {
    return '';
  }
}

function safeFloat(ds: any, tag: string): number | null {
  const s = safeString(ds, tag);
  if (!s) return null;
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}

function safeInt(ds: any, tag: string): number {
  const s = safeString(ds, tag);
  if (!s) return 0;
  const n = parseInt(s, 10);
  return Number.isFinite(n) ? n : 0;
}

function safeFloatArray(ds: any, tag: string): number[] | null {
  const s = safeString(ds, tag);
  if (!s) return null;
  const parts = s.split('\\').map((x) => parseFloat(x));
  if (parts.some((n) => !Number.isFinite(n))) return null;
  return parts;
}

function classifyOrientation(iop: number[] | null): SeriesOrientation {
  if (!iop || iop.length !== 6) return 'unknown';
  // The image orientation patient is two 3-vectors (row + col direction
  // cosines). The cross product gives the slice normal; the dominant axis
  // determines the plane.
  const [r0, r1, r2, c0, c1, c2] = iop;
  const n0 = r1 * c2 - r2 * c1;
  const n1 = r2 * c0 - r0 * c2;
  const n2 = r0 * c1 - r1 * c0;
  const ax = Math.abs(n0);
  const ay = Math.abs(n1);
  const az = Math.abs(n2);
  const max = Math.max(ax, ay, az);
  // Treat strongly off-axis volumes as oblique.
  if (max < 0.9) return 'oblique';
  if (max === ax) return 'sagittal';
  if (max === ay) return 'coronal';
  return 'axial';
}

interface FileParseResult {
  seriesInstanceUid: string;
  seriesDescription: string;
  modality: string;
  seriesNumber: number;
  pixelSpacing: [number, number] | null;
  sliceThickness: number | null;
  rows: number | null;
  columns: number | null;
  iop: number[] | null;
  windowCenter: number | null;
  windowWidth: number | null;
  instance: SeriesInstance;
}

async function parseDicomFile(fh: FileSystemFileHandle): Promise<FileParseResult | null> {
  try {
    const file = await fh.getFile();
    const buf = await file.arrayBuffer();
    const byteArray = new Uint8Array(buf);
    const ds = dicomParser.parseDicom(byteArray, { untilTag: 'x7fe00010' });
    const seriesInstanceUid = safeString(ds, 'x0020000e');
    if (!seriesInstanceUid) return null;
    const sopInstanceUid = safeString(ds, 'x00080018');
    const ipp = safeFloatArray(ds, 'x00200032');
    const iop = safeFloatArray(ds, 'x00200037');
    const pixelSpacingArr = safeFloatArray(ds, 'x00280030');
    return {
      seriesInstanceUid,
      seriesDescription: safeString(ds, 'x0008103e') || safeString(ds, 'x00081030') || '(no description)',
      modality: safeString(ds, 'x00080060') || 'MR',
      seriesNumber: safeInt(ds, 'x00200011'),
      pixelSpacing:
        pixelSpacingArr && pixelSpacingArr.length >= 2
          ? [pixelSpacingArr[0], pixelSpacingArr[1]]
          : null,
      sliceThickness: safeFloat(ds, 'x00180050'),
      rows: safeFloat(ds, 'x00280010'),
      columns: safeFloat(ds, 'x00280011'),
      iop,
      windowCenter: safeFloat(ds, 'x00281050'),
      windowWidth: safeFloat(ds, 'x00281051'),
      instance: {
        sopInstanceUid,
        fileName: fh.name,
        fileHandle: fh,
        instanceNumber: safeInt(ds, 'x00200013'),
        imagePositionPatient:
          ipp && ipp.length === 3 ? [ipp[0], ipp[1], ipp[2]] : null,
        imageOrientationPatient: iop,
        sliceLocation: safeFloat(ds, 'x00201041'),
      },
    };
  } catch (e) {
    console.warn(`Failed to parse DICOM ${fh.name}:`, e);
    return null;
  }
}

export async function parseCase(
  caseDir: FileSystemDirectoryHandle
): Promise<ParsedSeries[]> {
  const files: FileSystemFileHandle[] = [];
  await collectFiles(caseDir, files);

  const groups = new Map<string, ParsedSeries>();
  const CHUNK = 32;
  for (let i = 0; i < files.length; i += CHUNK) {
    const slice = files.slice(i, i + CHUNK);
    const results = await Promise.all(slice.map((f) => parseDicomFile(f)));
    for (const r of results) {
      if (!r) continue;
      let series = groups.get(r.seriesInstanceUid);
      if (!series) {
        series = {
          seriesInstanceUid: r.seriesInstanceUid,
          seriesDescription: r.seriesDescription,
          modality: r.modality,
          seriesNumber: r.seriesNumber,
          pixelSpacing: r.pixelSpacing,
          sliceThickness: r.sliceThickness,
          rows: r.rows,
          columns: r.columns,
          orientation: classifyOrientation(r.iop),
          windowCenter: r.windowCenter,
          windowWidth: r.windowWidth,
          instances: [],
        };
        groups.set(r.seriesInstanceUid, series);
      }
      series.instances.push(r.instance);
    }
  }

  const all = Array.from(groups.values());
  // Sort instances within each series by image position along slice normal,
  // falling back to InstanceNumber.
  for (const s of all) {
    s.instances.sort((a, b) => sortInstances(a, b));
  }
  all.sort((a, b) => a.seriesNumber - b.seriesNumber || a.seriesDescription.localeCompare(b.seriesDescription));
  return all;
}

function sortInstances(a: SeriesInstance, b: SeriesInstance): number {
  // Prefer ImagePositionPatient projected along slice normal if both have it
  // and IOP matches. Otherwise fall back to SliceLocation, then InstanceNumber.
  if (a.imagePositionPatient && b.imagePositionPatient && a.imageOrientationPatient) {
    const iop = a.imageOrientationPatient;
    const n0 = iop[1] * iop[5] - iop[2] * iop[4];
    const n1 = iop[2] * iop[3] - iop[0] * iop[5];
    const n2 = iop[0] * iop[4] - iop[1] * iop[3];
    const pa = a.imagePositionPatient[0] * n0 + a.imagePositionPatient[1] * n1 + a.imagePositionPatient[2] * n2;
    const pb = b.imagePositionPatient[0] * n0 + b.imagePositionPatient[1] * n1 + b.imagePositionPatient[2] * n2;
    if (pa !== pb) return pa - pb;
  }
  if (a.sliceLocation != null && b.sliceLocation != null && a.sliceLocation !== b.sliceLocation) {
    return a.sliceLocation - b.sliceLocation;
  }
  return a.instanceNumber - b.instanceNumber;
}
