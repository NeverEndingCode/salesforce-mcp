import { runSfJson } from './cliRunner.js';

export interface SObjectField {
  name: string;
  label: string;
  type: string;
  referenceTo?: string[];
  relationshipName?: string;
  required?: boolean;
  custom: boolean;
}

export interface SObjectDescribe {
  name: string;
  label: string;
  fields: SObjectField[];
  childRelationships: { relationshipName: string | null; childSObject: string; field: string }[];
}

export async function describeSObject(
  targetOrg: string,
  objectApiName: string,
): Promise<SObjectDescribe> {
  return runSfJson<SObjectDescribe>([
    'sobject',
    'describe',
    '--sobject',
    objectApiName,
    '--target-org',
    targetOrg,
  ]);
}
