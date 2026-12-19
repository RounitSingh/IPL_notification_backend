// Creates (or promotes) the admin user and the 10 IPL teams. Safe to re-run.
import bcrypt from 'bcryptjs';
import { db, pool } from '../src/db/client.js';
import { teams, users } from '../src/db/schema.js';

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
};

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
