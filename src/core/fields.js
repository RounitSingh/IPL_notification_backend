// Topics a fan can subscribe to. An empty subscription field list means "the whole team".
export const TEAM_FIELDS = [
  'name',
  'shortName',
  'city',
  'captain',
  'coach',
  'homeGround',
  'owner',
  'titles',
  'stats',
  'stats.matches',
  'stats.wins',
  'stats.losses',
  'stats.points',
  'stats.netRunRate',
];

export const CONTENT_TOPICS = ['squad', 'news', 'videos', 'matches'];

export const SUBSCRIBABLE_TOPICS = [...TEAM_FIELDS, ...CONTENT_TOPICS];
