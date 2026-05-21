// Browser-side client for the Python sidecar (see python/app.py).
//
// In dev the sidecar listens on http://127.0.0.1:8765. In the packaged
// Electron build, Phase 7 sets `window.WEB_SEGM_AI_ENDPOINT` to whatever
// port the spawned child process bound.

import type { ParsedSeries } from './dicomCase';

export interface AIModelInfo {
  id: string;
  display_name: string;
  description: string;
  input_modality: string;
  output_classes: string[];
}

function endpoint(): string {
  if (typeof window !== 'undefined') {
    const e = (window as any).WEB_SEGM_AI_ENDPOINT;
    if (typeof e === 'string' && e.length > 0) return e.replace(/\/$/, '');
  }
  return 'http://127.0.0.1:8765';
}

export async function ping(): Promise<boolean> {
  try {
    const r = await fetch(`${endpoint()}/health`, { method: 'GET' });
    return r.ok;
  } catch {
    return false;
  }
}

export async function listModels(): Promise<AIModelInfo[]> {
  const r = await fetch(`${endpoint()}/models`);
  if (!r.ok) throw new Error(`Failed to list models: ${r.status}`);
  return (await r.json()) as AIModelInfo[];
}

/**
 * Send the DICOM files of the given series to the sidecar and return the
 * gzipped NIfTI mask bytes. The frontend can save these directly via the
 * dataset FS handle or decode and use them to seed annotations.
 */
export async function runPreSegmentation(
  series: ParsedSeries,
  modelId: string
): Promise<Uint8Array> {
  const form = new FormData();
  form.append('return_format', 'nifti');
  // Read each File handle and append. Order matters for the volume stack on
  // the server, but the server re-sorts by ImagePositionPatient anyway.
  for (const inst of series.instances) {
    const file = await inst.fileHandle.getFile();
    form.append('files', file, inst.fileName);
  }
  const r = await fetch(`${endpoint()}/segment/${encodeURIComponent(modelId)}`, {
    method: 'POST',
    body: form,
  });
  if (!r.ok) {
    const txt = await r.text().catch(() => '');
    throw new Error(`Segmentation failed (${r.status}): ${txt}`);
  }
  const buf = await r.arrayBuffer();
  return new Uint8Array(buf);
}
