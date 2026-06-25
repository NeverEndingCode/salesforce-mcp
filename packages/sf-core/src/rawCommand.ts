import { runSfRaw } from './cliRunner.js';
import { classifyOrg } from './classify.js';
import { ProductionWriteBlockedError } from './errors.js';

/**
 * Default-deny allowlist of read-only `sf` subcommand prefixes permitted
 * against Production orgs. Anything not matching one of these prefixes is
 * refused before a child process is ever spawned. New/unknown sf subcommands
 * must be explicitly added here — they are NOT permitted against Production
 * by default, even if they turn out to be read-only.
 */
const PRODUCTION_READ_ALLOWLIST: string[][] = [
  ['org', 'list'],
  ['org', 'display'],
  ['data', 'query'],
  ['sobject', 'describe'],
  ['schema', 'sobject', 'describe'],
  ['org', 'list', 'metadata'],
  ['project', 'retrieve'],
  ['apex', 'log', 'get'],
  ['apex', 'tail', 'log'],
];

function matchesAllowlist(args: string[]): boolean {
  return PRODUCTION_READ_ALLOWLIST.some((prefix) =>
    prefix.every((token, i) => args[i] === token),
  );
}

function extractTargetOrg(args: string[]): string | undefined {
  const flagIndex = args.findIndex((a) => a === '--target-org' || a === '-o');
  if (flagIndex !== -1) return args[flagIndex + 1];
  return undefined;
}

export interface RunRawCommandOptions {
  onStdout?: (chunk: string) => void;
  onStderr?: (chunk: string) => void;
}

/**
 * Powers the VS Code extension's interactive CLI passthrough panel. Every
 * call funnels through here regardless of caller, so the Production
 * write-block can't be bypassed by adding a new UI action later.
 */
export async function runRawCommand(
  args: string[],
  options: RunRawCommandOptions = {},
): Promise<number | null> {
  const targetOrg = extractTargetOrg(args);

  if (targetOrg) {
    const classification = await classifyOrg(targetOrg);
    if (classification === 'production' && !matchesAllowlist(args)) {
      throw new ProductionWriteBlockedError(targetOrg, args);
    }
  }

  return runSfRaw(
    args,
    options.onStdout ?? (() => {}),
    options.onStderr ?? (() => {}),
  );
}
