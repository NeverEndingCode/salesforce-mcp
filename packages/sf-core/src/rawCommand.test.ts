import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./cliRunner.js', () => ({
  runSfRaw: vi.fn().mockResolvedValue(0),
  runSfJson: vi.fn(),
}));

vi.mock('./classify.js', async () => {
  const actual = await vi.importActual<typeof import('./classify.js')>('./classify.js');
  return { ...actual, classifyOrg: vi.fn() };
});

import { runRawCommand } from './rawCommand.js';
import { classifyOrg } from './classify.js';
import { runSfRaw } from './cliRunner.js';
import { ProductionWriteBlockedError } from './errors.js';

describe('runRawCommand Production guard', () => {
  beforeEach(() => {
    vi.mocked(classifyOrg).mockReset();
    vi.mocked(runSfRaw).mockClear();
  });

  it('blocks a write-verb command against a Production org', async () => {
    vi.mocked(classifyOrg).mockResolvedValue('production');
    await expect(
      runRawCommand(['project', 'deploy', 'start', '--target-org', 'prod-alias']),
    ).rejects.toThrow(ProductionWriteBlockedError);
    expect(runSfRaw).not.toHaveBeenCalled();
  });

  it('allows an allowlisted read command against a Production org', async () => {
    vi.mocked(classifyOrg).mockResolvedValue('production');
    await runRawCommand(['data', 'query', '--query', 'SELECT Id FROM Account', '--target-org', 'prod-alias']);
    expect(runSfRaw).toHaveBeenCalledTimes(1);
  });

  it('allows a write-verb command against a non-Production org', async () => {
    vi.mocked(classifyOrg).mockResolvedValue('sandbox');
    await runRawCommand(['project', 'deploy', 'start', '--target-org', 'sandbox-alias']);
    expect(runSfRaw).toHaveBeenCalledTimes(1);
  });

  it('does not classify or block when no target org is specified', async () => {
    await runRawCommand(['org', 'list']);
    expect(classifyOrg).not.toHaveBeenCalled();
    expect(runSfRaw).toHaveBeenCalledTimes(1);
  });
});
