// Tests for js/recap.js: the trip recap shown on Home after the trip.
import { test, eq } from './harness.js';
import { tripRecap } from '../js/recap.js';

const days = ['2027-06-05', '2027-06-06', '2027-06-07', '2027-06-08'];
const ids = ['a', 'b', 'c'];

test('Recap: dinners that were planned, in order, skipping empty nights and checkout day', () => {
  const r = tripRecap({ days, ids, mealsOut: false, ideas: [], dinners: [
    { id: '2027-06-07', dinner: 'Tacos', chef: 'b' },
    { id: '2027-06-05', dinner: 'Shrimp boil', chef: 'a' },
    { id: '2027-06-06' },                                   // nothing filled in
    { id: '2027-06-08', dinner: 'Leftovers', chef: 'c' },   // checkout day
  ] });
  eq(r.nights, 3, 'nights');
  eq(r.meals, [
    { day: '2027-06-05', out: false, title: 'Shrimp boil', by: 'a' },
    { day: '2027-06-07', out: false, title: 'Tacos', by: 'b' },
  ], 'meals');
});

test('Recap: dinners out list the restaurant, following the night or the trip setting', () => {
  const r = tripRecap({ days, ids, mealsOut: true, ideas: [], dinners: [
    { id: '2027-06-05', place: "Poe's Tavern" },            // out, from the trip setting
    { id: '2027-06-06', out: false, dinner: 'Pasta', chef: 'c' },  // this night cooked in
    { id: '2027-06-07', out: true },                        // out, but no restaurant picked
  ] });
  eq(r.meals, [
    { day: '2027-06-05', out: true, title: "Poe's Tavern" },
    { day: '2027-06-06', out: false, title: 'Pasta', by: 'c' },
  ], 'meals');
});

test('Recap: plans on trip days in order; the favorite idea counts only current households', () => {
  const r = tripRecap({ days, ids, mealsOut: false, dinners: [], ideas: [
    { title: 'Kayaking', day: '2027-06-06', time: '14:00', votes: ['a', 'b'], createdAt: 2 },
    { title: 'Breakfast walk', day: '2027-06-06', time: '08:00', votes: ['c'], createdAt: 3 },
    { title: 'Fireworks', day: '2027-06-05', votes: ['a', 'b'], createdAt: 1 },
    { title: 'Not this trip', day: '2026-01-01' },
    { title: 'Mini golf', votes: ['a', 'gone', 'old', 'x'], createdAt: 0 },  // only 1 real vote
  ] });
  eq(r.plans.map(p => p.title), ['Fireworks', 'Breakfast walk', 'Kayaking'], 'plans');
  eq(r.favorite, { title: 'Fireworks', votes: 2 }, 'tie goes to the earliest suggested');
});

test('Recap: an empty trip has nothing to show and no favorite', () => {
  eq(tripRecap({ days: [], ids, mealsOut: false, dinners: [], ideas: [{ title: 'x', votes: [] }] }),
    { nights: 0, meals: [], plans: [], favorite: null, days: [] }, 'empty');
});

test('Recap: day by day lists each day once, with its plans in time order and its dinner', () => {
  const r = tripRecap({ days, ids, mealsOut: false,
    dinners: [{ id: '2027-06-05', dinner: 'Pizza', chef: 'a' }, { id: '2027-06-07', dinner: 'Tacos', chef: 'b' }],
    ideas: [
      { title: 'Kayaking', day: '2027-06-05', time: '14:00' },
      { title: 'Beach', day: '2027-06-05', time: '09:00' },
      { title: 'Check out', day: '2027-06-08' },
    ] });
  eq(r.days, [
    { day: '2027-06-05', plans: [{ time: '09:00', title: 'Beach' }, { time: '14:00', title: 'Kayaking' }],
      meal: { day: '2027-06-05', out: false, title: 'Pizza', by: 'a' } },
    { day: '2027-06-07', plans: [], meal: { day: '2027-06-07', out: false, title: 'Tacos', by: 'b' } },
    { day: '2027-06-08', plans: [{ time: '', title: 'Check out' }], meal: null },
  ], 'days');
});
