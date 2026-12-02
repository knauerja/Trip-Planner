// Guard against putting a secret key in the web page (see config.js).

/** Returns a problem description for keys that must never be published, or ''. */
export function keyProblem(key) {
  const k = String(key || '');
  if (!k) return '';
  if (/^sb_secret_/i.test(k)) return 'config.js has a SECRET key. Use the publishable key instead, and rotate the secret key in Supabase.';
  if (/^eyJ/.test(k)) {
    try {
      const b64 = k.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const role = JSON.parse(atob(b64)).role;
      if (role !== 'anon') return 'config.js has a service_role key. Use the publishable key instead, and rotate this key in Supabase.';
    } catch (e) { return 'config.js has a key that can\'t be read.'; }
  }
  return '';
}
