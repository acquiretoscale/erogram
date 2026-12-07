import { createHash, randomUUID } from 'crypto';
import { revalidatePath } from 'next/cache';
import connectDB from '@/lib/db/mongodb';
import { AINsfwToolStats, AINsfwSubmission } from '@/lib/models';
import { AINsfwToolVote } from '@/lib/models/ainsfwToolVote';
import { AI_NSFW_TOOLS, invertToolSlug } from '@/app/ainsfw/data';
import { DIRECTORY_PAGES } from '@/lib/bestDirectory/config';
import { LOCALES } from '@/lib/i18n/config';

/**
 * The one place a vote on an AI NSFW tool is counted. Every page (hub cards, listing page,
 * best-* ranking pages) goes through here, so a tool has one global count and each device
 * counts once per tool.
 */
export const VOTE_COOKIE = 'eg_vid';
export const VOTE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365 * 2;
/** Same network can vote a tool from a few devices (shared wifi), not hundreds. */
const MAX_VOTES_PER_IP_PER_TOOL = 3;
const STATIC_SLUGS = new Set(AI_NSFW_TOOLS.map((tool) => tool.slug));

export type VoteDir = 'up' | 'down';
export type VoteResult = {
  status: 200 | 400 | 404 | 429;
  error?: string;
  upvotes: number;
  downvotes: number;
  myVote: VoteDir | null;
  /** Device id to store in the cookie (new when the visitor had none). */
  deviceId: string;
};

export function validDeviceId(value?: string | null): value is string {
  return !!value && /^[a-f0-9-]{36}$/.test(value);
}

async function statsKey(slug: string): Promise<string | null> {
  const alt = invertToolSlug(slug);
  const slugs = alt && alt !== slug ? [slug, alt] : [slug];
  const existing = (await AINsfwToolStats.findOne({ slug: { $in: slugs } }, { slug: 1 }).lean()) as any;
  if (existing?.slug) return existing.slug;
  if (STATIC_SLUGS.has(slug)) return slug;
  const sub = await AINsfwSubmission.exists({ slug, status: 'approved' });
  return sub ? slug : null;
}

async function readCounts(key: string) {
  const doc = (await AINsfwToolStats.findOne({ slug: key }, { upvotes: 1, downvotes: 1 }).lean()) as any;
  return { upvotes: Math.max(0, doc?.upvotes || 0), downvotes: Math.max(0, doc?.downvotes || 0) };
}

/** Cached pages that show vote counts or vote order: mark stale so the next visit is fresh. */
function refreshVotePages(slug: string) {
  try {
    for (const locale of LOCALES) {
      const prefix = locale === 'en' ? '' : `/${locale}`;
      revalidatePath(`${prefix}/ainsfw`);
      for (const page of DIRECTORY_PAGES) {
        if (page.kind === 'ainsfw') revalidatePath(`${prefix}/${page.slug}`);
      }
    }
    // Every tool page and category page under /ainsfw (the cards there show the count too).
    revalidatePath('/ainsfw/[slug]', 'page');
  } catch {}
}

/** dir = 'up' | 'down' sets this device's vote; null removes it. */
export async function castVote(input: {
  slug: string;
  dir: VoteDir | null;
  deviceId?: string | null;
  ip?: string | null;
}): Promise<VoteResult> {
  const deviceId = validDeviceId(input.deviceId) ? input.deviceId : randomUUID();
  const empty = { upvotes: 0, downvotes: 0, myVote: null, deviceId };
  const slug = (input.slug || '').trim();
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) return { status: 400, error: 'Bad tool', ...empty };

  await connectDB();
  const key = await statsKey(slug);
  if (!key) return { status: 404, error: 'Unknown tool', ...empty };

  const dir = input.dir;
  const ipHash = input.ip
    ? createHash('sha256').update(`${input.ip}|${process.env.JWT_SECRET || 'eg'}`).digest('hex').slice(0, 32)
    : '';
  const prev = (await AINsfwToolVote.findOne({ slug: key, deviceId }).lean()) as any;
  const prevDir: VoteDir | null = prev?.dir ?? null;

  if (!prev && dir && ipHash) {
    const fromIp = await AINsfwToolVote.countDocuments({ slug: key, ipHash });
    if (fromIp >= MAX_VOTES_PER_IP_PER_TOOL) {
      return { status: 429, error: 'Vote limit reached on this network', ...(await readCounts(key)), myVote: null, deviceId };
    }
  }

  if (prevDir !== dir) {
    const inc: Record<string, number> = {};
    if (prevDir) inc[prevDir === 'up' ? 'upvotes' : 'downvotes'] = -1;
    if (dir) inc[dir === 'up' ? 'upvotes' : 'downvotes'] = 1;
    if (dir) {
      await AINsfwToolVote.updateOne({ slug: key, deviceId }, { $set: { dir, ipHash } }, { upsert: true });
    } else {
      await AINsfwToolVote.deleteOne({ slug: key, deviceId });
    }
    await AINsfwToolStats.updateOne({ slug: key }, { $inc: inc }, { upsert: true });
    refreshVotePages(slug);
  }

  return { status: 200, ...(await readCounts(key)), myVote: dir, deviceId };
}

/** Live counts for every voted tool + this device's own votes (keyed by both slug spellings). */
export async function readAllVotes(deviceId?: string | null) {
  await connectDB();
  const [docs, mine] = await Promise.all([
    AINsfwToolStats.find(
      { $or: [{ upvotes: { $gt: 0 } }, { downvotes: { $gt: 0 } }] },
      { slug: 1, upvotes: 1, downvotes: 1 },
    ).lean() as Promise<any[]>,
    validDeviceId(deviceId)
      ? (AINsfwToolVote.find({ deviceId }, { slug: 1, dir: 1 }).lean() as Promise<any[]>)
      : Promise.resolve([] as any[]),
  ]);
  const counts: Record<string, [number, number]> = {};
  const votes: Record<string, VoteDir> = {};
  const put = <T,>(map: Record<string, T>, slug: string, value: T) => {
    map[slug] = value;
    const alt = invertToolSlug(slug);
    if (alt && !(alt in map)) map[alt] = value;
  };
  for (const doc of docs) put(counts, doc.slug, [Math.max(0, doc.upvotes || 0), Math.max(0, doc.downvotes || 0)]);
  for (const vote of mine) put(votes, vote.slug, vote.dir);
  return { counts, votes };
}
