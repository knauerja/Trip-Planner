// Which fields of a record changed, for saving only what's needed (see saveCloud in
// js/store.js). Kept in its own file, with no browser parts, so it can be tested.

/** Fields whose value is different now, including fields that were taken out. */
export function changedFields(before, after) {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...keys].filter(k => JSON.stringify(after[k]) !== JSON.stringify(before[k]));
}
/** Fields that had a value before and have none now (left out, or set to undefined). */
export function removedFields(before, after) {
  return Object.keys(before).filter(k => before[k] !== undefined && after[k] === undefined);
}
