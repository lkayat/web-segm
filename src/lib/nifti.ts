import { gzip } from 'pako';

// Minimal NIfTI-1 binary writer for 3D Uint8 volumes (segmentation masks).
// Header reference: https://nifti.nimh.nih.gov/nifti-1/documentation/nifti1fields/nifti1fields_pages/header.html
//
// Layout: 348-byte struct + 4-byte pad (to vox_offset = 352) + raw image bytes.
// Then we optionally gzip the whole stream to produce a .nii.gz.

export interface NiftiAffineRow {
  x: number; y: number; z: number; t: number;
}

export interface BuildNiftiOptions {
  columns: number;        // X dimension
  rows: number;           // Y dimension
  slices: number;         // Z dimension
  pixelSpacingX: number;  // mm
  pixelSpacingY: number;  // mm
  sliceSpacing: number;   // mm (signed; reflects scan direction)
  /** sform 4x4 affine. If omitted, an identity-scaled affine is used. Rows
   *  must be expressed in RAS+ (NIfTI convention). */
  sform?: NiftiAffineRow[];
  /** Voxel data, length = columns * rows * slices, row-major within slice. */
  data: Uint8Array;
}

const HEADER_SIZE = 348;
const VOX_OFFSET = 352;

const NIFTI_TYPE_UINT8 = 2;
const NIFTI_XFORM_SCANNER_ANAT = 1;

function defaultSform(spacingX: number, spacingY: number, spacingZ: number): NiftiAffineRow[] {
  return [
    { x: spacingX, y: 0, z: 0, t: 0 },
    { x: 0, y: spacingY, z: 0, t: 0 },
    { x: 0, y: 0, z: spacingZ, t: 0 },
  ];
}

export function buildNifti(opts: BuildNiftiOptions): Uint8Array {
  const { columns, rows, slices, pixelSpacingX, pixelSpacingY, sliceSpacing, data } = opts;
  if (data.length !== columns * rows * slices) {
    throw new Error(
      `NIfTI data size mismatch: expected ${columns * rows * slices} bytes, got ${data.length}`
    );
  }
  const sform = opts.sform ?? defaultSform(pixelSpacingX, pixelSpacingY, sliceSpacing);

  const total = VOX_OFFSET + data.length;
  const buf = new ArrayBuffer(total);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);

  const LE = true;
  let p = 0;

  view.setInt32(p, HEADER_SIZE, LE); p += 4;                // sizeof_hdr (must be 348)
  for (let i = 0; i < 10; i++) { bytes[p++] = 0; }          // data_type[10]
  for (let i = 0; i < 18; i++) { bytes[p++] = 0; }          // db_name[18]
  view.setInt32(p, 0, LE); p += 4;                          // extents
  view.setInt16(p, 0, LE); p += 2;                          // session_error
  bytes[p++] = 0;                                            // regular
  bytes[p++] = 0;                                            // dim_info

  // dim[8] — number of dimensions then sizes
  view.setInt16(p, 3, LE); p += 2;                          // dim[0] = 3
  view.setInt16(p, columns, LE); p += 2;
  view.setInt16(p, rows, LE); p += 2;
  view.setInt16(p, slices, LE); p += 2;
  view.setInt16(p, 1, LE); p += 2;
  view.setInt16(p, 1, LE); p += 2;
  view.setInt16(p, 1, LE); p += 2;
  view.setInt16(p, 1, LE); p += 2;

  view.setFloat32(p, 0, LE); p += 4;                        // intent_p1
  view.setFloat32(p, 0, LE); p += 4;                        // intent_p2
  view.setFloat32(p, 0, LE); p += 4;                        // intent_p3
  view.setInt16(p, 0, LE); p += 2;                          // intent_code
  view.setInt16(p, NIFTI_TYPE_UINT8, LE); p += 2;           // datatype
  view.setInt16(p, 8, LE); p += 2;                          // bitpix
  view.setInt16(p, 0, LE); p += 2;                          // slice_start

  // pixdim[8]: [qfac, sx, sy, sz, 0, 0, 0, 0]
  view.setFloat32(p, 1, LE); p += 4;                        // qfac
  view.setFloat32(p, pixelSpacingX, LE); p += 4;
  view.setFloat32(p, pixelSpacingY, LE); p += 4;
  view.setFloat32(p, sliceSpacing, LE); p += 4;
  for (let i = 0; i < 4; i++) { view.setFloat32(p, 0, LE); p += 4; }

  view.setFloat32(p, VOX_OFFSET, LE); p += 4;               // vox_offset (must >= 352)
  view.setFloat32(p, 1, LE); p += 4;                        // scl_slope
  view.setFloat32(p, 0, LE); p += 4;                        // scl_inter
  view.setInt16(p, 0, LE); p += 2;                          // slice_end
  bytes[p++] = 0;                                            // slice_code
  bytes[p++] = 0x02;                                         // xyzt_units (mm, no time)
  view.setFloat32(p, 1, LE); p += 4;                        // cal_max
  view.setFloat32(p, 0, LE); p += 4;                        // cal_min
  view.setFloat32(p, 0, LE); p += 4;                        // slice_duration
  view.setFloat32(p, 0, LE); p += 4;                        // toffset
  view.setInt32(p, 1, LE); p += 4;                          // glmax
  view.setInt32(p, 0, LE); p += 4;                          // glmin

  // descrip[80] + aux_file[24]
  const descrip = 'web-segm';
  for (let i = 0; i < 80; i++) { bytes[p++] = i < descrip.length ? descrip.charCodeAt(i) : 0; }
  for (let i = 0; i < 24; i++) { bytes[p++] = 0; }

  view.setInt16(p, 0, LE); p += 2;                          // qform_code
  view.setInt16(p, NIFTI_XFORM_SCANNER_ANAT, LE); p += 2;   // sform_code

  // quatern_b/c/d, qoffset_x/y/z
  for (let i = 0; i < 6; i++) { view.setFloat32(p, 0, LE); p += 4; }

  // srow_x, srow_y, srow_z — 3 rows of 4 floats
  for (const row of sform) {
    view.setFloat32(p, row.x, LE); p += 4;
    view.setFloat32(p, row.y, LE); p += 4;
    view.setFloat32(p, row.z, LE); p += 4;
    view.setFloat32(p, row.t, LE); p += 4;
  }

  // intent_name[16] + magic[4]
  for (let i = 0; i < 16; i++) { bytes[p++] = 0; }
  // "n+1\0" magic for a single-file NIfTI (not the legacy two-file format)
  bytes[p++] = 0x6e; bytes[p++] = 0x2b; bytes[p++] = 0x31; bytes[p++] = 0;

  // We've now written 348 bytes of header. Pad to vox_offset (352).
  while (p < VOX_OFFSET) bytes[p++] = 0;

  // Image data
  bytes.set(data, VOX_OFFSET);

  return bytes;
}

export function gzipNifti(nifti: Uint8Array): Uint8Array {
  return gzip(nifti);
}

/** Build the 3-row sform from DICOM ImagePositionPatient (first slice),
 *  ImageOrientationPatient, pixelSpacing and the slice-to-slice vector.
 *  Converts the LPS DICOM space to RAS used by NIfTI (negate x, y). */
export function sformFromDicom(params: {
  ippFirst: [number, number, number];
  iop: number[];                   // length 6
  pixelSpacing: [number, number];
  sliceVector: [number, number, number]; // (ipp_slice1 - ipp_slice0)
}): NiftiAffineRow[] {
  const [iopR0, iopR1, iopR2, iopC0, iopC1, iopC2] = params.iop;
  const sx = params.pixelSpacing[0];
  const sy = params.pixelSpacing[1];
  const [svx, svy, svz] = params.sliceVector;
  // LPS -> RAS: negate first two components of each direction and the origin.
  const row = (r0: number, c0: number, sv0: number, t0: number): NiftiAffineRow => ({
    x: r0, y: c0, z: sv0, t: t0,
  });
  // Build columns of the rotation/scale matrix (row, col, slice directions),
  // each scaled by their spacing.
  const rDir = [iopR0 * sx, iopR1 * sx, iopR2 * sx];
  const cDir = [iopC0 * sy, iopC1 * sy, iopC2 * sy];
  const sDir = [svx, svy, svz];
  const origin = params.ippFirst;
  // Transpose to LPS rows, then flip first two rows for RAS.
  const lps: number[][] = [
    [rDir[0], cDir[0], sDir[0], origin[0]],
    [rDir[1], cDir[1], sDir[1], origin[1]],
    [rDir[2], cDir[2], sDir[2], origin[2]],
  ];
  const ras: number[][] = [
    lps[0].map((v) => -v),
    lps[1].map((v) => -v),
    lps[2].slice(),
  ];
  return ras.map((r) => row(r[0], r[1], r[2], r[3]));
}
