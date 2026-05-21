export interface DicomSeriesSummary {
  seriesInstanceUid: string;
  seriesDescription: string;
  modality: string;
  numberOfSlices: number;
  pixelSpacing?: [number, number];
  sliceThickness?: number;
  orientation?: 'axial' | 'sagittal' | 'coronal' | 'oblique' | 'unknown';
  fileNames: string[];
}

export interface CaseSummary {
  folderName: string;
  dicomFileCount: number;
  hasDraft: boolean;
  hasFinalExport: boolean;
  lastModified?: string;
}

export type RegionLabel = 'apex' | 'midgland' | 'base' | 'N/A';
export type ZoneLabel = 'PZ' | 'TZ' | 'N/A';
export type SideLabel = 'L' | 'R' | 'midline' | 'N/A';
export type PiRads = 1 | 2 | 3 | 4 | 5 | 'N/A';
export type PiQual = 1 | 2 | 3 | 4 | 5 | 'N/A';
export type T2Hypo = 1 | 2 | 3 | 4 | 'N/A';

export interface LesionMetadata {
  piRads: PiRads;
  region: RegionLabel;
  zone: ZoneLabel;
  side: SideLabel;
  notes: string;
}

export interface ExamMetadata {
  piQual: PiQual;
  t2Hypointensity: T2Hypo;
  notes: string;
}

export interface ClassDefinition {
  id: string;
  name: string;
  color: string;
  hotkey?: string;
  visible: boolean;
  splitByMidline: boolean;
  isLesion: boolean;
}
