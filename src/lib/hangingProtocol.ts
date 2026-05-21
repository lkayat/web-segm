import type { ParsedSeries } from './dicomCase';
import type { HangingProtocol, HangingProtocolMatch, HangingProtocolPane } from './defaultConfig';

export interface PaneAssignment {
  pos: number;
  label?: string;
  series: ParsedSeries | null;
  matchedBy?: HangingProtocolMatch;
}

function isMrfT2(s: ParsedSeries): boolean {
  const d = s.seriesDescription.toLowerCase();
  return d.includes('mrf') && d.includes('t2');
}

function isAdc(s: ParsedSeries): boolean {
  return s.seriesDescription.toLowerCase().includes('adc');
}

function isDwi(s: ParsedSeries): boolean {
  const d = s.seriesDescription.toLowerCase();
  return d.includes('dwi') || d.includes('diffusion') || /\bb\s?[0-9]/.test(d);
}

function isT2(s: ParsedSeries): boolean {
  return /t2/i.test(s.seriesDescription);
}

function matchScore(series: ParsedSeries, match: HangingProtocolMatch): number {
  // Returns 0 = no match, higher = better match. Used so we can pick the best
  // candidate among several plausible series.
  switch (match) {
    case 'any':
      return 1;
    case 't2w-axial':
      if (!isT2(series) || isMrfT2(series)) return 0;
      if (series.orientation === 'axial') return 100;
      if (series.orientation === 'unknown') return 30;
      return 0;
    case 'mrf-t2-axial':
      if (!isMrfT2(series)) return 0;
      if (series.orientation === 'axial') return 100;
      if (series.orientation === 'unknown') return 30;
      return 50;
    case 'adc':
      return isAdc(series) ? 100 : 0;
    case 'dwi':
      return isDwi(series) && !isAdc(series) ? 100 : 0;
    case 't2w-sagittal':
      if (!isT2(series) || isMrfT2(series)) return 0;
      return series.orientation === 'sagittal' ? 100 : 0;
    case 't2w-coronal':
      if (!isT2(series) || isMrfT2(series)) return 0;
      return series.orientation === 'coronal' ? 100 : 0;
    default:
      return 0;
  }
}

export function applyHangingProtocol(
  protocol: HangingProtocol,
  series: ParsedSeries[]
): PaneAssignment[] {
  const used = new Set<string>();
  const assignments: PaneAssignment[] = protocol.panes
    .slice()
    .sort((a, b) => a.pos - b.pos)
    .map((pane: HangingProtocolPane) => {
      const candidates = series
        .filter((s) => !used.has(s.seriesInstanceUid))
        .map((s) => ({ s, score: matchScore(s, pane.match) }))
        .filter((c) => c.score > 0)
        .sort((a, b) => b.score - a.score);
      const winner = candidates[0]?.s ?? null;
      if (winner) used.add(winner.seriesInstanceUid);
      return {
        pos: pane.pos,
        label: pane.label,
        series: winner,
        matchedBy: pane.match,
      };
    });
  return assignments;
}

export function findProtocolById(
  protocols: HangingProtocol[],
  id: string
): HangingProtocol | null {
  return protocols.find((p) => p.id === id) ?? null;
}

export function inferSequenceType(s: ParsedSeries): string {
  if (isMrfT2(s)) return 'MRF-T2';
  if (isAdc(s)) return 'ADC';
  if (isDwi(s)) return 'DWI';
  if (isT2(s)) return 'T2W';
  return 'OTHER';
}
