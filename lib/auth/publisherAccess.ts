import jwt from 'jsonwebtoken';
import { createHash } from 'crypto';
import connectDB from '@/lib/db/mongodb';
import { User } from '@/lib/models';

const JWT_SECRET = process.env.JWT_SECRET || 'default_jwt_secret';

/** Permanent publisher API keys start with this. Anything else is a login token. */
export const API_KEY_PREFIX = 'egk_';

export function hashApiKey(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}

type Role = { username?: string; isPublisher?: boolean; isAdmin?: boolean; canPublish?: boolean };

/**
 * The user behind a login token or a permanent API key, read from the database on every
 * call, so removing the role (or making a new key) cuts access at once.
 */
async function findUser(token: string): Promise<Role | null> {
  if (!token) return null;
  try {
    const fields = 'username isPublisher isAdmin canPublish';
    if (token.startsWith(API_KEY_PREFIX)) {
      await connectDB();
      return (await User.findOne({ apiKeyHash: hashApiKey(token) }).select(fields).lean()) as Role | null;
    }
    const decoded = jwt.verify(token, JWT_SECRET) as { id?: string };
    if (!decoded.id) return null;
    await connectDB();
    return (await User.findById(decoded.id).select(fields).lean()) as Role | null;
  } catch {
    return null;
  }
}

/** True when the token/key belongs to a real user with the Publisher role (or an admin). */
export async function isPublisherToken(token: string): Promise<boolean> {
  const user = await findUser(token);
  return !!(user?.isPublisher || user?.isAdmin);
}

/** The signed-in publisher/admin, or null. canPublish = may go live without review. */
export async function getPublisher(token: string): Promise<{ username: string; canPublish: boolean } | null> {
  const user = await findUser(token);
  if (!user || !(user.isPublisher || user.isAdmin)) return null;
  return { username: String(user.username || ''), canPublish: !!(user.isAdmin || user.canPublish) };
}

/** True for admins and for publishers an admin gave publish rights. */
export async function canPublishToken(token: string): Promise<boolean> {
  return !!(await getPublisher(token))?.canPublish;
}
