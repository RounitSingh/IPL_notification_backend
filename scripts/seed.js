// Creates (or promotes) the admin user and the 10 IPL teams. Safe to re-run.
import bcrypt from 'bcryptjs';
import { db, pool } from '../src/db/client.js';
import { count, eq } from 'drizzle-orm';
import { matches, news, players, teams, users, videos } from '../src/db/schema.js';

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@ipl.local').toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin12345';
const ADMIN_NAME = process.env.ADMIN_NAME || 'IPL Admin';

const TEAMS = [
  { name: 'Chennai Super Kings', shortName: 'CSK', city: 'Chennai', homeGround: 'M. A. Chidambaram Stadium', owner: 'Chennai Super Kings Cricket Ltd', captain: 'Ruturaj Gaikwad', coach: 'Stephen Fleming', titleYears: [2010, 2011, 2018, 2021, 2023], primaryColor: '#FDB913' },
  { name: 'Mumbai Indians', shortName: 'MI', city: 'Mumbai', homeGround: 'Wankhede Stadium', owner: 'Indiawin Sports (Reliance Industries)', captain: 'Hardik Pandya', coach: 'Mahela Jayawardene', titleYears: [2013, 2015, 2017, 2019, 2020], primaryColor: '#004BA0' },
  { name: 'Royal Challengers Bengaluru', shortName: 'RCB', city: 'Bengaluru', homeGround: 'M. Chinnaswamy Stadium', owner: 'United Spirits', captain: 'Rajat Patidar', coach: 'Andy Flower', titleYears: [2025], primaryColor: '#EC1C24' },
  { name: 'Kolkata Knight Riders', shortName: 'KKR', city: 'Kolkata', homeGround: 'Eden Gardens', owner: 'Knight Riders Group', captain: 'Ajinkya Rahane', coach: 'Chandrakant Pandit', titleYears: [2012, 2014, 2024], primaryColor: '#3A225D' },
  { name: 'Sunrisers Hyderabad', shortName: 'SRH', city: 'Hyderabad', homeGround: 'Rajiv Gandhi International Stadium', owner: 'Sun TV Network', captain: 'Pat Cummins', coach: 'Daniel Vettori', titleYears: [2016], primaryColor: '#FF822A' },
  { name: 'Rajasthan Royals', shortName: 'RR', city: 'Jaipur', homeGround: 'Sawai Mansingh Stadium', owner: 'Royal Sports Group', captain: 'Sanju Samson', coach: 'Rahul Dravid', titleYears: [2008], primaryColor: '#EA1A85' },
  { name: 'Delhi Capitals', shortName: 'DC', city: 'Delhi', homeGround: 'Arun Jaitley Stadium', owner: 'GMR Group and JSW Group', captain: 'Axar Patel', coach: 'Hemang Badani', titleYears: [], primaryColor: '#17479E' },
  { name: 'Punjab Kings', shortName: 'PBKS', city: 'Mullanpur', homeGround: 'Maharaja Yadavindra Singh Stadium', owner: 'KPH Dream Cricket', captain: 'Shreyas Iyer', coach: 'Ricky Ponting', titleYears: [], primaryColor: '#DD1F2D' },
  { name: 'Gujarat Titans', shortName: 'GT', city: 'Ahmedabad', homeGround: 'Narendra Modi Stadium', owner: 'Torrent Group', captain: 'Shubman Gill', coach: 'Ashish Nehra', titleYears: [2022], primaryColor: '#1B2133' },
  { name: 'Lucknow Super Giants', shortName: 'LSG', city: 'Lucknow', homeGround: 'Ekana Cricket Stadium', owner: 'RPSG Group', captain: 'Rishabh Pant', coach: 'Justin Langer', titleYears: [], primaryColor: '#0057E2' },
];

const main = async () => {
  const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 10);
  await db
    .insert(users)
    .values({ name: ADMIN_NAME, email: ADMIN_EMAIL, passwordHash, role: 'admin' })
    .onConflictDoUpdate({ target: users.email, set: { role: 'admin' } });
  console.log(`Admin ready: ${ADMIN_EMAIL}${process.env.ADMIN_PASSWORD ? '' : ` / ${ADMIN_PASSWORD} (default, dev only)`}`);

  const inserted = await db
    .insert(teams)
    .values(TEAMS.map((t) => ({ ...t, titles: t.titleYears.length })))
    .onConflictDoNothing({ target: teams.shortName })
    .returning({ shortName: teams.shortName });
  console.log(`Teams inserted: ${inserted.length} (${TEAMS.length - inserted.length} already present)`);

  await seedContent();
};

// ---------------------------------------------------------------------------
// Sample squad, news, videos and fixtures so every team page has content.
// Only added for teams that have no players yet.
// ---------------------------------------------------------------------------
const SEASON = 2027;
const SQUAD_TEMPLATE = [
  ['batter', 7], ['batter', 18], ['batter', 45],
  ['all_rounder', 33, true], ['all_rounder', 8],
  ['wicket_keeper', 77],
  ['bowler', 15], ['bowler', 90, true], ['bowler', 24],
];
const ROLE_NAME = { batter: 'Batter', all_rounder: 'All-rounder', wicket_keeper: 'Wicket-keeper', bowler: 'Bowler' };
const daysAgo = (d) => new Date(Date.now() - d * 86_400_000);

const seedContent = async () => {
  const [admin] = await db.select().from(users).where(eq(users.email, ADMIN_EMAIL));
  const allTeams = await db.select().from(teams);
  const byShort = Object.fromEntries(allTeams.map((t) => [t.shortName, t]));
  let seeded = 0;

  for (const team of allTeams) {
    const [{ n }] = await db.select({ n: count() }).from(players).where(eq(players.teamId, team.id));
    if (n > 0) continue;
    seeded++;

    await db.insert(players).values(
      SQUAD_TEMPLATE.map(([role, jersey, overseas], i) => ({
        teamId: team.id,
        season: SEASON,
        name: i === 0 && team.captain ? team.captain : `Sample ${ROLE_NAME[role]} ${i + 1}`,
        role,
        jerseyNumber: jersey,
        isOverseas: !!overseas,
        nationality: overseas ? 'Overseas' : 'India',
      })),
    );

    await db.insert(news).values([
      {
        teamId: team.id, authorId: admin?.id, category: 'Press release', status: 'published', publishedAt: daysAgo(5),
        title: `${team.shortName} confirm their ${SEASON} squad`,
        summary: 'The full squad for the new season, with retained players and new signings.',
        body: `${team.name} have confirmed their squad for the ${SEASON} season.\n\nThe group blends retained players with new signings from the auction, led by ${team.captain ?? 'the captain'}.`,
      },
      {
        teamId: team.id, authorId: admin?.id, category: 'News', status: 'published', publishedAt: daysAgo(8),
        title: 'Pre-season camp opens next month',
        summary: 'Players report for fitness tests and the first net sessions.',
        body: `The ${team.name} pre-season camp opens next month at ${team.homeGround ?? 'the home ground'}.\n\nPlayers will report for fitness tests before the first net sessions.`,
      },
    ]);

    await db.insert(videos).values([
      {
        teamId: team.id, uploadedBy: admin?.id, category: 'Interview', status: 'published', publishedAt: daysAgo(2),
        title: `${team.captain ?? 'The captain'} on the season ahead`,
        videoUrl: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4', durationSec: 252,
      },
      {
        teamId: team.id, uploadedBy: admin?.id, category: 'Behind the scenes', status: 'published', publishedAt: daysAgo(5),
        title: 'Inside the team auction table',
        videoUrl: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4', durationSec: 400,
      },
    ]);
  }

  const [{ m }] = await db.select({ m: count() }).from(matches);
  if (m === 0 && byShort.CSK && byShort.RCB) {
    const fixtures = [
      ['CSK', 'RCB', '2027-03-27T14:00:00Z'], ['MI', 'KKR', '2027-03-28T14:00:00Z'],
      ['GT', 'LSG', '2027-03-29T14:00:00Z'], ['RR', 'DC', '2027-03-30T14:00:00Z'],
      ['PBKS', 'SRH', '2027-03-31T14:00:00Z'], ['SRH', 'CSK', '2027-04-01T14:00:00Z'],
      ['RCB', 'MI', '2027-04-02T14:00:00Z'], ['KKR', 'GT', '2027-04-03T14:00:00Z'],
      ['LSG', 'RR', '2027-04-04T14:00:00Z'], ['DC', 'PBKS', '2027-04-05T14:00:00Z'],
    ];
    await db.insert(matches).values(
      fixtures
        .filter(([h, a]) => byShort[h] && byShort[a])
        .map(([h, a, at]) => ({
          season: SEASON, homeTeamId: byShort[h].id, awayTeamId: byShort[a].id,
          venue: byShort[h].homeGround, startsAt: new Date(at), status: 'scheduled',
        })),
    );
    console.log(`Fixtures inserted: ${fixtures.length}`);
  }
  console.log(`Sample content added for ${seeded} team(s)`);
};

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
