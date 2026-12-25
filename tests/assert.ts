import assert from "node:assert/strict";
// Small assertion helpers using Node's native test runner and strict assertions.
export function expect(actual: unknown) {
  const matches = (e: string | undefined) =>
    e ? new RegExp(e.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) : undefined;
  return {
    toEqual(expected: unknown) {
      assert.deepEqual(actual, expected);
    },
    toBe(expected: unknown) {
      assert.equal(actual, expected);
    },
    toHaveLength(expected: number) {
      assert.equal((actual as { length: number }).length, expected);
    },
    toMatchObject(expected: Record<string, unknown>) {
      for (const [k, v] of Object.entries(expected))
        assert.deepEqual((actual as Record<string, unknown>)[k], v);
    },
    toThrow(message?: string) {
      assert.throws(actual as () => void, matches(message));
    },
    rejects: {
      async toThrow(message?: string) {
        await assert.rejects(actual as Promise<unknown>, matches(message));
      },
    },
  };
}
