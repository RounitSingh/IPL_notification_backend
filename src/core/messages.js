// Plain-English notification text. The admin change log keeps its terse summaries (see notifier.js);
// these sentences are what fans read in toasts and their inbox.

const ROLE = { batter: 'batter', bowler: 'bowler', all_rounder: 'all-rounder', wicket_keeper: 'wicket-keeper' };

const has = (v) => v !== null && v !== undefined && v !== '';
const num = (v) => (has(v) ? Number(v) : 0);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const signed = (n) => (n > 0 ? `+${n.toFixed(3)}` : n.toFixed(3));
const quote = (s) => `“${s}”`;
const poss = (name) => (name.endsWith('s') ? `${name}'` : `${name}'s`); // Super Kings' / RCB's

/** IPL fixtures are shown in Indian time: "Sat 27 Mar, 7:30 pm IST". */
export const matchTime = (iso) => {
  if (!iso) return null;
  const d = new Date(iso);
  const date = d.toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short' });
  const time = d.toLocaleTimeString('en-US', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' });
  return `${date.replace(',', '')}, ${time} IST`;
};

/** One sentence per changed team field. */
const teamSentence = (team, { field, oldValue: was, newValue: now }) => {
  switch (field) {
    case 'captain':
      if (!has(now)) return `${was} is no longer captain of ${team}.`;
      return has(was) ? `${now} is the new captain of ${team}, taking over from ${was}.` : `${now} has been named captain of ${team}.`;
    case 'coach':
      if (!has(now)) return `${was} has stepped down as ${team} coach.`;
      return has(was) ? `${now} is the new head coach of ${team}, replacing ${was}.` : `${now} has been appointed head coach of ${team}.`;
    case 'owner':
      return has(now) ? `${team} have a new owner: ${now}.` : `${poss(team)} owner details were removed.`;
    case 'homeGround':
      return has(now) ? `${team} will now play their home games at ${now}.` : `${poss(team)} home ground is to be confirmed.`;
    case 'city':
      return has(now) ? `${team} are now based in ${now}.` : `${poss(team)} home city is to be confirmed.`;
    case 'name':
      return `${was} are now called ${now}.`;
    case 'shortName':
      return `${team} will now be shown as ${now} (previously ${was}).`;
    case 'titles': {
      const diff = num(now) - num(was);
      if (diff > 0) return `${team} are champions again! That's ${plural(num(now), 'IPL title')} now.`;
      return `${poss(team)} title count is now ${num(now)} (was ${num(was)}).`;
    }
    case 'titleYears':
      return Array.isArray(now) && now.length
        ? `${poss(team)} championship years are now ${now.join(', ')}.`
        : `${poss(team)} championship years were cleared.`;
    case 'logoUrl':
      return `${team} have a new logo.`;
    case 'primaryColor':
      return `${team} have updated their team colours.`;
    case 'stats.points': {
      const diff = num(now) - num(was);
      if (diff > 0) return `${team} gained ${plural(diff, 'point')} and now have ${plural(num(now), 'point')}.`;
      if (diff < 0) return `${team} dropped to ${plural(num(now), 'point')} (${diff}).`;
      return `${team} are on ${plural(num(now), 'point')}.`;
    }
    case 'stats.wins': {
      const diff = num(now) - num(was);
      return diff === 1
        ? `Another win for ${team}! That's ${plural(num(now), 'win')} this season.`
        : `${team} now have ${plural(num(now), 'win')} this season.`;
    }
    case 'stats.losses': {
      const diff = num(now) - num(was);
      return diff === 1
        ? `${team} lost a match and now have ${plural(num(now), 'defeat')} this season.`
        : `${team} now have ${plural(num(now), 'defeat')} this season.`;
    }
    case 'stats.matches':
      return `${team} have now played ${num(now)} ${num(now) === 1 ? 'match' : 'matches'}.`;
    case 'stats.netRunRate': {
      const better = num(now) > num(was);
      return `${poss(team)} net run rate ${better ? 'improved' : 'slipped'} to ${signed(num(now))} (was ${signed(num(was))}).`;
    }
    default:
      return `${team}: ${field} is now ${has(now) ? now : 'not set'}.`;
  }
};

/** Message for one user's slice of a team update, e.g. only their captain + points fields. */
export const teamChangeMessage = (teamName, changes) => changes.map((c) => teamSentence(teamName, c)).join(' ');

/** Message for a content change (squad, news, videos, matches) that fans should hear about. */
export const contentMessage = (event, lookup) => {
  const { entity, operation, before, after } = event;
  const row = after || before;
  const short = (id) => lookup.get(id)?.shortName ?? 'TBD';
  const team = lookup.get(event.teamId)?.shortName ?? lookup.get(event.teamId)?.name ?? 'Your team';

  if (entity === 'players') {
    const jersey = has(row.jersey_number) ? `, #${row.jersey_number}` : '';
    if (operation === 'insert') {
      const overseas = row.is_overseas ? 'overseas ' : '';
      return `${team} have added ${row.name} (${overseas}${ROLE[row.role] ?? row.role}${jersey}) to their ${row.season} squad.`;
    }
    if (operation === 'delete') return `${row.name} is no longer part of the ${team} squad.`;
    const bits = [];
    if (before.name !== after.name) bits.push(`is now listed as ${after.name}`);
    if (before.jersey_number !== after.jersey_number && has(after.jersey_number)) bits.push(`will wear #${after.jersey_number}`);
    if (before.role !== after.role) bits.push(`is now a${/^[aeiou]/.test(ROLE[after.role]) ? 'n' : ''} ${ROLE[after.role]}`);
    if (before.is_overseas !== after.is_overseas) bits.push(after.is_overseas ? 'is now an overseas player' : 'is no longer an overseas player');
    if (before.photo_url !== after.photo_url) bits.push('has a new player photo');
    const who = before.name !== after.name ? before.name : after.name;
    return bits.length
      ? `${team} squad update: ${who} ${bits.join(' and ')}.`
      : `${team} updated ${after.name}'s player profile.`;
  }

  if (entity === 'news') {
    const isNew = before?.status !== 'published';
    return isNew
      ? `${team} published a new story: ${quote(row.title)}${row.summary ? ` — ${row.summary}` : ''}`
      : `${team} updated the story ${quote(row.title)}.`;
  }

  if (entity === 'videos') {
    const isNew = before?.status !== 'published';
    const mins = has(row.duration_sec) ? ` (${Math.floor(row.duration_sec / 60)}:${String(row.duration_sec % 60).padStart(2, '0')})` : '';
    return isNew ? `New ${team} video: ${quote(row.title)}${mins}. Tap to watch.` : `${team} updated the video ${quote(row.title)}.`;
  }

  if (entity === 'matches') {
    const fixture = `${short(row.home_team_id)} v ${short(row.away_team_id)}`;
    const when = matchTime(row.starts_at);
    const at = row.venue ? ` at ${row.venue}` : '';
    if (operation === 'insert') return `Fixture confirmed: ${fixture}${when ? ` on ${when}` : ''}${at}.`;
    if (operation === 'delete') return `${fixture}${when ? ` on ${when}` : ''} has been called off.`;

    const scores = [
      has(after.home_score) && `${short(after.home_team_id)} ${after.home_score}`,
      has(after.away_score) && `${short(after.away_team_id)} ${after.away_score}`,
    ]
      .filter(Boolean)
      .join(' · ');
    if (has(after.result) && before.result !== after.result) {
      return `${fixture} result: ${after.result.replace(/\.$/, '')}${scores ? ` (${scores.replace(' · ', ', ')})` : ''}.`;
    }
    if (before.status !== after.status) {
      if (after.status === 'live') return `${fixture} is live now${at}! Follow along for score updates.`;
      if (after.status === 'completed') return `${fixture} has finished.${scores ? ` Final scores: ${scores}.` : ''}`;
      return `${fixture} is back to scheduled${when ? ` for ${when}` : ''}.`;
    }
    if (before.home_score !== after.home_score || before.away_score !== after.away_score) {
      return `Score update, ${fixture}: ${scores || 'scores cleared'}.`;
    }
    if (before.starts_at !== after.starts_at) return `${fixture} has been rescheduled to ${when ?? 'a date to be confirmed'}.`;
    if (before.venue !== after.venue) return `${fixture} has moved to ${after.venue ?? 'a venue to be confirmed'}.`;
    return `${fixture}: match details were updated.`;
  }
  return `${team} has an update.`;
};
