import type { ParsedSeries } from './dicomCase';
import type { DatasetConfig, WLPreset } from './defaultConfig';
import { inferSequenceType } from './hangingProtocol';

/**
 * Resolve the W/L the viewer should open a series with. Priority:
 * 1. DICOM-embedded WindowCenter/WindowWidth (if both present, non-zero)
 * 2. Dataset config preset for the inferred sequence type (T2W/MRF-T2/ADC/DWI)
 * 3. Auto: full-range estimate, returned by caller via cornerstone's
 *    autoWindowLevel — we signal this with `null`.
 */
export function resolveInitialWL(
  series: ParsedSeries,
  config: DatasetConfig
): WLPreset | null {
  if (
    series.windowCenter != null &&
    series.windowWidth != null &&
    series.windowWidth > 0
  ) {
    return { center: series.windowCenter, width: series.windowWidth };
  }
  const seqType = inferSequenceType(series);
  const preset = config.wlPresets[seqType];
  if (preset) return preset;
  return null;
}
