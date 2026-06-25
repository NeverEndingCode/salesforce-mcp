import { runSfJson } from './cliRunner.js';

export interface SoqlQueryResult {
  records: Record<string, unknown>[];
  totalSize: number;
  done: boolean;
}

export interface RunSoqlOptions {
  useToolingApi?: boolean;
}

export async function runSoql(
  targetOrg: string,
  soql: string,
  options: RunSoqlOptions = {},
): Promise<SoqlQueryResult> {
  const args = ['data', 'query', '--query', soql, '--target-org', targetOrg];
  if (options.useToolingApi) {
    args.push('--use-tooling-api');
  }
  return runSfJson<SoqlQueryResult>(args);
}
