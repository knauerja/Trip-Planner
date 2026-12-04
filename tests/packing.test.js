// Tests for guessPackGroup in js/grocery.js: does each packing item land in a sensible category?
import { test, eq } from './harness.js';
import { guessPackGroup } from '../js/grocery.js';

const expect = (cases) => {
  const wrong = Object.entries(cases).filter(([item, want]) => guessPackGroup(item) !== want)
    .map(([item, want]) => `${item}: got ${guessPackGroup(item)}, expected ${want}`);
  eq(wrong, [], 'items in the wrong category');
};

test('Packing items land in a sensible category', () => {
  expect({
    'Bluetooth speaker': 'fun', 'Card games': 'fun', 'Board games': 'fun', 'Puzzle': 'fun', 'Beach toys': 'fun',
    'Boogie boards': 'fun', 'Sleds': 'fun', 'Cornhole': 'fun',
    'Cooler': 'kitchen', 'Sharp knife': 'kitchen', 'Coffee maker': 'kitchen', 'Ziploc bags': 'kitchen',
    'Cutting board': 'kitchen', 'Spices': 'kitchen', 'Paper plates': 'kitchen',
    'First aid kit': 'house', 'Phone chargers': 'house', 'Power strip': 'house', 'Trash bags': 'house',
    'Beach chairs': 'house', 'Beach umbrella': 'house', 'Paper towels': 'house', 'Pack n Play': 'house',
  });
});

test('Unknown packing items go to House items', () => {
  expect({ 'Sewing kit': 'house', 'Something unusual': 'house', '': 'house' });
});
