// The deciding and getting-there rules: which date option wins, how places rank,
// and how a carpool rider's times follow the household they ride with.
//
// Plain functions with no screens, so they can be tested (tests/plan.test.js).
// "ids" is the list of household ids on the trip; answers from removed households
// are ignored.

/**
 * Who said what about one date option. votes: { householdId: 1 works | 0 maybe | -1 can't }.
 * Returns lists of household ids: { yes, maybe, no, none }.
 */
export function tallyDates(option, ids) {
  const v = option.votes || {}, ans = id => v[id];
  return {
    yes: ids.filter(id => ans(id) === 1),
    maybe: ids.filter(id => ans(id) === 0),
    no: ids.filter(id => ans(id) === -1),
    none: ids.filter(id => ans(id) == null),
  };
}

/** Date options, best first: fewest can'ts, then most works, then most maybes, then earliest. */
export function rankDates(options, ids) {
  return [...options].sort((a, b) => {
    const A = tallyDates(a, ids), B = tallyDates(b, ids);
    return A.no.length - B.no.length || B.yes.length - A.yes.length
      || B.maybe.length - A.maybe.length || String(a.start).localeCompare(String(b.start));
  });
}

/** Likes and dislikes for one place. votes: { householdId: 1 | -1 }. */
export function scorePlace(place, ids) {
  const v = Object.entries(place.votes || {}).filter(([id]) => ids.includes(id));
  return {
    up: v.filter(([, n]) => n > 0).length,
    down: v.filter(([, n]) => n < 0).length,
    ups: v.filter(([, n]) => n > 0).map(([id]) => id),
  };
}

/** Places, best first: booked, then likes minus dislikes, then oldest; no longer available last. */
export function rankPlaces(places, ids) {
  const group = x => x.status === 'booked' ? 0 : x.status === 'gone' ? 2 : 1;
  const net = x => { const s = scorePlace(x, ids); return s.up - s.down; };
  return [...places].sort((a, b) => group(a) - group(b) || net(b) - net(a) || (a.createdAt || 0) - (b.createdAt || 0));
}

/**
 * One household's travel, with carpools filled in. A record with mode 'ride' and
 * rideWith = another household takes that household's leaving-from and times, plus
 * via = how they're going ('drive' or 'fly'). One level only: riding with someone who
 * is riding too, or with a household that's gone, keeps the rider's own record.
 */
export function travelFor(id, travel, ids) {
  const own = x => travel.find(t => t.id === x) || { id: x };
  const a = own(id);
  if (a.mode === 'ride' && a.rideWith && a.rideWith !== id && ids.includes(a.rideWith)) {
    const d = own(a.rideWith);
    if (d.mode !== 'ride') return { ...a, from: d.from || '', arriveDate: d.arriveDate || '', arriveTime: d.arriveTime || '',
      departDate: d.departDate || '', departTime: d.departTime || '', via: d.mode || 'drive' };
  }
  return a;
}

/** Is this household riding along with someone (and it worked out)? */
export const isRidingWith = (id, travel, ids) => { const a = travelFor(id, travel, ids); return a.mode === 'ride' && !!a.via; };

/** The households riding with this one. */
export function ridersFor(id, travel, ids) {
  return ids.filter(x => { const a = travel.find(t => t.id === x) || {};
    return a.mode === 'ride' && a.rideWith === id && isRidingWith(x, travel, ids); });
}

/**
 * My Trips, sorted by the calendar. Dates are 'YYYY-MM-DD'.
 *   now:  happening today (checkout day counts)
 *   soon: coming up, soonest first; trips with no dates yet go last, in the order given
 *   past: over, most recent first
 * A trip with a start but no end is treated as a one-day trip.
 */
export function groupTrips(trips, today) {
  const now = [], soon = [], undated = [], past = [];
  for (const t of trips) {
    const start = t.start || '', end = t.end || start;
    if (!start) undated.push(t);
    else if (end < today) past.push(t);
    else if (start > today) soon.push(t);
    else now.push(t);
  }
  soon.sort((a, b) => a.start.localeCompare(b.start));
  past.sort((a, b) => (b.end || b.start).localeCompare(a.end || a.start));
  return { now, soon: [...soon, ...undated], past };
}
