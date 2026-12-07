import { NextRequest, NextResponse } from 'next/server';
import { submitPublisherDraft } from '@/lib/actions/publisher';

/**
 * Agent API: create a listing.
 * 1. POST /api/auth/login {email, password} with the agent's publisher account -> token
 * 2. POST here with "Authorization: Bearer <token>" and JSON:
 *    { section: "ainsfw" | "porn", name, url, category, categories?, description?, ctaText?,
 *      featuredDuration?: "off"|"7"|"14"|"30"|"lifetime", dofollow?: boolean, publish?: boolean }
 * Drafts by default. publish:true works only if an admin gave the account publish rights.
 * Revoke an agent instantly: set its role back to User in /admin/users.
 */
export async function POST(req: NextRequest) {
  const auth = req.headers.get('authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Send JSON' }, { status: 400 });
  }
  try {
    const result = await submitPublisherDraft(token, body as Parameters<typeof submitPublisherDraft>[1]);
    return NextResponse.json(result);
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Failed';
    return NextResponse.json({ error: message }, { status: message === 'Unauthorized' ? 401 : 400 });
  }
}
