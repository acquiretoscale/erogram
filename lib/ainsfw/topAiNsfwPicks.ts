import { unstable_cache } from 'next/cache';
import connectDB from '@/lib/db/mongodb';
import { AINsfwSubmission } from '@/lib/models';
import { getToolBySlug } from '@/app/ainsfw/data';
import { AINSFW_PAID_CLIENT_SLUGS } from '@/app/ainsfw/fullReviews';

export type TopAiNsfwPick = { href: string; name: string; category: string; image: string };
export type TopAiNsfwCategory = { href: string; label: string; image: string };
export type TopAiNsfwBlockData = { tools: TopAiNsfwPick[]; categories: TopAiNsfwCategory[] };

const TOOL_COUNT = 5;

/** Ranking pages shown as category tiles. Cover = image of one listed tool. */
const CATEGORY_TILES = [
  { href: '/best-ainsfw', label: 'Best AI NSFW', cover: 'fapwise-ai-nude-generator' },
  { href: '/best-ai-girlfriend', label: 'Best AI Girlfriend', cover: 'candy-ai-ai-girlfriend' },
  { href: '/best-undress-ai', label: 'Best Undress AI', cover: 'clothoff-undress-ai' },
  { href: '/best-ai-porn-generator', label: 'Best AI Porn Generator', cover: 'museher-ai-porn-generator' },
] as const;

/** Always our own listing page. Never an affiliate or outside link. */
function listingHref(slug: string): string {
  return `/ainsfw/${slug}`;
}

function cleanImage(image?: string): string {
  if (!image) return '';
  return image.startsWith('http://') || image.startsWith('https://') || image.startsWith('/') ? image : '';
}

/** Newest paid clients from the code list. Fills the row when the database has fewer than 5 Boosted listings. */
function fallbackPicks(): TopAiNsfwPick[] {
  const picks: TopAiNsfwPick[] = [];
  for (const slug of AINSFW_PAID_CLIENT_SLUGS) {
    const tool = getToolBySlug(slug);
    if (!tool) continue;
    picks.push({ href: listingHref(tool.slug), name: tool.name, category: tool.category, image: cleanImage(tool.image) });
  }
  return picks;
}

async function latestBoosted(): Promise<TopAiNsfwPick[]> {
  await connectDB();
  const docs = await AINsfwSubmission.find(
    {
      status: 'approved',
      paymentStatus: 'paid',
      unlisted: { $ne: true },
      $or: [{ submissionTier: 'boost' }, { boosted: true }],
    },
    { slug: 1, name: 1, category: 1, image: 1 },
  )
    .sort({ paidAt: -1, createdAt: -1 })
    .limit(TOOL_COUNT)
    .lean() as Array<{ slug?: string; name?: string; category?: string; image?: string }>;
  return docs
    .filter((d) => d.slug && d.name)
    .map((d) => ({
      href: listingHref(String(d.slug)),
      name: String(d.name),
      category: String(d.category || ''),
      image: cleanImage(d.image),
    }));
}

const loadTopAiNsfwBlock = unstable_cache(
  async (): Promise<TopAiNsfwBlockData> => {
    let tools: TopAiNsfwPick[] = [];
    try {
      tools = await latestBoosted();
    } catch {
      tools = [];
    }
    const seen = new Set(tools.flatMap((t) => [t.href, t.name.toLowerCase()]));
    for (const pick of fallbackPicks()) {
      if (tools.length >= TOOL_COUNT) break;
      if (seen.has(pick.href) || seen.has(pick.name.toLowerCase())) continue;
      seen.add(pick.href);
      tools.push(pick);
    }
    const categories = CATEGORY_TILES.map((tile) => ({
      href: tile.href,
      label: tile.label,
      image: cleanImage(getToolBySlug(tile.cover)?.image),
    }));
    return { tools: tools.slice(0, TOOL_COUNT), categories };
  },
  ['top-ai-nsfw-block'],
  { revalidate: 600 },
);

/**
 * "Top AI NSFW tools" block on Telegram pages: the latest 5 Boosted listings
 * (newest first, the oldest drops off) plus the AI ranking pages. Cached 10 minutes.
 */
export async function getTopAiNsfwBlock(): Promise<TopAiNsfwBlockData> {
  try {
    return await loadTopAiNsfwBlock();
  } catch {
    return { tools: [], categories: [] };
  }
}
