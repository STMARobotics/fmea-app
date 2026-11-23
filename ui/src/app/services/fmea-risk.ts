import type { FmeaEntry } from './fmea.service';

export type FmeaRiskLevel = 'low' | 'moderate' | 'critical' | 'unacceptable';

export function isUnacceptableSeverity(severity: number): boolean {
  return severity >= 9;
}

export function riskLevelForRatings(severity: number, occurrence: number, detection: number): FmeaRiskLevel {
  if (isUnacceptableSeverity(severity)) {
    return 'unacceptable';
  }

  const rpn = severity * occurrence * detection;
  if (rpn <= 100) {
    return 'low';
  }
  if (rpn <= 300) {
    return 'moderate';
  }
  return 'critical';
}

export function compareFmeaEntriesByRiskPriority(left: FmeaEntry, right: FmeaEntry): number {
  const unacceptablePriority =
    Number(isUnacceptableSeverity(right.sev)) - Number(isUnacceptableSeverity(left.sev));
  if (unacceptablePriority !== 0) {
    return unacceptablePriority;
  }

  return right.sev * right.occ * right.det - left.sev * left.occ * left.det;
}
