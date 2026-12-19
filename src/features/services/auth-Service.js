import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { users } from '../../db/schema.js';
import { signToken } from '../../middleware/auth.js';
import { conflict, notFound, unauthorized } from '../../utils/httpError.js';

const BCRYPT_ROUNDS = 10;

// Never return password_hash.
export const toPublicUser = (user) => {
  const { passwordHash, ...rest } = user; // eslint-disable-line no-unused-vars
  return rest;
};

export const register = async ({ name, email, password }) => {
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  // Sign-up always creates role 'user'; admins come from the seed.
  const [user] = await db
    .insert(users)
    .values({ name, email, passwordHash, role: 'user' })
    .onConflictDoNothing({ target: users.email })
    .returning();
  if (!user) throw conflict('An account with this email already exists');
  return { token: signToken(user), user: toPublicUser(user) };
};

export const login = async ({ email, password }) => {
  const [user] = await db.select().from(users).where(eq(users.email, email));
  // Same message for unknown email and wrong password.
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw unauthorized('Invalid email or password');
  }
  return { token: signToken(user), user: toPublicUser(user) };
};

export const getUser = async (id) => {
  const [user] = await db.select().from(users).where(eq(users.id, id));
  if (!user) throw notFound('User not found');
  return toPublicUser(user);
};
