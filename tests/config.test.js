// Fails if config.js ever holds a key that must not be published.
import { test, eq, ok } from './harness.js';
import { keyProblem } from '../js/keycheck.js';
import { SUPABASE_URL, SUPABASE_KEY } from '../config.js';

const fakeJwt = role => 'eyJhbGciOiJIUzI1NiJ9.' + btoa(JSON.stringify({ role })).replace(/=+$/, '') + '.sig';

test('config.js has no secret or service_role key', () => {
  eq(keyProblem(SUPABASE_KEY), '', 'config.js key');
});

test('config.js URL, if set, is a Supabase https address', () => {
  ok(!SUPABASE_URL || /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(SUPABASE_URL), 'SUPABASE_URL looks wrong: ' + SUPABASE_URL);
});

test('Key check refuses secret and service_role keys', () => {
  ok(keyProblem('sb_secret_abc123'), 'sb_secret_ key refused');
  ok(keyProblem(fakeJwt('service_role')), 'service_role key refused');
  eq(keyProblem(fakeJwt('anon')), '', 'old anon key allowed');
  eq(keyProblem('sb_publishable_abc123'), '', 'publishable key allowed');
  eq(keyProblem(''), '', 'blank allowed (practice mode)');
});
