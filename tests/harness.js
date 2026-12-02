// A tiny test runner that works both in a web page (tests/index.html)
// and on the command line with Node (tests/run.mjs, used by GitHub).

const tests = [];

/** Register a test. */
export function test(name, fn) { tests.push({ name, fn }); }

/** Fail unless a === b (amounts are compared to the cent). */
export function eq(actual, expected, what = 'value') {
  const same = typeof expected === 'number' && typeof actual === 'number'
    ? Math.abs(actual - expected) < 0.005
    : JSON.stringify(actual) === JSON.stringify(expected);
  if (!same) {
    throw new Error(`${what}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

/** Fail unless the condition is true. */
export function ok(cond, what) { if (!cond) throw new Error(what); }

/** Run every registered test. Returns [{ name, pass, error }]. */
export async function runAll() {
  const results = [];
  for (const t of tests) {
    try { await t.fn(); results.push({ name: t.name, pass: true }); }
    catch (e) { results.push({ name: t.name, pass: false, error: e.message }); }
  }
  return results;
}
