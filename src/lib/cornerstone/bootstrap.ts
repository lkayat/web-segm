// Lazy, client-side-only initialization of Cornerstone3D + tools + the DICOM
// image loader. This module deliberately uses dynamic imports because the
// Cornerstone packages touch `window` / `document` on import and must never
// run during Next.js SSR.

let initPromise: Promise<CornerstoneModules> | null = null;

export interface CornerstoneModules {
  cs: typeof import('@cornerstonejs/core');
  csTools: typeof import('@cornerstonejs/tools');
  dicomImageLoader: any;
}

export async function getCornerstone(): Promise<CornerstoneModules> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    const [cs, csTools, dicomImageLoaderModule, dicomParserModule] = await Promise.all([
      import('@cornerstonejs/core'),
      import('@cornerstonejs/tools'),
      import('@cornerstonejs/dicom-image-loader'),
      import('dicom-parser'),
    ]);
    const dicomImageLoader: any =
      (dicomImageLoaderModule as any).default ?? dicomImageLoaderModule;
    const dicomParser: any = (dicomParserModule as any).default ?? dicomParserModule;

    // Wire dicom-image-loader's externals (v1.x style).
    if (dicomImageLoader.external) {
      dicomImageLoader.external.cornerstone = cs;
      dicomImageLoader.external.dicomParser = dicomParser;
    }

    // Initialize core + tools. Some versions are sync, some async — await both.
    await cs.init();
    await csTools.init();

    // Init dicom-image-loader. The v1.x API exposes `init` as a function that
    // takes a config object. Older builds expose `configure`. Be defensive.
    if (typeof dicomImageLoader.init === 'function') {
      await dicomImageLoader.init({ maxWebWorkers: Math.max(1, (navigator.hardwareConcurrency || 2) - 1) });
    } else if (typeof dicomImageLoader.configure === 'function') {
      dicomImageLoader.configure({ useWebWorkers: false });
    }

    // Register the wadouri metadata provider. The path varies between versions.
    const metaDataProvider =
      dicomImageLoader.wadouri?.metaData?.metaDataProvider ??
      dicomImageLoader.wadouriMetaDataProvider;
    if (metaDataProvider) {
      cs.metaData.addProvider(metaDataProvider, 10000);
    }

    return { cs, csTools, dicomImageLoader };
  })();
  return initPromise;
}

let urlCounter = 0;
const objectUrlRegistry = new Map<string, string>();

/**
 * Build a Cornerstone-compatible imageId for a File. We create an object URL
 * lazily, cache it per-fileHandle, and the dicom-image-loader fetches it via
 * its wadouri scheme.
 */
export async function fileHandleToImageId(handle: FileSystemFileHandle): Promise<string> {
  const key = `${handle.name}::${urlCounter++}`;
  const file = await handle.getFile();
  const objectUrl = URL.createObjectURL(file);
  const imageId = `wadouri:${objectUrl}`;
  objectUrlRegistry.set(imageId, objectUrl);
  return imageId;
}

export function revokeImageIds(imageIds: string[]): void {
  for (const id of imageIds) {
    const url = objectUrlRegistry.get(id);
    if (url) {
      URL.revokeObjectURL(url);
      objectUrlRegistry.delete(id);
    }
  }
}
