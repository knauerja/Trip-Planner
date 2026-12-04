// Where trips are saved.
//
// The rest of the app only uses the functions exported here, so the storage can
// change without touching any screens:
//
//   createTrip(settings, docs?)        -> secret for the new trip
//   openTrip(secret, onData, onStatus) -> a function that stops listening
//   put(collection, id, data)          -> save one record
//   del(collection, id)                -> delete one record
//   tryPin(pin)                        -> 'ok' | 'wrong' | 'locked' | 'none'
//   setPin(newPin)                     -> turn the edit PIN on, change it, or off ('')
//
// openTrip reports the PIN situation with onStatus('pin', state), where state is
// 'none' (no PIN on this trip), 'ok' (this device has the right PIN), or
// 'missing' / 'wrong' / 'locked' (view only).
//
// Two kinds of storage:
//   "cloud"    the shared Supabase database (when config.js is filled in)
//   "practice" this browser only (when config.js is blank)
import { SUPABASE_URL, SUPABASE_KEY } from '../config.js?v=__VERSION__';
import { keyProblem } from './keycheck.js?v=__VERSION__';
import { changedFields, removedFields } from './savediff.js?v=__VERSION__';

export const COLLECTIONS = ['settings', 'expenses', 'payments', 'dinners', 'items',
  'travel', 'food', 'ideas', 'profiles'];

/** Does this look like a trip secret? */
export const isSecret = s => /^[A-Za-z0-9_-]{22,64}$/.test(String(s || ''));

export const configProblem = keyProblem(SUPABASE_KEY);
export const mode = SUPABASE_URL && SUPABASE_KEY && !configProblem ? 'cloud' : 'practice';

/** Turn a list of {c, i, d} records into the shape the screens use. */
function snapshot(records) {
  const out = { settings: null };
  for (const c of COLLECTIONS.slice(1)) out[c] = [];
  for (const { c, i, d } of records) {
    if (c === 'settings') out.settings = d;
    else if (out[c]) out[c].push({ ...d, id: i });
  }
  return out;
}

/** A friendly error, with a short code the screens can check (err.code). */
function fail(code) {
  const e = new Error(code);
  e.code = code;
  return e;
}

// =====================================================================
// Cloud: the shared Supabase database
// =====================================================================

const POLL_MS = 4000;   // how often to check for changes from other people
let cur = null;         // the open trip: { secret, version, docs: Map, onData, onStatus, timer, seq }

async function rpc(fn, args) {
  const headers = { 'Content-Type': 'application/json', apikey: SUPABASE_KEY };
  if (SUPABASE_KEY.startsWith('eyJ')) headers.Authorization = 'Bearer ' + SUPABASE_KEY; // older anon keys
  const res = await fetch(SUPABASE_URL.replace(/\/+$/, '') + '/rest/v1/rpc/' + fn, {
    method: 'POST', headers, body: JSON.stringify(args), cache: 'no-store', referrerPolicy: 'no-referrer',
  });
  if (!res.ok) {
    let msg = 'http_' + res.status;
    try { msg = (await res.json()).message || msg; } catch (e) {}
    throw fail(msg);
  }
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

/** Fields whose value changed between two versions of a record. */

/**
 * If the only change is one household added to or removed from a "who" or
 * "votes" list, describe it so the database can apply just that.
 */
function listToggle(collection, before, after, fields) {
  const field = { items: 'who', ideas: 'votes' }[collection];
  if (fields.length !== 1 || fields[0] !== field) return null;
  const was = Array.isArray(before[field]) ? before[field] : [];
  const now = Array.isArray(after[field]) ? after[field] : [];
  const added = now.filter(v => !was.includes(v)), removed = was.filter(v => !now.includes(v));
  if (added.length + removed.length !== 1) return null;
  return { field, value: added[0] || removed[0], add: added.length === 1 };
}

let canPatch = true; // false if the database hasn't been updated with patch_doc yet

/**
 * Save one record, sending as little as possible so people editing at the
 * same moment don't undo each other:
 *   - a new record is saved whole (put_doc)
 *   - a claim or +1 adds or removes one household (toggle_in_list)
 *   - anything else sends only the fields that changed (patch_doc)
 *   - if a field was taken out (or set to nothing), the whole record is saved
 *     instead (put_doc), since a partial save can only add or change fields,
 *     never remove one
 */
async function saveCloud(me, collection, id, before, data) {
  const base = { p_secret: me.secret, p_collection: collection, p_id: id, p_pin: me.pin || null };
  if (before && canPatch) {
    const fields = changedFields(before, data);
    if (!fields.length) return null;
    if (removedFields(before, data).length) return rpc('put_doc', { ...base, p_data: data });
    try {
      const t = listToggle(collection, before, data, fields);
      if (t) return await rpc('toggle_in_list', { ...base, p_field: t.field, p_value: t.value, p_add: t.add });
      return await rpc('patch_doc', { ...base, p_patch: Object.fromEntries(fields.map(k => [k, data[k]])) });
    } catch (e) {
      // Older database without the new functions: fall back to saving the whole record.
      if (!/patch_doc|toggle_in_list|PGRST202|http_404/.test(e.message)) throw e;
      canPatch = false;
    }
  }
  return rpc('put_doc', { ...base, p_data: data });
}

function emit() {
  if (!cur) return;
  cur.onData(snapshot([...cur.docs.entries()].map(([k, d]) => {
    const [c, i] = k.split('/');
    return { c, i, d };
  })));
}

async function poll() {
  const me = cur;
  if (!me) return;
  clearTimeout(me.timer);
  const seq = me.seq;
  try {
    const res = await rpc('get_trip', { p_secret: me.secret, p_since: me.version, p_pin: me.pin || null });
    if (me !== cur) return;
    if (res === null) { me.onStatus('missing'); return; }
    // A wrong saved PIN would count toward the lockout on every check, so drop it.
    if (res.pin === 'wrong' || res.pin === 'locked') me.pin = '';
    if (res.pin !== me.pinState) { me.pinState = res.pin; me.onStatus('pin', res.pin); }
    // Skip results that started before one of our own saves finished; they'd undo it on screen.
    if (!res.unchanged && seq === me.seq) {
      me.version = res.version;
      me.docs = new Map(res.docs.map(r => [r.c + '/' + r.i, r.d]));
      emit();
    }
    me.onStatus('ok');
  } catch (e) {
    if (me === cur) me.onStatus('stale');
  }
  if (me === cur) schedule(seq === me.seq ? POLL_MS : 0);
}

function schedule(ms) {
  if (!cur) return;
  clearTimeout(cur.timer);
  if (document.visibilityState === 'hidden') return; // resumes when the page is shown again
  cur.timer = setTimeout(poll, ms);
}

document.addEventListener('visibilitychange', () => {
  if (cur && document.visibilityState === 'visible') poll();
});

const cloud = {
  async createTrip(settings, docs = []) {
    const res = await rpc('create_trip', { p_settings: settings, p_docs: docs });
    if (!res || res.error) throw fail(res ? res.error : 'no_reply');
    return res.secret;
  },
  openTrip(secret, onData, onStatus, pin) {
    if (cur) clearTimeout(cur.timer);
    cur = { secret, version: 0, docs: new Map(), onData, onStatus, timer: 0, seq: 0, pin: pin || '', pinState: '' };
    poll();
    const mine = cur;
    return () => { if (cur === mine) { clearTimeout(cur.timer); cur = null; } };
  },
  async put(collection, id, data) {
    if (!cur) throw fail('no_trip');
    const me = cur;
    const docId = collection === 'settings' ? 'settings' : id;
    const key = collection + '/' + docId;
    const before = me.docs.get(key);
    // Show the change right away, then save it.
    me.seq++;
    me.docs.set(key, data);
    emit();
    try {
      const res = await saveCloud(me, collection, docId, before, data);
      if (res && res.error) throw fail(res.error);
    } catch (e) {
      me.version = 0; // reload everything from the database
      throw e;
    } finally {
      me.seq++;
      if (me === cur) poll();
    }
  },
  async tryPin(pin) {
    if (!cur) throw fail('no_trip');
    const me = cur;
    const res = await rpc('get_trip', { p_secret: me.secret, p_since: -1, p_pin: pin });
    if (!res) throw fail('not_found');
    if (res.pin === 'ok') { me.pin = pin; me.version = 0; poll(); }
    return res.pin;
  },
  async setPin(newPin) {
    if (!cur) throw fail('no_trip');
    const me = cur;
    const res = await rpc('set_pin', { p_secret: me.secret, p_current: me.pin || '', p_new: newPin || '' });
    if (!res || res.error) throw fail(res ? res.error : 'no_reply');
    me.pin = newPin || '';
    me.version = 0;
    poll();
  },
  async del(collection, id) {
    if (!cur) throw fail('no_trip');
    const me = cur;
    me.seq++;
    me.docs.delete(collection + '/' + id);
    emit();
    try {
      const res = await rpc('delete_doc', { p_secret: me.secret, p_collection: collection, p_id: id, p_pin: me.pin || null });
      if (res && res.error) throw fail(res.error);
    } catch (e) {
      me.version = 0;
      throw e;
    } finally {
      me.seq++;
      if (me === cur) poll();
    }
  },
};

// =====================================================================
// Practice mode: this browser only
// =====================================================================

const KEY = secret => 'tp:practice:' + secret;
let practiceCur = null; // { secret, onData }

function load(secret) {
  try { return JSON.parse(localStorage.getItem(KEY(secret)) || 'null'); } catch (e) { return null; }
}
function save(secret, trip) {
  localStorage.setItem(KEY(secret), JSON.stringify(trip));
}
function practiceRecords(trip) {
  const out = [{ c: 'settings', i: 'settings', d: trip.settings }];
  for (const c of COLLECTIONS.slice(1)) {
    for (const [i, d] of Object.entries(trip[c] || {})) out.push({ c, i, d });
  }
  return out;
}
function practiceChanged() {
  if (!practiceCur) return;
  const trip = load(practiceCur.secret);
  if (trip) practiceCur.onData(snapshot(practiceRecords(trip)));
}

// Another tab on this device changed the trip: show it here too.
window.addEventListener('storage', e => {
  if (practiceCur && e.key === KEY(practiceCur.secret)) practiceChanged();
});

/** 128 random bits, written as 22 URL-safe characters. */
function newSecret() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const practice = {
  async createTrip(settings, docs = []) {
    const secret = newSecret();
    const trip = { settings };
    for (const c of COLLECTIONS.slice(1)) trip[c] = {};
    for (const { c, i, d } of docs) if (trip[c]) trip[c][i] = d;
    save(secret, trip);
    return secret;
  },
  openTrip(secret, onData, onStatus) {
    practiceCur = { secret, onData };
    onStatus('pin', 'none');
    if (!load(secret)) { onStatus('missing'); return () => {}; }
    onStatus('ok');
    practiceChanged();
    return () => { if (practiceCur && practiceCur.secret === secret) practiceCur = null; };
  },
  async tryPin() { return 'none'; },
  async setPin() { throw fail('practice'); },
  async put(collection, id, data) {
    if (!practiceCur) throw fail('no_trip');
    const trip = load(practiceCur.secret);
    if (collection === 'settings') trip.settings = data;
    else (trip[collection] ||= {})[id] = data;
    save(practiceCur.secret, trip);
    practiceChanged();
  },
  async del(collection, id) {
    if (!practiceCur) throw fail('no_trip');
    const trip = load(practiceCur.secret);
    if (trip[collection]) delete trip[collection][id];
    save(practiceCur.secret, trip);
    practiceChanged();
  },
};

const impl = mode === 'cloud' ? cloud : practice;
export const createTrip = (settings, docs) => impl.createTrip(settings, docs);
export const openTrip = (secret, onData, onStatus, pin) => impl.openTrip(secret, onData, onStatus, pin);
export const tryPin = pin => impl.tryPin(pin);
export const setPin = newPin => impl.setPin(newPin);
export const put = (collection, id, data) => impl.put(collection, id, data);
export const del = (collection, id) => impl.del(collection, id);
