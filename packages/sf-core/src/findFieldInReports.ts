import { runSoql } from './soql.js';
import { runSfRestGet } from './cliRunner.js';
import { getOrgInfo } from './orgs.js';

export interface ReportFieldMatch {
  reportId: string;
  reportName: string;
  folderName: string;
}

export interface FindFieldInReportsResult {
  fieldApiName: string;
  matches: ReportFieldMatch[];
  reportsScanned: number;
  /** Reports whose describe call failed (e.g. transient error, no access) — not "no match", genuinely unchecked. */
  reportsFailedToScan: { reportId: string; reportName: string; error: string }[];
}

interface ReportRow {
  Id: string;
  Name: string;
  FolderName: string;
}

interface ColumnInfo {
  fullyQualifiedName?: string;
}

interface ReportDescribePayload {
  reportMetadata: {
    detailColumns?: string[];
    sortBy?: Array<{ sortColumn?: string } | string>;
    reportFilters?: Array<{ column?: string }>;
    crossFilters?: Array<{ filterItems?: Array<{ column?: string }> }>;
    groupingsDown?: Array<{ name?: string }>;
    groupingsAcross?: Array<{ name?: string }>;
    aggregates?: string[];
    standardDateFilter?: { column?: string } | null;
  };
  reportExtendedMetadata: {
    detailColumnInfo?: Record<string, ColumnInfo>;
    groupingColumnInfo?: Record<string, ColumnInfo>;
    aggregateColumnInfo?: Record<string, ColumnInfo>;
  };
}

/**
 * The describe payload's reportExtendedMetadata.*ColumnInfo maps are a
 * CATALOG of every column available on the report's type (e.g. every
 * Account field), not the columns actually used by this specific report —
 * matching against that catalog produces false positives for any field that
 * merely exists on the object. Actual usage lives in reportMetadata
 * (detailColumns, aggregates, filters, groupings); those arrays hold column
 * *keys* (e.g. "ACCOUNT.NAME"), which must be resolved back to a fully
 * qualified "<Object>.<Field>" name via the *ColumnInfo catalogs — except
 * custom fields and aggregate entries, which already embed the fully
 * qualified name directly (e.g. "Account.NumberofLocations__c",
 * "s!Account.NumberofLocations__c").
 */
function collectUsedColumnKeys(metadata: ReportDescribePayload['reportMetadata']): string[] {
  const keys: string[] = [];
  keys.push(...(metadata.detailColumns ?? []));
  keys.push(...(metadata.aggregates ?? []));
  keys.push(...(metadata.groupingsDown ?? []).map((g) => g.name).filter((n): n is string => Boolean(n)));
  keys.push(...(metadata.groupingsAcross ?? []).map((g) => g.name).filter((n): n is string => Boolean(n)));
  keys.push(...(metadata.reportFilters ?? []).map((f) => f.column).filter((c): c is string => Boolean(c)));
  for (const crossFilter of metadata.crossFilters ?? []) {
    keys.push(...(crossFilter.filterItems ?? []).map((f) => f.column).filter((c): c is string => Boolean(c)));
  }
  for (const sortEntry of metadata.sortBy ?? []) {
    if (typeof sortEntry === 'string') keys.push(sortEntry);
    else if (sortEntry.sortColumn) keys.push(sortEntry.sortColumn);
  }
  if (metadata.standardDateFilter?.column) keys.push(metadata.standardDateFilter.column);
  return keys;
}

function resolveToFullyQualifiedName(key: string, extended: ReportDescribePayload['reportExtendedMetadata']): string {
  // Aggregate keys are prefixed with a summary function, e.g. "s!Account.Field__c" (sum), "a!" (average).
  const withoutAggregatePrefix = key.replace(/^[a-zA-Z]+!/, '');
  if (withoutAggregatePrefix.includes('.')) return withoutAggregatePrefix;

  const info =
    extended.detailColumnInfo?.[key] ?? extended.groupingColumnInfo?.[key] ?? extended.aggregateColumnInfo?.[key];
  return info?.fullyQualifiedName ?? withoutAggregatePrefix;
}

/**
 * Ground-truth fallback for field usage in reports: MetadataComponentDependency
 * (used by getFieldDependencies) is known to miss many report column/filter
 * references. This instead pulls each report's Analytics REST describe
 * payload and checks the report's actual configuration (reportMetadata) —
 * not the full available-column catalog — for a reference to the field.
 * Slower (one HTTP call per report) but accurate.
 */
export async function findFieldInReports(
  targetOrg: string,
  objectApiName: string,
  fieldApiName: string,
  options: { onProgress?: (scanned: number, total: number) => void } = {},
): Promise<FindFieldInReportsResult> {
  const refName = `${objectApiName}.${fieldApiName}`;
  const orgInfo = await getOrgInfo(targetOrg);

  const reportsResult = await runSoql(targetOrg, 'SELECT Id, Name, FolderName FROM Report');
  const reports = reportsResult.records as unknown as ReportRow[];

  const matches: ReportFieldMatch[] = [];
  const reportsFailedToScan: { reportId: string; reportName: string; error: string }[] = [];

  for (let i = 0; i < reports.length; i++) {
    const report = reports[i];
    try {
      const describePayload = await runSfRestGet<ReportDescribePayload>(
        targetOrg,
        `/services/data/v${orgInfo.apiVersion}/analytics/reports/${report.Id}/describe`,
      );
      const usedKeys = collectUsedColumnKeys(describePayload.reportMetadata);
      const isUsed = usedKeys.some(
        (key) => resolveToFullyQualifiedName(key, describePayload.reportExtendedMetadata).toLowerCase() === refName.toLowerCase(),
      );
      if (isUsed) {
        matches.push({ reportId: report.Id, reportName: report.Name, folderName: report.FolderName });
      }
    } catch (error) {
      reportsFailedToScan.push({
        reportId: report.Id,
        reportName: report.Name,
        error: error instanceof Error ? error.message : String(error),
      });
    }
    options.onProgress?.(i + 1, reports.length);
  }

  return {
    fieldApiName: refName,
    matches,
    reportsScanned: reports.length - reportsFailedToScan.length,
    reportsFailedToScan,
  };
}
