import { describe, expect, it } from 'vitest';
import { runBulk } from './run-bulk';

describe('runBulk', () => {
  it('runs actions in order, one at a time', async () => {
    const log: string[] = [];
    const action = async (id: string) => {
      log.push(`start:${id}`);
      await Promise.resolve();
      log.push(`end:${id}`);
    };

    await runBulk(['a', 'b'], action);

    expect(log).toEqual(['start:a', 'end:a', 'start:b', 'end:b']);
  });

  it('continues after a failure and reports it in failed with its id', async () => {
    const action = async (id: string) => {
      if (id === 'b') throw new Error('falhou');
    };

    const result = await runBulk(['a', 'b', 'c'], action);

    expect(result.ok).toEqual(['a', 'c']);
    expect(result.failed.map((f) => f.id)).toEqual(['b']);
    expect(result.failed[0].error).toBeInstanceOf(Error);
  });

  it('dedupes repeated ids so each one runs once', async () => {
    const calls: string[] = [];

    const result = await runBulk(['a', 'a', 'b'], async (id) => {
      calls.push(id);
    });

    expect(calls).toEqual(['a', 'b']);
    expect(result.ok).toEqual(['a', 'b']);
  });

  it('returns empty ok and failed for empty input without calling the action', async () => {
    let called = false;

    const result = await runBulk([], async () => {
      called = true;
    });

    expect(called).toBe(false);
    expect(result).toEqual({ ok: [], failed: [] });
  });
});
