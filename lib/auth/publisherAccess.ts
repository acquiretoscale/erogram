import jwt from 'jsonwebtoken';
import connectDB from '@/lib/db/mongodb';
import { User } from '@/lib/models';

const JWT_SECRET = process.env.JWT_SECRET || 'default_jwt_secret';

/**
 * True when the token belongs to a real user with the Publisher role (or an admin).
 * Publisher accounts are normal user accounts with the role set in /admin/users.
 * Checked against the database on every call, so removing the role cuts access at once.
 */
export async function isPublisherToken(token: string): Promise<boolean> {
  if (!token) return false;
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { id?: string };
    if (!decoded.id) return false;
    await connectDB();
    const user = await User.findById(decoded.id).select('isPublisher isAdmin').lean() as
      { isPublisher?: boolean; isAdmin?: boolean } | null;
    return !!(user?.isPublisher || user?.isAdmin);
  } catch {
    return false;
  }
}

/** The signed-in publisher/admin, or null. canPublish = may go live without review. */
export async function getPublisher(token: string): Promise<{ username: string; canPublish: boolean } | null> {
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { id?: string };
    if (!decoded.id) return null;
    await connectDB();
    const user = await User.findById(decoded.id).select('username isPublisher isAdmin canPublish').lean() as
      { username?: string; isPublisher?: boolean; isAdmin?: boolean; canPublish?: boolean } | null;
    if (!user || !(user.isPublisher || user.isAdmin)) return null;
    return { username: String(user.username || ''), canPublish: !!(user.isAdmin || user.canPublish) };
  } catch {
    return null;
  }
}

/** True for admins and for publishers an admin gave publish rights. */
export async function canPublishToken(token: string): Promise<boolean> {
  return !!(await getPublisher(token))?.canPublish;
}
