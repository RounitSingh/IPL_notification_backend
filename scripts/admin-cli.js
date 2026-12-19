// Plain SQL straight to Postgres, bypassing the API, to prove changes from any source are picked up.
//   npm run admin -- set MI captain "Hardik Pandya"
//   npm run admin -- set MI stats.points 16
//   npm run admin -- show MI
import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const COLUMNS = {
  name: 'name', shortName: 'short_name', city: 'city', captain: 'captain', coach: 'coach',
  homeGround: 'home_ground', venue: 'home_ground', owner: 'owner', titles: 'titles',
};
const STATS = ['matches', 'wins', 'losses', 'points', 'netRunRate'];

const usage = () => {
  console.log('Usage:\n  npm run admin -- set <TEAM> <field> <value>\n  npm run admin -- show <TEAM>');
  console.log(`Fields: ${Object.keys(COLUMNS).join(', ')}, ${STATS.map((s) => `stats.${s}`).join(', ')}`);
  process.exit(1);
};

const [cmd, short, field, ...rest] = process.argv.slice(2);
if (!cmd || !short) usage();

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  if (cmd === 'show') {
    const { rows } = await client.query('SELECT * FROM teams WHERE upper(short_name) = upper($1)', [short]);
    console.log(rows[0] ?? `No team ${short}`);
  } else if (cmd === 'set') {
    const value = rest.join(' ');
    if (!field || !value) usage();
    let result;
    if (field.startsWith('stats.')) {
      const key = field.slice(6);
      if (!STATS.includes(key)) usage();
      result = await client.query(
        `UPDATE teams SET stats = jsonb_set(stats, $1::text[], to_jsonb($2::numeric)), updated_at = now()
         WHERE upper(short_name) = upper($3) RETURNING name, stats`,
        [`{${key}}`, Number(value), short],
      );
    } else if (COLUMNS[field]) {
      const col = COLUMNS[field];
      const v = col === 'titles' ? Number(value) : value;
      result = await client.query(
        `UPDATE teams SET ${col} = $1, updated_at = now() WHERE upper(short_name) = upper($2) RETURNING name, ${col}`,
        [v, short],
      );
    } else usage();
    if (!result.rowCount) console.log(`No team ${short}`);
    else console.log('Updated via raw SQL (the trigger will notify subscribers):', result.rows[0]);
  } else usage();
} finally {
  await client.end();
}
