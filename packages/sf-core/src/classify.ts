import { runSoql } from './soql.js';

export type OrgClassification = 'production' | 'sandbox';

const classificationCache = new Map<string, OrgClassification>();

/**
 * Determines whether a target org is Production using the authoritative
 * source (the Organization sObject), not sf's own alias/JSON metadata —
 * aliases and locally cached org info can be stale or simply wrong, and the
 * Production write-block in rawCommand.ts depends on this being correct.
 */
export async function classifyOrg(targetOrg: string): Promise<OrgClassification> {
  const cached = classificationCache.get(targetOrg);
  if (cached) return cached;

  const result = await runSoql(targetOrg, 'SELECT IsSandbox FROM Organization LIMIT 1');
  const isSandbox = Boolean(result.records[0]?.IsSandbox);
  const classification: OrgClassification = isSandbox ? 'sandbox' : 'production';
  classificationCache.set(targetOrg, classification);
  return classification;
}

export function clearClassificationCache(): void {
  classificationCache.clear();
}
