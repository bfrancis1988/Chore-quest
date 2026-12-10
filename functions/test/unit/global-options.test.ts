import { describe, expect, it } from 'vitest';
import * as fns from '../../src/index';
import { MAX_INSTANCES } from '../../src/globalOptions';

describe('cost limits', () => {
  it('every exported function is capped in instances and memory', () => {
    const entries = Object.entries(fns);
    expect(entries.length).toBeGreaterThanOrEqual(20);
    for (const [name, fn] of entries) {
      const endpoint = (fn as unknown as { __endpoint?: { maxInstances?: number; availableMemoryMb?: number } }).__endpoint;
      expect(endpoint, `${name} endpoint`).toBeDefined();
      expect(endpoint?.maxInstances, `${name} maxInstances`).toBe(MAX_INSTANCES);
      expect(endpoint?.availableMemoryMb, `${name} memory`).toBe(256);
    }
  });
});
