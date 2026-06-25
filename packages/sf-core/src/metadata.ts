import { runSfJson } from './cliRunner.js';

export interface MetadataListItem {
  fullName: string;
  type: string;
  lastModifiedDate?: string;
}

export async function listMetadata(
  targetOrg: string,
  metadataType: string,
): Promise<MetadataListItem[]> {
  const result = await runSfJson<MetadataListItem[] | null>([
    'org',
    'list',
    'metadata',
    '--metadata-type',
    metadataType,
    '--target-org',
    targetOrg,
  ]);
  return result ?? [];
}
