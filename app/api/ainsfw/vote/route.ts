import { NextRequest, NextResponse } from 'next/server';
import { createHash, randomUUID } from 'crypto';
import connectDB from '@/lib/db/mongodb';
import { AINsfwToolStats, AINsfwSubmission } from '@/lib/models';
import { AINsfwToolVote } from '@/lib/models/ainsfwToolVote';
import { AI_NSFW_TOOLS, invertToolSlug } from '@/app/ainsfw/data';

export const dynamic = 'force-dynamic';

const COOKIE = 'eg_vid';
/** Same network can vote a tool from a few devices (shared wifi), not hundreds. */
const MAX_VOTES_PER_IP_PER_TOOL = 3;
const STATIC_SLUGS = new Set(AI_NSFW_TOOLS.map((tool) => tool.slug));

function clientIp(req: NextRequest): string {
  return (
    req.headers.get('cf-connecting-ip') ||
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    ''
  );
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

export async function POST(req: NextRequest) {
  let body: { slug?: unknown; dir?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Bad request' }, { status: 400 });
  }
  const slug = typeof body.slug === 'string' ? body.slug.trim() : '';
  const dir = body.dir === 'up' || body.dir === 'down' ? body.dir : null;
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) return NextResponse.json({ error: 'Bad tool' }, { status: 400 });

  await connectDB();
  const key = await statsKey(slug);
  if (!key) return NextResponse.json({ error: 'Unknown tool' }, { status: 404 });

  const existingCookie = req.cookies.get(COOKIE)?.value;
  const deviceId = existingCookie && /^[a-f0-9-]{36}$/.test(existingCookie) ? existingCookie : randomUUID();
  const ip = clientIp(req);
  const ipHash = ip ? createHash('sha256').update(`${ip}|${process.env.JWT_SECRET || 'eg'}`).digest('hex').slice(0, 32) : '';

  const prev = (await AINsfwToolVote.findOne({ slug: key, deviceId }).lean()) as any;
  const prevDir: 'up' | 'down' | null = prev?.dir ?? null;

  if (!prev && dir && ipHash) {
    const fromIp = await AINsfwToolVote.countDocuments({ slug: key, ipHash });
    if (fromIp >= MAX_VOTES_PER_IP_PER_TOOL) {
      return NextResponse.json({ error: 'Vote limit reached on this network' }, { status: 429 });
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
  }

  const doc = (await AINsfwToolStats.findOne({ slug: key }, { upvotes: 1, downvotes: 1 }).lean()) as any;
  const res = NextResponse.json({
    upvotes: Math.max(0, doc?.upvotes || 0),
    downvotes: Math.max(0, doc?.downvotes || 0),
    myVote: dir,
  });
  if (deviceId !== existingCookie) {
    res.cookies.set(COOKIE, deviceId, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 60 * 60 * 24 * 365 * 2,
      path: '/',
    });
  }
  return res;
}
