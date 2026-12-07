import { getToolBySlug } from '@/app/ainsfw/data';
import { AINSFW_PAID_CLIENT_SLUGS } from '@/app/ainsfw/fullReviews';
import { getAinsfwToolHref } from '@/lib/ainsfw/toolArticles';

export type TopAiNsfwPick = { href: string; name: string; category: string };

function hashSeed(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (Math.imul(h, 31) + seed.charCodeAt(i)) >>> 0;
  return h;
}

/**
 * Internal links for the "Top AI NSFW tools" block on Telegram pages.
 * Pool = paid clients. Each page keeps the same picks (seed = page path),
 * and the picks are spread evenly over the whole pool.
 */
export function pickTopAiNsfw(seed: string, count = 5): TopAiNsfwPick[] {
  const pool = AINSFW_PAID_CLIENT_SLUGS
    .map((slug) => getToolBySlug(slug))
    .filter((tool): tool is NonNullable<typeof tool> => Boolean(tool));
  if (pool.length === 0) return [];
  const start = hashSeed(seed.toLowerCase()) % pool.length;
  const picks: TopAiNsfwPick[] = [];
  for (let i = 0; i < Math.min(count, pool.length); i++) {
    const tool = pool[(start + i) % pool.length];
    picks.push({ href: getAinsfwToolHref(tool.slug), name: tool.name, category: tool.category });
  }
  return picks;
}
