// Grocery sections, and a built-in word list that puts each item in one automatically.
//
// No internet or AI involved: the guess is made on the phone from the words below.
// Anything it doesn't recognize goes to "Other". When someone moves an item to another
// section, the trip remembers that for next time (see "Grocery sections" in js/app.js).
//
// To teach it a word, add it to the right section below. Singular or plural both work.
// Use WORDS for single words and PHRASES for anything with a space in it.

/** Sections, in roughly the order you walk through a grocery store. */
export const SECTIONS = [
  ['produce', 'Produce'],
  ['bakery', 'Bakery & bread'],
  ['deli', 'Deli'],
  ['meat', 'Meat & seafood'],
  ['dairy', 'Dairy & eggs'],
  ['frozen', 'Frozen'],
  ['pantry', 'Pantry'],
  ['snacks', 'Snacks'],
  ['drinks', 'Drinks'],
  ['alcohol', 'Beer, wine & spirits'],
  ['household', 'Household'],
  ['baby', 'Baby & personal care'],
  ['other', 'Other'],
];
export const SECTION_KEYS = SECTIONS.map(s => s[0]);
export const sectionLabel = key => (SECTIONS.find(s => s[0] === key) || SECTIONS[SECTIONS.length - 1])[1];

const WORDS = {
  produce: `apple banana orange lime lemon grape strawberry blueberry raspberry blackberry berry
    watermelon cantaloupe melon pineapple mango peach pear plum cherry kiwi avocado tomato potato
    onion garlic ginger lettuce romaine spinach kale arugula greens cabbage carrot celery cucumber
    zucchini squash jalapeno broccoli cauliflower asparagus corn mushroom herb cilantro parsley
    basil mint scallion veggie vegetable fruit produce salad coleslaw`,
  bakery: `bread bagel bun roll tortilla pita naan muffin croissant donut doughnut baguette
    sourdough cake pie brioche`,
  deli: `deli lunchmeat salami pepperoni prosciutto hummus sandwich sub guacamole`,
  meat: `chicken beef steak burger pork bacon sausage brat bratwurst rib turkey ham shrimp
    salmon fish tilapia cod crab lobster scallop seafood meat`,
  dairy: `milk cream creamer butter cheese yogurt egg dairy`,
  frozen: `frozen ice popsicle waffle smoothie`,
  pantry: `pasta spaghetti noodle rice bean soup broth flour sugar salt pepper spice cinnamon
    oil vinegar ketchup mustard mayo mayonnaise relish sauce marinara jelly jam honey syrup
    pancake cereal oatmeal granola coffee tea seasoning condiment baking`,
  snacks: `chip pretzel popcorn cracker goldfish pringle dorito cookie oreo candy chocolate reese
    skittle gummy nut peanut almond cashew snack pouch jerky marshmallow salsa queso`,
  drinks: `water soda coke pepsi sprite juice lemonade gatorade powerade electrolyte kombucha
    mixer tonic`,
  alcohol: `beer wine rose prosecco champagne seltzer vodka tequila rum gin whiskey whisky
    bourbon liquor`,
  household: `towel napkin plate cup utensil fork spoon knife foil sponge detergent cleaner wipe
    charcoal lighter battery ziploc`,
  baby: `diaper formula sunscreen shampoo conditioner toothpaste toothbrush deodorant tylenol
    advil ibuprofen bandaid tampon razor lotion aloe`,
};
const PHRASES = {
  produce: ['sweet potato', 'red onion', 'bell pepper', 'green bean', 'green onion', 'salad kit', 'coleslaw mix'],
  bakery: ['hamburger bun', 'hot dog bun', 'english muffin'],
  deli: ['lunch meat', 'sliced turkey', 'sliced ham', 'rotisserie chicken', 'sandwich fixins'],
  meat: ['chicken breast', 'chicken thigh', 'ground beef', 'burger patty', 'pork chop', 'hot dog'],
  dairy: ['oat milk', 'almond milk', 'half and half', 'heavy cream', 'coffee creamer', 'cheese slices',
    'string cheese', 'cream cheese', 'sour cream', 'cottage cheese', 'shredded cheese', 'greek yogurt', 'whipped cream'],
  frozen: ['ice cream', 'frozen pizza', 'frozen fruit', 'frozen vegetables', 'tater tots', 'french fries', 'ice cream sandwich'],
  pantry: ['black beans', 'olive oil', 'bbq sauce', 'barbecue sauce', 'hot sauce', 'soy sauce', 'peanut butter',
    'maple syrup', 'pancake mix', 'k cups', 'taco seasoning', 'taco shells', 'mac and cheese', 'mac n cheese', 'cake mix'],
  snacks: ['tortilla chips', 'potato chips', 'cheez its', 'm and ms', 'trail mix', 'granola bar', 'fruit bar',
    'madegood bar', 'yumi bar', 'fig bar', 'kind bar', 'clif bar', 'protein bar', 'fruit snacks', 's mores', 'graham crackers'],
  drinks: ['sparkling water', 'la croix', 'seltzer water', 'diet coke', 'coke zero', 'sprite zero', 'ginger ale',
    'orange juice', 'apple juice', 'liquid iv', 'iced tea', 'club soda'],
  alcohol: ['red wine', 'white wine', 'hard seltzer', 'white claw', 'margarita mix'],
  household: ['paper towels', 'toilet paper', 'paper plates', 'plastic cups', 'solo cups', 'trash bags', 'garbage bags',
    'zip lock bags', 'aluminum foil', 'plastic wrap', 'dish soap', 'dishwasher pods', 'laundry detergent', 'bag of ice', 'ice bag'],
  baby: ['baby wipes', 'baby food', 'bug spray', 'band aids'],
};

/**
 * One word, made comparable no matter how it's written: lowercase, and singular and
 * plural land on the same thing ("berries" and "berry" -> "berri", "chips" -> "chip").
 */
function stem(w) {
  if (w.length < 3) return w;
  if (w.endsWith('ies')) return w.slice(0, -3) + 'i';
  if (/(oes|ches|shes|xes|sses)$/.test(w)) w = w.slice(0, -2);
  else if (w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us')) w = w.slice(0, -1);
  if (w.endsWith('ie')) return w.slice(0, -2) + 'i';
  if (w.endsWith('y') && w.length > 3) return w.slice(0, -1) + 'i';
  return w;
}
/** "Cheez-Its!" -> ["cheez", "it"]. "&" counts as "and". */
function words(text) {
  return String(text || '').toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')   // rosé -> rose, jalapeño -> jalapeno
    .replace(/&/g, ' and ')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim().split(' ').filter(Boolean).map(stem);
}
/** A grocery name made comparable, for remembering fixes: "  Liquid IV " -> "liquid iv". */
export const normalizeItem = text => words(text).join(' ');

const KNOWN = [];
for (const [section, list] of Object.entries(WORDS)) for (const w of list.trim().split(/\s+/)) KNOWN.push({ section, words: words(w) });
for (const [section, list] of Object.entries(PHRASES)) for (const p of list) KNOWN.push({ section, words: words(p) });

/**
 * Guess the section for a grocery item. Finds every known word or phrase in the name and
 * picks the one nearest the end, since that's usually what the thing is ("cheese slices",
 * "chocolate chip cookies"). If two end in the same place, the longer phrase wins
 * ("coffee creamer" beats "creamer").
 */
export function guessSection(name) {
  const w = words(name);
  let best = null;
  for (const k of KNOWN) {
    const n = k.words.length;
    for (let i = 0; i + n <= w.length; i++) {
      let hit = true;
      for (let j = 0; j < n; j++) if (w[i + j] !== k.words[j]) { hit = false; break; }
      if (!hit) continue;
      const end = i + n;
      if (!best || end > best.end || (end === best.end && n > best.n)) best = { end, n, section: k.section };
    }
  }
  return best ? best.section : 'other';
}

// ---------- Packing categories ----------
// The same kind of guess for things on the shared packing list, used when someone adds
// something in the welcome questions. It picks one of the three starting categories, and
// only if the trip still has that category (see guessPackGroup in js/app.js).
// To teach it a word, add it below. Anything it doesn't know goes to House items.
const PACK_WORDS = {
  fun: `speaker game card puzzle toy ball frisbee football volleyball cornhole kite float noodle
    surfboard paddleboard kayak snorkel bucket shovel sled ski snowboard bike tackle book
    magazine guitar ukulele uno jenga domino chess checkers dice bubbles chalk crayon sticker
    camera binoculars telescope projector karaoke tube raft scooter skateboard hammock`,
  kitchen: `cooler knife spice coffee tea kettle blender pan pot skillet grill tongs spatula
    thermos mug cup corkscrew foil ziploc tupperware container plate bowl utensil fork spoon
    apron griddle crockpot smoker charcoal propane salt pepper oil sugar creamer filter`,
  house: `charger cable cord battery flashlight lantern fan heater medicine bandaid sunscreen
    towel blanket pillow sheet umbrella chair tent wagon sunshade canopy detergent soap
    shampoo hairdryer iron broom vacuum crib highchair nightlight wipe diaper stroller hanger`,
};
// Anything with a space in it goes here.
const PACK_PHRASES = {
  fun: ['board game', 'card game', 'beach toy', 'lawn game', 'pool float', 'sand toy', 'yard game',
    'fishing rod', 'fishing gear', 'boogie board', 'water gun', 'coloring book'],
  kitchen: ['coffee maker', 'french press', 'cutting board', 'paper plate', 'plastic cup', 'solo cup',
    'wine opener', 'bottle opener', 'water bottle', 'oven mitt', 'cast iron', 'instant pot', 'k cup',
    'ziploc bag', 'zip lock bag', 'freezer bag'],
  house: ['first aid', 'first aid kit', 'phone charger', 'power strip', 'extension cord', 'paper towel',
    'toilet paper', 'trash bag', 'garbage bag', 'beach chair', 'beach umbrella', 'beach towel',
    'beach wagon', 'bug spray', 'pack n play', 'white noise machine', 'baby monitor', 'hand warmer',
    'laundry detergent', 'dish soap', 'car seat', 'hair dryer'],
};
const PACK_KNOWN = [];
for (const [group, list] of Object.entries(PACK_WORDS))
  for (const w of list.trim().split(/\s+/)) PACK_KNOWN.push({ group, words: [normalizeItem(w)] });
for (const [group, list] of Object.entries(PACK_PHRASES))
  for (const p of list) PACK_KNOWN.push({ group, words: normalizeItem(p).split(' ') });

/**
 * Guess which starting category a packing item belongs in: 'fun', 'kitchen' or 'house'.
 * Same rule as groceries: the known word or phrase nearest the end of the name wins, and
 * a longer phrase beats a shorter one ending in the same place. Unknown things: 'house'.
 */
export function guessPackGroup(name) {
  const w = normalizeItem(name).split(' ').filter(Boolean);
  let best = null;
  for (const k of PACK_KNOWN) {
    const n = k.words.length;
    for (let i = 0; i + n <= w.length; i++) {
      if (!k.words.every((x, j) => w[i + j] === x)) continue;
      const end = i + n;
      if (!best || end > best.end || (end === best.end && n > best.n)) best = { end, n, group: k.group };
    }
  }
  return best ? best.group : 'house';
}
