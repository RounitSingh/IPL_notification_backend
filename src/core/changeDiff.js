// Turns an outbox row into the list of changed subscribable fields.
// Rows arrive as to_jsonb(OLD/NEW), so keys are column names; this map gives the API names.
const TEAM_COLUMNS = {
  name: 'name',
  short_name: 'shortName',
  city: 'city',
  captain: 'captain',
  coach: 'coach',
  home_ground: 'homeGround',
  owner: 'owner',
  titles: 'titles',
  title_years: 'titleYears',
  logo_url: 'logoUrl',
  primary_color: 'primaryColor',
};

const STAT_KEYS = ['matches', 'wins', 'losses', 'points', 'netRunRate'];

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Changed team fields as [{ field, oldValue, newValue }], walking into stats JSONB (stats.points). */
export const diffTeam = (before, after) => {
  if (!before || !after) return [];
  const changes = [];
  for (const [column, field] of Object.entries(TEAM_COLUMNS)) {
    if (!same(before[column], after[column])) {
      changes.push({ field, oldValue: before[column] ?? null, newValue: after[column] ?? null });
    }
  }
  const oldStats = before.stats || {};
  const newStats = after.stats || {};
  for (const key of STAT_KEYS) {
    if (!same(oldStats[key], newStats[key])) {
      changes.push({ field: `stats.${key}`, oldValue: oldStats[key] ?? null, newValue: newStats[key] ?? null });
    }
  }
  return changes;
};

/** A subscription matches a changed field when it follows everything, the field itself, or a parent (stats ⊃ stats.points). */
export const fieldMatches = (subscribed, changed) => changed === subscribed || changed.startsWith(`${subscribed}.`);

export const filterForSubscription = (subscriptionFields, changes) => {
  if (!subscriptionFields || subscriptionFields.length === 0) return changes;
  return changes.filter((c) => subscriptionFields.some((f) => fieldMatches(f, c.field)));
};
