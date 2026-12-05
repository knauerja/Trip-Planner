// Money math for Trip Planner.
//
// Everything here is plain calculation: no screens, no database. That keeps it
// easy to test (see tests/money.test.js) and easy to reason about.
//
// Rules come from SPEC.md, "Money math (must match exactly)".

/** Anything smaller than half a cent counts as zero. */
export const HALF_CENT = 0.005;

/** Round to the cent. */
export const r2 = n => Math.round(n * 100) / 100;

/** Turn dollars into whole cents, and back. Used where exact splitting matters. */
const toCents = n => Math.round((Number(n) || 0) * 100);
const fromCents = c => c / 100;

/**
 * Work out balances and who should pay whom, for everything except the house.
 *
 * @param {string[]} ids        household ids, in display order
 * @param {object[]} expenses   { amount, paidBy, shares: {id: number}, house? }
 * @param {object[]} payments   { from, to, amount, house? }
 * @returns {{
 *   paid, share, sent, recv, bal,   // per household, in dollars
 *   pairs,                          // "Match purchases": [{from, to, amt}]
 *   fewest,                         // "Fewest payments": [{from, to, amt}]
 *   unsplit,                        // number of expenses left out (no shares or no payer)
 *   total                           // trip spending counted, in dollars
 * }}
 */
export function settle(ids, expenses, payments) {
  const zeros = () => Object.fromEntries(ids.map(i => [i, 0]));
  const paid = zeros(), share = zeros(), sent = zeros(), recv = zeros();
  // gross[a][b] = a's share of everything b paid for
  // pay[a][b]   = payments a sent b
  const gross = {}, pay = {};
  ids.forEach(a => { gross[a] = zeros(); pay[a] = zeros(); });

  let unsplit = 0, total = 0;
  for (const e of expenses || []) {
    if (e.house) continue; // the house has its own payment plan
    const amt = Number(e.amount) || 0, sh = e.shares || {};
    const totalShares = ids.reduce((s, i) => s + (Number(sh[i]) || 0), 0);
    if (totalShares <= 0 || !ids.includes(e.paidBy)) { unsplit++; continue; }
    total += amt;
    paid[e.paidBy] += amt;
    for (const i of ids) {
      const part = amt * (Number(sh[i]) || 0) / totalShares;
      share[i] += part;
      if (i !== e.paidBy) gross[i][e.paidBy] += part;
    }
  }

  for (const p of payments || []) {
    if (p.house) continue;
    const a = Number(p.amount) || 0;
    if (!ids.includes(p.from) || !ids.includes(p.to)) continue;
    sent[p.from] += a; recv[p.to] += a; pay[p.from][p.to] += a;
  }

  // Balance = paid for the group - their share + payments sent - payments received
  const bal = Object.fromEntries(ids.map(i => [i, paid[i] - share[i] + sent[i] - recv[i]]));

  // Match purchases: settle each pair of households on its own.
  const pairs = [];
  for (let x = 0; x < ids.length; x++) {
    for (let y = x + 1; y < ids.length; y++) {
      const a = ids[x], b = ids[y];
      const n = gross[a][b] - gross[b][a] - pay[a][b] + pay[b][a]; // a owes b
      if (n > HALF_CENT) pairs.push({ from: a, to: b, amt: r2(n) });
      else if (n < -HALF_CENT) pairs.push({ from: b, to: a, amt: r2(-n) });
    }
  }
  pairs.sort((p, q) => q.amt - p.amt);

  // Fewest payments: largest debtor pays largest creditor, repeat.
  const fewest = [];
  const deb = ids.filter(i => bal[i] < -HALF_CENT).map(i => ({ i, v: -bal[i] }));
  const cre = ids.filter(i => bal[i] > HALF_CENT).map(i => ({ i, v: bal[i] }));
  deb.sort((p, q) => q.v - p.v);
  cre.sort((p, q) => q.v - p.v);
  let d = 0, c = 0;
  while (d < deb.length && c < cre.length) {
    const m = Math.min(deb[d].v, cre[c].v);
    if (m > HALF_CENT) fewest.push({ from: deb[d].i, to: cre[c].i, amt: r2(m) });
    deb[d].v -= m; cre[c].v -= m;
    if (deb[d].v < HALF_CENT) d++;
    if (cre[c].v < HALF_CENT) c++;
  }

  return { paid, share, sent, recv, bal, pairs, fewest, unsplit, total };
}

/** Names for each installment, by how many there are. */
/**
 * One household's view of the expenses: every expense they paid for or have a part in,
 * with their part of each. paid and share match settle() (the house is left out of both,
 * as are expenses with no one picked), so the totals agree with Settle up.
 */
export function expensesFor(id, ids, expenses) {
  const rows = [];
  let paid = 0, share = 0;
  for (const e of expenses || []) {
    const amt = Number(e.amount) || 0, sh = e.shares || {};
    const totalShares = ids.reduce((s, i) => s + (Number(sh[i]) || 0), 0);
    const part = totalShares > 0 ? amt * (Number(sh[id]) || 0) / totalShares : 0;
    const payer = e.paidBy === id;
    if (!payer && part <= 0) continue;
    rows.push({ e, payer, part: r2(part) });
    if (e.house || totalShares <= 0 || !ids.includes(e.paidBy)) continue;
    if (payer) paid += amt;
    share += part;
  }
  return { rows, paid: r2(paid), share: r2(share) };
}

export const PART_NAMES = {
  1: ['Full amount'],
  2: ['First half', 'Second half'],
  3: ['First payment', 'Second payment', 'Third payment'],
};

/**
 * The house payment plan.
 *
 * Each household's share is split into equal installments (whole cents; the last
 * one takes the rounding remainder). House payments from a household to the person
 * who booked it count toward the earliest unpaid installment first.
 *
 * @param {string[]} ids
 * @param {object|null} house   the expense with house: true
 * @param {object[]} payments   all payments; only house payments to the booker count
 * @returns null when there is no house, otherwise
 *   { host, parts, dueDates, names, next, rows: [{ id, isHost, due, paid, rem,
 *     inst: [{ amt, owed }] }] }   (all amounts in dollars)
 *   next = index of the earliest installment someone still owes, or -1.
 */
export function houseCalc(ids, house, payments) {
  if (!house) return null;
  const host = house.paidBy, sh = house.shares || {};
  const totalShares = ids.reduce((s, i) => s + (Number(sh[i]) || 0), 0);
  const parts = [1, 2, 3].includes(Number(house.parts)) ? Number(house.parts) : 1;
  const dueDates = Array.isArray(house.dueDates) ? house.dueDates : [];
  const amountCents = toCents(house.amount);

  const rows = ids.map(id => {
    const isHost = id === host;
    const dueC = totalShares ? Math.round(amountCents * (Number(sh[id]) || 0) / totalShares) : 0;
    const paidC = isHost ? dueC : (payments || [])
      .filter(p => p.house && p.from === id && p.to === host)
      .reduce((s, p) => s + toCents(p.amount), 0);
    const eachC = Math.floor(dueC / parts);
    let left = paidC;
    const inst = [];
    for (let k = 0; k < parts; k++) {
      const amtC = k === parts - 1 ? dueC - eachC * (parts - 1) : eachC;
      const got = Math.min(amtC, Math.max(0, left));
      left -= got;
      inst.push({ amt: fromCents(amtC), owed: fromCents(amtC - got) });
    }
    return { id, isHost, due: fromCents(dueC), paid: fromCents(paidC), rem: fromCents(dueC - paidC), inst };
  });

  let next = -1;
  for (let k = 0; k < parts && next < 0; k++) {
    if (rows.some(r => !r.isHost && r.inst[k].owed > HALF_CENT)) next = k;
  }
  return { host, parts, dueDates, names: PART_NAMES[parts], next, rows };
}

/**
 * Clean a payment handle someone typed, then check it against a safe pattern.
 * Strips a leading @ or $ and a pasted full URL. Returns '' if it isn't safe.
 */
export function cleanHandle(kind, raw) {
  let v = String(raw || '').trim();
  const strip = {
    venmo: /^(https?:\/\/)?(www\.)?(account\.)?venmo\.com\/(u\/)?|^@/i,
    cashapp: /^(https?:\/\/)?(www\.)?cash\.app\/\$?|^\$/i,
    paypal: /^(https?:\/\/)?(www\.)?paypal\.me\/|^@/i,
  }[kind];
  if (!strip) return '';
  v = v.replace(strip, '').replace(/[/?#].*$/, '');
  return /^[A-Za-z0-9_-]{1,40}$/.test(v) ? v : '';
}

/**
 * Payment links with the amount filled in. Only built from handles that pass
 * cleanHandle(). Returns [{ kind, label, url }].
 */
export function payUrls(handles, amount, note) {
  const h = handles || {}, a = (Number(amount) || 0).toFixed(2);
  const n = encodeURIComponent(note || 'Trip');
  const out = [];
  const v = cleanHandle('venmo', h.venmo);
  if (v) out.push({ kind: 'venmo', label: 'Venmo', url: `https://venmo.com/${v}?txn=pay&amount=${a}&note=${n}` });
  const c = cleanHandle('cashapp', h.cashapp);
  if (c) out.push({ kind: 'cashapp', label: 'Cash App', url: `https://cash.app/$${c}/${a}` });
  const p = cleanHandle('paypal', h.paypal);
  if (p) out.push({ kind: 'paypal', label: 'PayPal', url: `https://paypal.me/${p}/${a}` });
  return out;
}
