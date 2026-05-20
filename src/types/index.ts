export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  status: 'online' | 'offline' | 'away';
}

export interface DICOMSeries {
  id: number;
  name: string;
  modality: string;
  frames: number;
  size: string;
  uploadedAt: string;
}

export interface Annotation {
  id: string;
  seriesId: number;
  tool: string;
  points: { x: number; y: number }[];
  createdAt: string;
  createdBy: string;
}

export interface SegmentationProgress {
  total: number;
  completed: number;
  lastUpdated: string;
  status: 'not-started' | 'in-progress' | 'completed';
}

export interface CollaborationSession {
  id: string;
  title: string;
  participants: User[];
  createdAt: string;
  updatedAt: string;
}