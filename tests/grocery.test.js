// Tests for js/grocery.js: does each grocery item land in a sensible section?
import { test, eq } from './harness.js';
import { guessSection, normalizeItem, SECTION_KEYS } from '../js/grocery.js';

const expect = (cases) => {
  const wrong = Object.entries(cases).filter(([item, want]) => guessSection(item) !== want)
    .map(([item, want]) => `${item}: got ${guessSection(item)}, expected ${want}`);
  eq(wrong, [], 'items in the wrong section');
};

test('The Isle of Palms grocery list sorts sensibly', () => {
  expect({
    'Coffee': 'pantry', 'La Croix': 'drinks', 'Popcorn': 'snacks', 'Variety of Chips': 'snacks',
    'Gatorade': 'drinks', 'Liquid IV': 'drinks', 'Sprite Zero': 'drinks', 'Watermelon': 'produce',
    "Reese's": 'snacks', 'Beer': 'alcohol', 'Seltzer': 'alcohol', 'Coffee Creamer': 'dairy',
    'Lunchmeat': 'deli', 'Veggies': 'produce', 'Yogurt': 'dairy', 'Eggs': 'dairy',
    'Cheese Slices': 'dairy', 'Butter': 'dairy', 'Sandwich Fixins': 'deli', 'Milk': 'dairy',
    'String Cheese': 'dairy', 'Fruit': 'produce', 'Chips': 'snacks', 'Pringles': 'snacks',
    'Pancakes': 'pantry', 'Cinnamon and/or Banana Muffins': 'bakery', 'Aldi Chocolate Chip Cookies': 'snacks',
    "Annie's Mac N Cheese": 'pantry', 'Fruit Bars': 'snacks', 'Fruit & Veggie Pouches': 'snacks',
    'Madegood Bars': 'snacks', 'Goldfish / Cheez-Its': 'snacks', 'Fig Bars': 'snacks', 'Yumi Bars': 'snacks',
    'Tortillas': 'bakery', 'Limes': 'produce',
  });
});

test('Plurals, capitals, accents and punctuation all work', () => {
  expect({
    'berries': 'produce', 'Strawberries': 'produce', 'TOMATOES': 'produce', 'peaches': 'produce',
    'cookies': 'snacks', 'pies': 'bakery', 'Rosé': 'alcohol', 'jalapeños': 'produce', 'M&Ms': 'snacks',
  });
});

test('Two-word names beat the words inside them', () => {
  expect({
    'peanut butter': 'pantry', 'ice cream': 'frozen', 'almond milk': 'dairy', 'bell peppers': 'produce',
    'hot dogs': 'meat', 'hot dog buns': 'bakery', 'seltzer water': 'drinks', 'paper towels': 'household',
    'cream cheese': 'dairy', 'trail mix': 'snacks', 'baby wipes': 'baby',
  });
});

test('Unknown things go to Other', () => {
  expect({ '🍄🍬🌿': 'other', 'Something unusual': 'other', '': 'other' });
});

test('Every guess is a real section', () => {
  for (const item of ['milk', 'zzz', 'red wine', 'sunscreen']) {
    eq(SECTION_KEYS.includes(guessSection(item)), true, item);
  }
});

test('Names are compared the same way however they are typed', () => {
  eq(normalizeItem('  Liquid IV '), normalizeItem('liquid iv'), 'spacing and capitals');
  eq(normalizeItem('Limes'), normalizeItem('lime'), 'plural');
});
