#!/usr/bin/env python3
"""Checks that the live Supabase database keeps trips private.

Run it from the project folder after setting up Supabase:

    python3 tests/check_security.py

It acts like a stranger who has the public key (anyone can see it in the page)
but no trip link, and confirms they can't list, read or change anything.
It also checks the edit PIN. It creates one small test trip each time it runs;
nobody can see it without its link, so it's safe to ignore.
"""
import json
import pathlib
import re
import secrets
import sys
import threading
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
cfg = (ROOT / 'config.js').read_text()
URL = re.search(r"SUPABASE_URL\s*=\s*'([^']*)'", cfg).group(1).rstrip('/')
KEY = re.search(r"SUPABASE_KEY\s*=\s*'([^']*)'", cfg).group(1)
if not URL or not KEY:
    sys.exit('config.js is blank (practice mode). Fill it in first.')
if KEY.startswith('sb_secret_'):
    sys.exit('config.js has a SECRET key. Stop and replace it with the publishable key.')

passed = failed = 0


def call(method, path, body=None):
    """Returns (status code, parsed reply)."""
    headers = {'apikey': KEY, 'Content-Type': 'application/json'}
    if KEY.startswith('eyJ'):
        headers['Authorization'] = 'Bearer ' + KEY
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(URL + path, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            text = r.read().decode()
            return r.status, (json.loads(text) if text else None)
    except urllib.error.HTTPError as e:
        text = e.read().decode()
        try:
            return e.code, json.loads(text)
        except ValueError:
            return e.code, text


def rpc(fn, **args):
    return call('POST', '/rest/v1/rpc/' + fn, args)


def check(name, good, detail=''):
    global passed, failed
    if good:
        passed += 1
        print('PASS  ' + name)
    else:
        failed += 1
        print('FAIL  ' + name + ('\n      ' + str(detail)[:300] if detail else ''))


def blocked(status, reply):
    """A direct table request is blocked if it's refused, or returns no rows."""
    return status in (401, 403, 404) or (status == 200 and reply == [])


print('Checking ' + URL + '\n')

# 1. Strangers can't read or list the tables directly.
for table in ('trips', 'docs', 'trip_creations'):
    s, r = call('GET', '/rest/v1/%s?select=*&limit=5' % table)
    check('Can\'t list the %s table' % table, blocked(s, r), (s, r))

# 2. ...or write to them directly.
s, r = call('POST', '/rest/v1/trips', {'secret_hash': '\\x00'})
check('Can\'t add a trip directly', s in (401, 403, 404), (s, r))
s, r = call('PATCH', '/rest/v1/docs?collection=eq.settings', {'data': {}})
check('Can\'t change trip records directly', s in (401, 403, 404), (s, r))
s, r = call('DELETE', '/rest/v1/docs?collection=eq.settings')
check('Can\'t delete trip records directly', s in (401, 403, 404), (s, r))

# 3. Private helper functions aren't reachable.
s, r = rpc('trip_id', p_secret='x' * 22)
check('Private helper functions are hidden', s in (401, 403, 404), (s, r))

# 4. Guessing doesn't work.
s, r = rpc('get_trip', p_secret=secrets.token_urlsafe(16))
check('A made-up link finds nothing', s == 200 and r is None, (s, r))
s, r = rpc('get_trip', p_secret="' or 1=1 --")
check('A trick link finds nothing', s == 200 and r is None, (s, r))
s, r = rpc('put_doc', p_secret=secrets.token_urlsafe(16), p_collection='food', p_id='x', p_data={'item': 'x'})
check('Can\'t save into a made-up trip', s == 200 and r == {'error': 'not_found'}, (s, r))

# 5. A real trip works with its link, and only with its link.
settings = {'name': 'Security check (safe to ignore)', 'households': [{'id': 'h1', 'name': 'Test'}],
            'houseInfo': {'code': '1234'}, 'address': '1 Test St'}
s, r = rpc('create_trip', p_settings=settings)
secret = r.get('secret') if isinstance(r, dict) else None
check('Can start a trip', s == 200 and secret and re.fullmatch(r'[A-Za-z0-9_-]{22}', secret), (s, r))
if not secret:
    sys.exit('\nStopping: could not start a test trip.')
s, r = rpc('get_trip', p_secret=secret)
check('The real link opens the trip', s == 200 and r and r.get('docs'), (s, r))
wrong = secret[:-1] + ('A' if secret[-1] != 'A' else 'B')
s, r = rpc('get_trip', p_secret=wrong)
check('A link off by one character finds nothing', s == 200 and r is None, (s, r))
s, r = rpc('put_doc', p_secret=secret, p_collection='food', p_id='f1', p_data={'item': 'Bagels'})
check('Can save with the link', s == 200 and 'version' in (r or {}), (s, r))
s, r = rpc('put_doc', p_secret=secret, p_collection='hack', p_id='f1', p_data={'x': 1})
check('Unknown record types are refused', r == {'error': 'bad_input'}, (s, r))
s, r = rpc('put_doc', p_secret=secret, p_collection='food', p_id='f2', p_data={'x': 'y' * 30000})
check('Oversized records are refused', r == {'error': 'bad_input'}, (s, r))

# 6. Saving one field, and claims made at the same moment.
s, r = rpc('patch_doc', p_secret=secrets.token_urlsafe(16), p_collection='food', p_id='f1', p_patch={'item': 'x'})
check('Can\'t change a field in a made-up trip', r == {'error': 'not_found'}, (s, r))
s, r = rpc('put_doc', p_secret=secret, p_collection='food', p_id='f1', p_data={'item': 'Bagels', 'where': 'Store'})
s, r = rpc('patch_doc', p_secret=secret, p_collection='food', p_id='f1', p_patch={'where': 'Costco'})
s2, r2 = rpc('get_trip', p_secret=secret)
f1 = next((d['d'] for d in (r2 or {}).get('docs', []) if d['c'] == 'food' and d['i'] == 'f1'), {})
check('Changing one field keeps the others', 'version' in (r or {}) and f1 == {'item': 'Bagels', 'where': 'Costco'}, (r, f1))
s, r = rpc('patch_doc', p_secret=secret, p_collection='food', p_id='nope', p_patch={'item': 'x'})
check('Changing a deleted record says it\'s gone', r == {'error': 'gone'}, (s, r))
s, r = rpc('toggle_in_list', p_secret=secret, p_collection='food', p_id='f1', p_field='item', p_value='h1', p_add=True)
check('Claims only work on who/votes lists', r == {'error': 'bad_input'}, (s, r))
rpc('put_doc', p_secret=secret, p_collection='items', p_id='i1', p_data={'item': 'Cooler', 'who': [], 'got': False})
households = ['h%d' % n for n in range(6)]
threads = [threading.Thread(target=rpc, kwargs=dict(fn='toggle_in_list', p_secret=secret, p_collection='items',
           p_id='i1', p_field='who', p_value=h, p_add=True)) for h in households]
for t in threads: t.start()
for t in threads: t.join()
s, r = rpc('get_trip', p_secret=secret)
who = next((d['d'] for d in r['docs'] if d['c'] == 'items' and d['i'] == 'i1'), {}).get('who', [])
check('Six households claiming at the same moment all count', sorted(who) == households, who)
rpc('toggle_in_list', p_secret=secret, p_collection='items', p_id='i1', p_field='who', p_value='h3', p_add=False)
s, r = rpc('get_trip', p_secret=secret)
item = next((d['d'] for d in r['docs'] if d['c'] == 'items' and d['i'] == 'i1'), {})
check('"Never mind" removes just that household', item.get('who') == ['h0', 'h1', 'h2', 'h4', 'h5'] or sorted(item.get('who', [])) == ['h0', 'h1', 'h2', 'h4', 'h5'], item)

# 7. Edit PIN.
pin = '%06d' % secrets.randbelow(10**6)
s, r = rpc('set_pin', p_secret=secret, p_current='', p_new=pin)
check('Can turn on an edit PIN', r == {'ok': True}, (s, r))
s, r = rpc('put_doc', p_secret=secret, p_collection='food', p_id='f3', p_data={'item': 'x'})
check('Without the PIN, saving is refused', r == {'error': 'pin_missing'}, (s, r))
s, r = rpc('delete_doc', p_secret=secret, p_collection='food', p_id='f1')
check('Without the PIN, deleting is refused', r == {'error': 'pin_missing'}, (s, r))
s, r = rpc('patch_doc', p_secret=secret, p_collection='food', p_id='f1', p_patch={'item': 'x'})
check('Without the PIN, changing a field is refused', r == {'error': 'pin_missing'}, (s, r))
s, r = rpc('toggle_in_list', p_secret=secret, p_collection='items', p_id='i1', p_field='who', p_value='h9', p_add=True)
check('Without the PIN, claiming is refused', r == {'error': 'pin_missing'}, (s, r))
s, r = rpc('get_trip', p_secret=secret)
st = next((d['d'] for d in (r or {}).get('docs', []) if d['c'] == 'settings'), {})
check('Without the PIN, house info and address are hidden', 'houseInfo' not in st and 'address' not in st and st.get('name'), st)
s, r = rpc('get_trip', p_secret=secret, p_pin=pin)
st = next((d['d'] for d in (r or {}).get('docs', []) if d['c'] == 'settings'), {})
check('With the PIN, house info shows', st.get('houseInfo') == {'code': '1234'} and r.get('pin') == 'ok', r)
s, r = rpc('put_doc', p_secret=secret, p_collection='food', p_id='f3', p_data={'item': 'x'}, p_pin=pin)
check('With the PIN, saving works', 'version' in (r or {}), (s, r))
s, r = rpc('set_pin', p_secret=secret, p_current='', p_new='')
check('Can\'t remove the PIN without knowing it', r == {'error': 'pin_missing'}, (s, r))
for _ in range(5):
    rpc('put_doc', p_secret=secret, p_collection='food', p_id='f4', p_data={'item': 'x'}, p_pin='000000x')
s, r = rpc('put_doc', p_secret=secret, p_collection='food', p_id='f4', p_data={'item': 'x'}, p_pin=pin)
check('After 5 wrong PINs, even the right one waits 15 minutes', r == {'error': 'pin_locked'}, (s, r))

print('\n%s: %d passed, %d failed' % ('ALL GOOD' if not failed else 'PROBLEMS FOUND', passed, failed))
sys.exit(1 if failed else 0)
