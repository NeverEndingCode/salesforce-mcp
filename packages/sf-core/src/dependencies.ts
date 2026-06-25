import { runSoql } from './soql.js';

export interface DependencyRecord {
  componentId: string;
  componentName: string;
  componentType: string;
}

export interface FieldDependencyResult {
  fieldApiName: string;
  /** Grouped by referencing component type, e.g. "Report" -> [...] */
  dependenciesByType: Record<string, DependencyRecord[]>;
  totalCount: number;
  /** True when the Tooling API returned zero hits — does not guarantee zero
   * real references, since MetadataComponentDependency indexing is known to
   * miss some report filter/column references. See plan doc caveat. */
  possiblyIncomplete: boolean;
}

interface MetadataComponentDependencyRow {
  MetadataComponentId: string;
  MetadataComponentName: string;
  MetadataComponentType: string;
}

interface CustomFieldRow {
  Id: string;
}

function escapeSoqlString(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

/**
 * Resolves a field's Tooling API component Id (CustomField.Id). Required
 * because MetadataComponentDependency only supports filtering on ID fields —
 * RefMetadataComponentName is selectable but NOT filterable (Salesforce
 * returns INVALID_FIELD if you try WHERE RefMetadataComponentName = ...).
 * DeveloperName excludes the "__c" suffix, hence the strip below.
 */
async function resolveFieldComponentId(
  targetOrg: string,
  objectApiName: string,
  fieldApiName: string,
): Promise<string | undefined> {
  const developerName = fieldApiName.replace(/__c$/i, '');
  const soql =
    `SELECT Id FROM CustomField ` +
    `WHERE DeveloperName = '${escapeSoqlString(developerName)}' ` +
    `AND TableEnumOrId = '${escapeSoqlString(objectApiName)}'`;
  const result = await runSoql(targetOrg, soql, { useToolingApi: true });
  const rows = result.records as unknown as CustomFieldRow[];
  return rows[0]?.Id;
}

/**
 * Traces what references a field (e.g. "what reports use this field") via
 * the Tooling API MetadataComponentDependency object. Standard (non-custom)
 * fields aren't present in the CustomField object, so this only resolves
 * custom fields (`__c`) for now — see possiblyIncomplete on the result.
 */
export async function getFieldDependencies(
  targetOrg: string,
  objectApiName: string,
  fieldApiName: string,
): Promise<FieldDependencyResult> {
  const refName = `${objectApiName}.${fieldApiName}`;
  const fieldId = await resolveFieldComponentId(targetOrg, objectApiName, fieldApiName);
  if (!fieldId) {
    return {
      fieldApiName: refName,
      dependenciesByType: {},
      totalCount: 0,
      possiblyIncomplete: true,
    };
  }

  const soql =
    `SELECT MetadataComponentId, MetadataComponentName, MetadataComponentType ` +
    `FROM MetadataComponentDependency ` +
    `WHERE RefMetadataComponentId = '${escapeSoqlString(fieldId)}'`;

  const result = await runSoql(targetOrg, soql, { useToolingApi: true });
  const rows = result.records as unknown as MetadataComponentDependencyRow[];

  const dependenciesByType: Record<string, DependencyRecord[]> = {};
  for (const row of rows) {
    const bucket = dependenciesByType[row.MetadataComponentType] ?? [];
    bucket.push({
      componentId: row.MetadataComponentId,
      componentName: row.MetadataComponentName,
      componentType: row.MetadataComponentType,
    });
    dependenciesByType[row.MetadataComponentType] = bucket;
  }

  return {
    fieldApiName: refName,
    dependenciesByType,
    totalCount: rows.length,
    possiblyIncomplete: rows.length === 0,
  };
}
