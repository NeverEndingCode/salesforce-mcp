import { runSfJson } from './cliRunner.js';

export interface OrgSummary {
  alias?: string;
  username: string;
  orgId: string;
  instanceUrl: string;
  isDevHub: boolean;
  isScratchOrg: boolean;
  connectedStatus: string;
}

export interface OrgListResult {
  nonScratchOrgs: OrgSummary[];
  scratchOrgs: OrgSummary[];
}

export async function listOrgs(): Promise<OrgSummary[]> {
  const result = await runSfJson<OrgListResult>(['org', 'list']);
  return [...(result.nonScratchOrgs ?? []), ...(result.scratchOrgs ?? [])];
}

export interface OrgInfo {
  username: string;
  alias?: string;
  orgId: string;
  instanceUrl: string;
  accessToken?: string;
  apiVersion: string;
}

export async function getOrgInfo(targetOrg: string): Promise<OrgInfo> {
  return runSfJson<OrgInfo>(['org', 'display', '--target-org', targetOrg]);
}
