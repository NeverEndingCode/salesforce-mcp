import spawn from 'cross-spawn';
import { SfCliError } from './errors.js';

export interface SfJsonResult<T> {
  status: number;
  result: T;
  warnings?: string[];
  message?: string;
  name?: string;
}

/**
 * Spawns the local `sf` CLI. Never uses a shell, so args are passed as a real
 * argv array — this is what keeps SOQL strings, alias names, etc. safe from
 * shell injection regardless of what a caller (LLM tool input, webview input) sends.
 */
export function runSfJson<T>(args: string[]): Promise<T> {
  return new Promise((resolve, reject) => {
    const fullArgs = [...args, '--json'];
    const child = spawn('sf', fullArgs);

    let stdout = '';
    let stderr = '';
    child.stdout?.on('data', (chunk) => (stdout += chunk));
    child.stderr?.on('data', (chunk) => (stderr += chunk));

    child.on('error', (err) => {
      reject(new SfCliError(`Failed to spawn sf CLI: ${err.message}`, fullArgs, stderr, null));
    });

    child.on('close', (code) => {
      let parsed: SfJsonResult<T> | undefined;
      try {
        parsed = JSON.parse(stdout) as SfJsonResult<T>;
      } catch {
        // fall through to raw error below
      }

      if (parsed && parsed.status === 0) {
        resolve(parsed.result);
        return;
      }

      const message = parsed
        ? `sf CLI error${parsed.name ? ` (${parsed.name})` : ''}: ${parsed.message ?? `status ${parsed.status}`}`
        : `sf CLI exited with code ${code} and produced unparseable output: ${(stderr || stdout).slice(0, 500)}`;
      reject(new SfCliError(message, fullArgs, stderr || stdout, code));
    });
  });
}

/**
 * Calls `sf api request rest`, which does NOT support --json (it prints the
 * raw HTTP response body to stdout). Used for endpoints with no equivalent
 * sf data/metadata command, e.g. the Analytics Reports describe API, which
 * is the only reliable source for report column/filter field references —
 * the Tooling API MetadataComponentDependency object is known to miss many
 * of these.
 *
 * Always issues GET against a path this module constructs itself (never a
 * caller-supplied arbitrary path/method) — it's a fixed-shape read, so it
 * does not need to go through the Production write-block allowlist in
 * rawCommand.ts the way the free-form CLI passthrough does.
 */
export function runSfRestGet<T>(targetOrg: string, path: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const args = ['api', 'request', 'rest', path, '--target-org', targetOrg];
    const child = spawn('sf', args);

    let stdout = '';
    let stderr = '';
    child.stdout?.on('data', (chunk) => (stdout += chunk));
    child.stderr?.on('data', (chunk) => (stderr += chunk));

    child.on('error', (err) => {
      reject(new SfCliError(`Failed to spawn sf CLI: ${err.message}`, args, stderr, null));
    });

    child.on('close', (code) => {
      if (code !== 0) {
        reject(new SfCliError(`sf api request rest failed: ${stderr || stdout}`, args, stderr || stdout, code));
        return;
      }
      try {
        resolve(JSON.parse(stdout) as T);
      } catch {
        reject(new SfCliError('sf api request rest returned unparseable output', args, stdout, code));
      }
    });
  });
}

/** Runs an `sf` command without forcing --json, for passthrough/log-streaming use cases. */
export function runSfRaw(
  args: string[],
  onStdout: (chunk: string) => void,
  onStderr: (chunk: string) => void,
): Promise<number | null> {
  return new Promise((resolve, reject) => {
    const child = spawn('sf', args);
    child.stdout?.on('data', (chunk) => onStdout(String(chunk)));
    child.stderr?.on('data', (chunk) => onStderr(String(chunk)));
    child.on('error', (err) => reject(err));
    child.on('close', (code) => resolve(code));
  });
}
