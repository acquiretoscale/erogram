import { unstable_cache } from 'next/cache';
import mongoose from 'mongoose';
import connectDB from '@/lib/db/mongodb';

/** Same public "browsing right now" figure as /api/advertise-stats. */
const VISITING_NOW_BASE = 600;

function displayCount(rawLast30Min: number): number {
  return VISITING_NOW_BASE + rawLast30Min + 14 + Math.floor(Math.sin(Date.now() / 120_000) * 4 + 4);
}

async function countRecentVisits(): Promise<number> {
  await connectDB();
  const thirtyMinAgo = new Date(Date.now() - 30 * 60 * 1000);
  const siteVisitsCol = mongoose.connection.db!.collection('sitevisits');
  const raw = await siteVisitsCol.countDocuments({ ts: { $gte: thirtyMinAgo } }).catch(() => 0);
  return displayCount(raw);
}

/** Cached for a minute so every page can print the number without a fresh database hit. */
export const getPublicActiveVisitors = unstable_cache(countRecentVisits, ['public-active-visitors'], {
  revalidate: 60,
});
