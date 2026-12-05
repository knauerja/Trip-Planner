// Tests for js/money.js. The first three come straight from SPEC.md, "Test cases".
import { test, eq, ok } from './harness.js';
import { settle, houseCalc, cleanHandle, payUrls, expensesFor } from '../js/money.js';

const even = ids => Object.fromEntries(ids.map(i => [i, 1]));
const find = (list, from, to) => list.find(p => p.from === from && p.to === to);
const owes = (list, from, to) => (find(list, from, to) || { amt: 0 }).amt;

// ---------- SPEC.md test case 1 ----------
const FIVE = ['Marook', 'Adurel', 'Brory', 'Zelsey', 'Pim'];
const case1 = () => ({
  expenses: [
    { item: 'Airbnb', amount: 1000, paidBy: 'Marook', shares: even(FIVE) },
    { item: 'Rental car', amount: 455, paidBy: 'Adurel', shares: even(FIVE) },
  ],
  payments: [{ from: 'Adurel', to: 'Marook', amount: 109 }],
});

test('Case 1: Adurel and Marook are even with each other', () => {
  const { expenses, payments } = case1();
  const r = settle(FIVE, expenses, payments);
  ok(!find(r.pairs, 'Adurel', 'Marook'), 'Adurel should not owe Marook');
  ok(!find(r.pairs, 'Marook', 'Adurel'), 'Marook should not owe Adurel');
});

test('Case 1: each of the other three pays Marook $200 and Adurel $91', () => {
  const { expenses, payments } = case1();
  const r = settle(FIVE, expenses, payments);
  for (const h of ['Brory', 'Zelsey', 'Pim']) {
    eq(owes(r.pairs, h, 'Marook'), 200, `${h} pays Marook`);
    eq(owes(r.pairs, h, 'Adurel'), 91, `${h} pays Adurel`);
  }
  eq(r.pairs.length, 6, 'number of payments');
});

test('Case 1: same answer whatever order households are listed in', () => {
  const { expenses, payments } = case1();
  for (const order of [[...FIVE].reverse(), ['Brory', 'Adurel', 'Pim', 'Marook', 'Zelsey']]) {
    const r = settle(order, expenses, payments);
    ok(!find(r.pairs, 'Adurel', 'Marook') && !find(r.pairs, 'Marook', 'Adurel'), 'Adurel and Marook even');
    eq(owes(r.pairs, 'Pim', 'Marook'), 200, 'Pim pays Marook');
    eq(owes(r.pairs, 'Pim', 'Adurel'), 91, 'Pim pays Adurel');
  }
});

test('A payment reduces what the sender owes, never adds to it', () => {
  const ids = ['A', 'B'];
  const ex = [{ amount: 100, paidBy: 'B', shares: { A: 1, B: 1 } }]; // A owes B $50
  eq(owes(settle(ids, ex, [{ from: 'A', to: 'B', amount: 20 }]).pairs, 'A', 'B'), 30, 'A sent B $20');
  eq(owes(settle(['B', 'A'], ex, [{ from: 'A', to: 'B', amount: 20 }]).pairs, 'A', 'B'), 30, 'listed B first');
  eq(owes(settle(ids, ex, [{ from: 'B', to: 'A', amount: 20 }]).pairs, 'A', 'B'), 70, 'B sent A $20');
});

test('Case 1: balances add up to zero and match the formula', () => {
  const { expenses, payments } = case1();
  const r = settle(FIVE, expenses, payments);
  eq(r.bal.Marook, 1000 - 291 + 0 - 109, 'Marook balance');   // 600
  eq(r.bal.Adurel, 455 - 291 + 109 - 0, 'Adurel balance');    // 273
  eq(r.bal.Brory, -291, 'Brory balance');
  eq(FIVE.reduce((s, i) => s + r.bal[i], 0), 0, 'sum of balances');
  eq(r.total, 1455, 'trip spending (payments not counted)');
});

test('Case 1: Fewest payments settles everyone with the same totals', () => {
  const { expenses, payments } = case1();
  const r = settle(FIVE, expenses, payments);
  const net = Object.fromEntries(FIVE.map(i => [i, r.bal[i]]));
  for (const p of r.fewest) { net[p.from] += p.amt; net[p.to] -= p.amt; }
  for (const i of FIVE) eq(net[i], 0, `${i} after fewest payments`);
  ok(r.fewest.length <= 4, 'at most one fewer payment than households');
});

// ---------- SPEC.md test case 2 ----------
test('Case 2: zoo tickets with custom shares, Brory pays Adurel $31.00', () => {
  const { expenses, payments } = case1();
  expenses.push({ item: 'Zoo', amount: 210, paidBy: 'Brory',
    shares: { Zelsey: 3, Adurel: 2, Brory: 2, Marook: 0, Pim: 0 } });
  const r = settle(FIVE, expenses, payments);
  eq(owes(r.pairs, 'Brory', 'Adurel'), 31, 'Brory pays Adurel');
  eq(owes(r.pairs, 'Zelsey', 'Brory'), 90, 'Zelsey pays Brory for 3 zoo shares');
  eq(owes(r.pairs, 'Pim', 'Brory'), 0, 'Pim sat out the zoo');
});

// ---------- SPEC.md test case 3 ----------
const SIX = ['Ellen & Jason', 'Banjo', 'Zac & Kara', 'Lu', 'Mo', 'Ri'];
const rental = () => ({ item: 'House', amount: 14714.71, paidBy: 'Ellen & Jason',
  shares: even(SIX), house: true, parts: 2, dueDates: ['2027-02-01', '2027-05-01'] });

test('Case 3: house halves are $1,226.22 and $1,226.23', () => {
  const H = houseCalc(SIX, rental(), []);
  const banjo = H.rows.find(r => r.id === 'Banjo');
  eq(banjo.inst[0].amt, 1226.22, 'first half');
  eq(banjo.inst[1].amt, 1226.23, 'second half');
  eq(H.next, 0, 'first half is next due');
  ok(H.rows.find(r => r.id === 'Ellen & Jason').isHost, 'booker shows as host');
  eq(H.rows.find(r => r.id === 'Ellen & Jason').inst[0].owed, 0, 'booker shows as paid');
});

test('Case 3: $1,226.22 from Banjo marks Banjo\'s first half paid', () => {
  const pay = [{ from: 'Banjo', to: 'Ellen & Jason', amount: 1226.22, house: true }];
  const banjo = houseCalc(SIX, rental(), pay).rows.find(r => r.id === 'Banjo');
  eq(banjo.inst[0].owed, 0, 'first half owed');
  eq(banjo.inst[1].owed, 1226.23, 'second half owed');
});

test('House payments fill the earliest unpaid installment first', () => {
  const pay = [{ from: 'Lu', to: 'Ellen & Jason', amount: 1500, house: true }];
  const lu = houseCalc(SIX, rental(), pay).rows.find(r => r.id === 'Lu');
  eq(lu.inst[0].owed, 0, 'first half');
  eq(lu.inst[1].owed, 952.45, 'second half'); // 1226.23 - 273.78
});

test('House is left out of Who owes who', () => {
  const pay = [{ from: 'Banjo', to: 'Ellen & Jason', amount: 1226.22, house: true }];
  const r = settle(SIX, [rental()], pay);
  eq(r.pairs.length, 0, 'no settle-up lines');
  eq(r.total, 0, 'trip spending');
  for (const i of SIX) eq(r.bal[i], 0, `${i} balance`);
});

test('Three installments: last one takes the rounding remainder', () => {
  const h = { ...rental(), amount: 100, shares: { 'Ellen & Jason': 1, Banjo: 1 }, parts: 3 };
  const banjo = houseCalc(SIX, h, []).rows.find(r => r.id === 'Banjo');
  eq(banjo.inst.map(i => i.amt), [16.66, 16.66, 16.68], 'installments');
});

// ---------- Other rules from SPEC.md ----------
test('Expenses with zero total shares are left out and flagged', () => {
  const r = settle(FIVE, [
    { amount: 50, paidBy: 'Marook', shares: { Marook: 0 } },
    { amount: 50, paidBy: 'Nobody', shares: even(FIVE) },
  ], []);
  eq(r.unsplit, 2, 'flagged expenses');
  eq(r.pairs.length, 0, 'nothing owed');
});

test('Amounts under half a cent are ignored', () => {
  const r = settle(['A', 'B', 'C'], [{ amount: 0.01, paidBy: 'A', shares: even(['A', 'B', 'C']) }], []);
  eq(r.pairs.length, 0, 'a third of a cent is not owed');
});

test('Payment handles: strips @, $ and pasted links', () => {
  eq(cleanHandle('venmo', '@Zac-K'), 'Zac-K', 'venmo @');
  eq(cleanHandle('venmo', 'https://venmo.com/u/Zac_K'), 'Zac_K', 'venmo link');
  eq(cleanHandle('cashapp', '$kara22'), 'kara22', 'cashtag');
  eq(cleanHandle('cashapp', 'https://cash.app/$kara22'), 'kara22', 'cash.app link');
  eq(cleanHandle('paypal', 'paypal.me/banjo'), 'banjo', 'paypal.me');
});

test('Payment handles: anything unsafe is refused', () => {
  eq(cleanHandle('venmo', 'zac"><script>'), '', 'html');
  eq(cleanHandle('venmo', 'javascript:alert(1)'), '', 'javascript');
  eq(cleanHandle('paypal', 'two words'), '', 'spaces');
  eq(payUrls({ venmo: 'bad name!' }, 10), [], 'no link built');
});

test('Payment links have the amount filled in', () => {
  const u = payUrls({ venmo: '@zac', cashapp: '$kara', paypal: 'banjo' }, 31, 'Beach trip');
  eq(u.map(x => x.url), [
    'https://venmo.com/zac?txn=pay&amount=31.00&note=Beach%20trip',
    'https://cash.app/$kara/31.00',
    'https://paypal.me/banjo/31.00',
  ], 'links');
});

// ---------- One household's expenses (Expenses screen, "Show by household") ----------
test("By household: each one's paid and share match Settle up, and their list is right", () => {
  const ids = ['A', 'B', 'C'];
  const expenses = [
    { id: 'zoo', amount: 90, paidBy: 'A', shares: { A: 2, B: 1, C: 0 } },
    { id: 'pizza', amount: 60, paidBy: 'B', shares: even(ids) },
    { id: 'kayak', amount: 40, paidBy: 'C', shares: { C: 1 } },      // only C's own
    { id: 'house', amount: 3000, paidBy: 'A', house: true, shares: even(ids) },
    { id: 'nobody', amount: 25, paidBy: 'B', shares: {} },          // no one picked
  ];
  const k = settle(ids, expenses, []);
  for (const id of ids) {
    const v = expensesFor(id, ids, expenses);
    eq([v.paid, v.share], [Math.round(k.paid[id] * 100) / 100, Math.round(k.share[id] * 100) / 100], id + ' totals');
  }
  const a = expensesFor('A', ids, expenses);
  eq(a.rows.map(r => [r.e.id, r.payer, r.part]), [['zoo', true, 60], ['pizza', false, 20], ['house', true, 1000]], "A's list");
  const b = expensesFor('B', ids, expenses);
  eq(b.rows.map(r => r.e.id), ['zoo', 'pizza', 'house', 'nobody'], "B's list includes what they paid, even with no one picked");
  eq(expensesFor('C', ids, expenses).rows.map(r => r.e.id), ['pizza', 'kayak', 'house'], "C isn't in on the zoo");
});
