// Runs the tests from the command line: node tests/run.mjs
// GitHub runs this automatically on every change (see .github/workflows/tests.yml).
import { runAll } from './harness.js';
import './money.test.js';
import './config.test.js';
import './grocery.test.js';
import './packing.test.js';
import './plan.test.js';
import './recap.test.js';

const results = await runAll();
for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name}${r.pass ? '' : '\n      ' + r.error}`);
const failed = results.filter(r => !r.pass).length;
console.log(failed ? `\n${failed} of ${results.length} failed` : `\nAll ${results.length} passed`);
process.exit(failed ? 1 : 0);
