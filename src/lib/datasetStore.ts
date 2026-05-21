import { create } from 'zustand';
import type { CaseSummary } from '../types';
import type { DatasetConfig } from './defaultConfig';

interface DatasetState {
  handle: FileSystemDirectoryHandle | null;
  datasetName: string | null;
  config: DatasetConfig | null;
  cases: CaseSummary[];
  setDataset(handle: FileSystemDirectoryHandle, config: DatasetConfig, cases: CaseSummary[]): void;
  refreshCases(cases: CaseSummary[]): void;
  updateConfig(config: DatasetConfig): void;
  clear(): void;
}

export const useDatasetStore = create<DatasetState>((set) => ({
  handle: null,
  datasetName: null,
  config: null,
  cases: [],
  setDataset: (handle, config, cases) =>
    set({ handle, datasetName: handle.name, config, cases }),
  refreshCases: (cases) => set({ cases }),
  updateConfig: (config) => set({ config }),
  clear: () => set({ handle: null, datasetName: null, config: null, cases: [] }),
}));
