import { get, set, del } from 'idb-keyval';
import type { CaseSummary } from '../types';
import {
  CONFIG_VERSION,
  DEFAULT_DATASET_CONFIG,
  type DatasetConfig,
} from './defaultConfig';

const HANDLE_STORE_KEY = 'web-segm:dataset-folder-handle';
const CONFIG_FOLDER = '.web-segm';
const CONFIG_FILE = 'config.json';
const DRAFTS_FOLDER = 'drafts';

declare global {
  interface Window {
    showDirectoryPicker?: (options?: { id?: string; mode?: 'read' | 'readwrite'; startIn?: string }) => Promise<FileSystemDirectoryHandle>;
  }
}

export function isFileSystemAccessSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';
}

export async function pickDatasetFolder(): Promise<FileSystemDirectoryHandle> {
  if (!isFileSystemAccessSupported()) {
    throw new Error(
      'File System Access API is unavailable. Use Chrome, Edge, or the packaged Electron app.'
    );
  }
  const handle = await window.showDirectoryPicker!({ id: 'web-segm-dataset', mode: 'readwrite' });
  return handle;
}

export async function verifyPermission(
  handle: FileSystemDirectoryHandle,
  readWrite: boolean = true
): Promise<boolean> {
  const opts: FileSystemHandlePermissionDescriptor = { mode: readWrite ? 'readwrite' : 'read' };
  if ((await handle.queryPermission(opts)) === 'granted') return true;
  if ((await handle.requestPermission(opts)) === 'granted') return true;
  return false;
}

export async function storeDatasetHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  await set(HANDLE_STORE_KEY, handle);
}

export async function loadStoredDatasetHandle(): Promise<FileSystemDirectoryHandle | null> {
  const handle = (await get(HANDLE_STORE_KEY)) as FileSystemDirectoryHandle | undefined;
  return handle ?? null;
}

export async function clearStoredDatasetHandle(): Promise<void> {
  await del(HANDLE_STORE_KEY);
}

async function getOrCreateSubdir(
  parent: FileSystemDirectoryHandle,
  name: string
): Promise<FileSystemDirectoryHandle> {
  return parent.getDirectoryHandle(name, { create: true });
}

async function getSubdirIfExists(
  parent: FileSystemDirectoryHandle,
  name: string
): Promise<FileSystemDirectoryHandle | null> {
  try {
    return await parent.getDirectoryHandle(name);
  } catch {
    return null;
  }
}

async function getFileIfExists(
  parent: FileSystemDirectoryHandle,
  name: string
): Promise<FileSystemFileHandle | null> {
  try {
    return await parent.getFileHandle(name);
  } catch {
    return null;
  }
}

async function writeTextFile(
  parent: FileSystemDirectoryHandle,
  name: string,
  contents: string
): Promise<void> {
  const fh = await parent.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  await w.write(contents);
  await w.close();
}

async function readTextFile(handle: FileSystemFileHandle): Promise<string> {
  const file = await handle.getFile();
  return file.text();
}

export async function readDatasetConfig(
  dataset: FileSystemDirectoryHandle
): Promise<DatasetConfig> {
  const configDir = await getSubdirIfExists(dataset, CONFIG_FOLDER);
  if (!configDir) {
    // First-time access: create config dir + default config.
    const created = await getOrCreateSubdir(dataset, CONFIG_FOLDER);
    await writeTextFile(created, CONFIG_FILE, JSON.stringify(DEFAULT_DATASET_CONFIG, null, 2));
    return DEFAULT_DATASET_CONFIG;
  }
  const fh = await getFileIfExists(configDir, CONFIG_FILE);
  if (!fh) {
    await writeTextFile(configDir, CONFIG_FILE, JSON.stringify(DEFAULT_DATASET_CONFIG, null, 2));
    return DEFAULT_DATASET_CONFIG;
  }
  try {
    const raw = await readTextFile(fh);
    const parsed = JSON.parse(raw) as DatasetConfig;
    if (parsed.version !== CONFIG_VERSION) {
      console.warn(`Dataset config version mismatch (got ${parsed.version}, expected ${CONFIG_VERSION}). Using as-is.`);
    }
    return parsed;
  } catch (e) {
    console.error('Failed to parse dataset config, falling back to defaults', e);
    return DEFAULT_DATASET_CONFIG;
  }
}

export async function writeDatasetConfig(
  dataset: FileSystemDirectoryHandle,
  config: DatasetConfig
): Promise<void> {
  const configDir = await getOrCreateSubdir(dataset, CONFIG_FOLDER);
  await writeTextFile(configDir, CONFIG_FILE, JSON.stringify(config, null, 2));
}

const DICOM_EXTENSIONS = ['.dcm', '.dicom', '.ima'];

function looksLikeDicomName(name: string): boolean {
  const lower = name.toLowerCase();
  if (DICOM_EXTENSIONS.some((ext) => lower.endsWith(ext))) return true;
  // Some clinical exports use no extension; we still recognize files that look
  // numeric like "1.2.840..." or are bare "IM000123". The full check happens at
  // load time; here we only need a fast yes/no for counting.
  if (/^\d{1,5}$/.test(lower)) return true;
  if (/^im\d+$/.test(lower)) return true;
  if (/^\d+\.\d+/.test(lower)) return true;
  return false;
}

async function countDicomFilesIn(
  dir: FileSystemDirectoryHandle,
  maxDepth = 4
): Promise<number> {
  let count = 0;
  if (maxDepth < 0) return 0;
  // @ts-expect-error - .values() is part of the async iterator protocol
  for await (const entry of dir.values()) {
    if (entry.kind === 'file' && looksLikeDicomName(entry.name)) {
      count++;
    } else if (entry.kind === 'directory' && entry.name !== CONFIG_FOLDER) {
      count += await countDicomFilesIn(entry as FileSystemDirectoryHandle, maxDepth - 1);
    }
  }
  return count;
}

async function caseHasDraft(caseDir: FileSystemDirectoryHandle): Promise<boolean> {
  const configDir = await getSubdirIfExists(caseDir, CONFIG_FOLDER);
  if (!configDir) return false;
  const draftsDir = await getSubdirIfExists(configDir, DRAFTS_FOLDER);
  if (!draftsDir) return false;
  // @ts-expect-error - async iterator
  for await (const entry of draftsDir.values()) {
    if (entry.kind === 'file' && entry.name.endsWith('.draft.json')) return true;
  }
  return false;
}

async function caseHasFinalExport(caseDir: FileSystemDirectoryHandle): Promise<boolean> {
  // @ts-expect-error - async iterator
  for await (const entry of caseDir.values()) {
    if (entry.kind === 'file' && (entry.name.endsWith('_seg.json') || entry.name.endsWith('.nii.gz'))) {
      return true;
    }
  }
  return false;
}

export async function listCases(
  dataset: FileSystemDirectoryHandle
): Promise<CaseSummary[]> {
  const cases: CaseSummary[] = [];
  // @ts-expect-error - async iterator
  for await (const entry of dataset.values()) {
    if (entry.kind !== 'directory') continue;
    if (entry.name === CONFIG_FOLDER) continue;
    const caseDir = entry as FileSystemDirectoryHandle;
    const dicomFileCount = await countDicomFilesIn(caseDir);
    if (dicomFileCount === 0) continue;
    const [hasDraft, hasFinalExport] = await Promise.all([
      caseHasDraft(caseDir),
      caseHasFinalExport(caseDir),
    ]);
    cases.push({
      folderName: caseDir.name,
      dicomFileCount,
      hasDraft,
      hasFinalExport,
    });
  }
  cases.sort((a, b) => a.folderName.localeCompare(b.folderName, undefined, { numeric: true }));
  return cases;
}

export async function getCaseHandle(
  dataset: FileSystemDirectoryHandle,
  caseName: string
): Promise<FileSystemDirectoryHandle> {
  return dataset.getDirectoryHandle(caseName);
}
