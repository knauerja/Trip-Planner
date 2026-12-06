// Tests for js/plan.js (dates poll, places shortlist, carpools) and for how
// js/savediff.js decides what to send when a record is saved.
import { test, eq, ok } from './harness.js';
import { tallyDates, rankDates, scorePlace, rankPlaces, travelFor, isRidingWith, ridersFor, groupTrips } from '../js/plan.js';
import { changedFields, removedFields } from '../js/savediff.js';

const ids = ['a', 'b', 'c', 'd'];

test('Dates poll: answers are tallied, and removed households are ignored', () => {
  const t = tallyDates({ votes: { a: 1, b: 0, c: -1, gone: 1 } }, ids);
  eq(t, { yes: ['a'], maybe: ['b'], no: ['c'], none: ['d'] }, 'tally');
});

test("Dates poll: fewest can'ts win, then most works, then most maybes, then earliest", () => {
  const opts = [
    { id: 'popular-but-one-cant', start: '2027-06-01', votes: { a: 1, b: 1, c: 1, d: -1 } },
    { id: 'no-cants', start: '2027-07-01', votes: { a: 1, b: 0 } },
    { id: 'no-cants-more-works', start: '2027-08-01', votes: { a: 1, b: 1 } },
    { id: 'tie-later', start: '2027-09-01', votes: { a: 1, b: 1 } },
  ];
  eq(rankDates(opts, ids).map(o => o.id), ['no-cants-more-works', 'tie-later', 'no-cants', 'popular-but-one-cant'], 'order');
});

test('Places: likes and dislikes are counted, removed households ignored', () => {
  eq(scorePlace({ votes: { a: 1, b: 1, c: -1, gone: 1 } }, ids), { up: 2, down: 1, ups: ['a', 'b'] }, 'score');
});

test('Places: booked first, then best liked, then oldest; no longer available last', () => {
  const ps = [
    { id: 'gone-but-loved', status: 'gone', createdAt: 1, votes: { a: 1, b: 1, c: 1 } },
    { id: 'meh', status: '', createdAt: 2, votes: { a: 1, b: -1 } },
    { id: 'liked', status: '', createdAt: 3, votes: { a: 1, b: 1 } },
    { id: 'booked', status: 'booked', createdAt: 4, votes: {} },
    { id: 'meh-newer', status: '', createdAt: 5, votes: {} },
  ];
  eq(rankPlaces(ps, ids).map(p => p.id), ['booked', 'liked', 'meh', 'meh-newer', 'gone-but-loved'], 'order');
});

const travel = [
  { id: 'a', mode: 'drive', from: 'Atlanta', arriveDate: '2027-06-14', arriveTime: '16:00', departDate: '2027-06-21', departTime: '10:00' },
  { id: 'b', mode: 'ride', rideWith: 'a', arriveDate: '2027-06-01' },   // its own old date is ignored
  { id: 'c', mode: 'ride', rideWith: 'b' },                             // riding with a rider: not allowed
  { id: 'd', mode: 'fly', arriveDate: '2027-06-15' },
];

test("Carpools: a rider takes the driver's leaving-from and times", () => {
  const b = travelFor('b', travel, ids);
  eq([b.from, b.arriveDate, b.arriveTime, b.departDate, b.departTime, b.via],
    ['Atlanta', '2027-06-14', '16:00', '2027-06-21', '10:00', 'drive'], 'rider');
  ok(isRidingWith('b', travel, ids), 'b is riding');
  eq(ridersFor('a', travel, ids), ['b'], 'riders of a');
});

test('Carpools: riding with a rider, yourself, or a removed household falls back to your own record', () => {
  ok(!isRidingWith('c', travel, ids), 'c rides with a rider');
  eq(ridersFor('b', travel, ids), [], 'nobody rides with a rider');
  const self = [{ id: 'a', mode: 'ride', rideWith: 'a' }];
  ok(!isRidingWith('a', self, ids), 'riding with yourself');
  const gone = [{ id: 'a', mode: 'ride', rideWith: 'zz' }, { id: 'zz', mode: 'drive', arriveDate: '2027-06-14' }];
  ok(!isRidingWith('a', gone, ids), 'riding with a removed household');
  eq(travelFor('d', travel, ids).arriveDate, '2027-06-15', 'non-riders unchanged');
});

test('Carpools: riding with someone who flies says so', () => {
  const t = [{ id: 'a', mode: 'fly', arriveDate: '2027-06-14' }, { id: 'b', mode: 'ride', rideWith: 'a' }];
  eq(travelFor('b', t, ids).via, 'fly', 'via');
});

test('Saving: a field that was taken out is noticed, so the whole record is saved', () => {
  const before = { meals: 'out', name: 'Trip', deciding: true };
  eq(changedFields(before, { meals: 'cook', name: 'Trip', deciding: true }), ['meals'], 'changed');
  eq(removedFields(before, { meals: 'cook', name: 'Trip', deciding: true }), [], 'nothing removed');
  eq(removedFields(before, { meals: 'out', name: 'Trip' }), ['deciding'], 'left out');
  eq(removedFields(before, { meals: undefined, name: 'Trip', deciding: true }), ['meals'], 'set to undefined');
  ok(changedFields(before, { meals: 'out', name: 'Trip' }).includes('deciding'), 'a removed field counts as changed');
});

test('My Trips: happening now, coming up (soonest first, undated last), and past (most recent first)', () => {
  const trips = [
    { name: 'Beach 2025', start: '2025-07-01', end: '2025-07-08' },
    { name: 'No dates yet' },
    { name: 'Cabin', start: '2027-02-10', end: '2027-02-12' },
    { name: 'Checking out today', start: '2026-12-01', end: '2026-12-06' },
    { name: 'NYC', start: '2026-12-20', end: '2026-12-23' },
    { name: 'San Diego', start: '2026-11-16', end: '2026-11-22' },
    { name: 'Day trip, no end', start: '2026-12-06' },
  ];
  const g = groupTrips(trips, '2026-12-06');
  eq(g.now.map(t => t.name), ['Checking out today', 'Day trip, no end'], 'now');
  eq(g.soon.map(t => t.name), ['NYC', 'Cabin', 'No dates yet'], 'coming up');
  eq(g.past.map(t => t.name), ['San Diego', 'Beach 2025'], 'past');
});
