import { NextRequest, NextResponse } from 'next/server';
import { castVote, readAllVotes, VOTE_COOKIE, VOTE_COOKIE_MAX_AGE } from '@/lib/ainsfw/castVote';

export const dynamic = 'force-dynamic';

function clientIp(req: NextRequest): string {
  return (
    req.headers.get('cf-connecting-ip') ||
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    ''
  );
}

/** Live counts for every tool + this device's own votes (pages are cached, so lists read this after load). */
export async function GET(req: NextRequest) {
  const data = await readAllVotes(req.cookies.get(VOTE_COOKIE)?.value);
  return NextResponse.json(data, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(req: NextRequest) {
  let body: { slug?: unknown; dir?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Bad request' }, { status: 400 });
  }
  const existingCookie = req.cookies.get(VOTE_COOKIE)?.value;
  const result = await castVote({
    slug: typeof body.slug === 'string' ? body.slug : '',
    dir: body.dir === 'up' || body.dir === 'down' ? body.dir : null,
    deviceId: existingCookie,
    ip: clientIp(req),
  });
  if (result.status !== 200) return NextResponse.json({ error: result.error }, { status: result.status });

  const res = NextResponse.json({ upvotes: result.upvotes, downvotes: result.downvotes, myVote: result.myVote });
  if (result.deviceId !== existingCookie) {
    res.cookies.set(VOTE_COOKIE, result.deviceId, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: VOTE_COOKIE_MAX_AGE,
      path: '/',
    });
  }
  return res;
}
