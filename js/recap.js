// The trip recap shown on Home after the trip: what the group ate, did and liked.
// Pure functions with no page code, so they can be tested (tests/recap.test.js).

/**
 * days:     the trip's dates, 'YYYY-MM-DD', check-in through checkout
 * dinners:  dinner records, id = the date
 * ideas:    ideas and plans (plans have a day), each with optional votes: [household ids]
 * mealsOut: true when the trip's setting is "Mostly eating out"
 * ids:      the trip's current household ids (votes from removed households don't count)
 */
export function tripRecap({ days, dinners, ideas, mealsOut, ids }) {
  const inTrip = new Set(days);
  const byDay = new Map(dinners.map(d => [d.id, d]));
  // Dinner nights are every day but checkout day. Only nights with something filled in count.
  const meals = [];
  for (const day of days.slice(0, -1)) {
    const r = byDay.get(day) || {};
    const out = r.out != null ? !!r.out : !!mealsOut;
    if (out ? r.place : (r.dinner || r.chef)) {
      meals.push(out ? { day, out: true, title: r.place } : { day, out: false, title: r.dinner || '', by: r.chef || '' });
    }
  }
  const plans = ideas.filter(x => x.day && inTrip.has(x.day) && x.title)
    .sort((a, b) => a.day.localeCompare(b.day) || String(a.time || '99').localeCompare(String(b.time || '99')))
    .map(x => ({ day: x.day, time: x.time || '', title: x.title }));
  // The group's favorite idea: most votes, scheduled or not. Ties go to the earliest suggested.
  const votes = x => (Array.isArray(x.votes) ? x.votes : []).filter(v => ids.includes(v)).length;
  let favorite = null;
  for (const x of ideas) {
    const n = votes(x);
    if (n > 0 && x.title && (!favorite || n > favorite.votes ||
        (n === favorite.votes && (x.createdAt || 0) < favorite.createdAt))) {
      favorite = { title: x.title, votes: n, createdAt: x.createdAt || 0 };
    }
  }
  if (favorite) delete favorite.createdAt;
  // Day by day: each day listed once, with its plans (in time order) and its dinner.
  // Days with nothing on them are left out.
  const byDate = days.map(day => ({ day, plans: plans.filter(p => p.day === day).map(({ time, title }) => ({ time, title })),
    meal: meals.find(m => m.day === day) || null })).filter(d => d.plans.length || d.meal);
  return { nights: Math.max(days.length - 1, 0), meals, plans, favorite, days: byDate };
}
