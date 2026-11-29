import { AI_NSFW_TOOLS } from '@/app/ainsfw/data';
import { AINSFW_PAID_CLIENTS } from '@/app/ainsfw/fullReviews';
import type { AINsfwTool } from '@/app/ainsfw/types';
import { getAllToolStats, getApprovedSubmissions } from '@/lib/actions/ainsfw';
import connectDB from '@/lib/db/mongodb';
import { Bot } from '@/lib/models';
import { withErogramExploreLists, type ExploreCategory, type ExploreSite } from '@/lib/explore/topPornSitesData';
import { ainsfwListIconForSlug } from '@/lib/explore/siteIconDomain';
import { applyExploreFeatured } from '@/lib/explore/exploreFeatured';
import { applyExploreAdminData } from '@/lib/explore/applyExploreAdmin';
import { keepAinsfwToolSites } from '@/lib/explore/ainsfwToolLink';
import { getExploreAdminSnapshot } from '@/lib/actions/exploreAdmin';

const AI_WEBSITE_LISTS = new Set([
  'best-ai-porn-sites',
  'best-ai-porn-generator-sites',
  'best-ai-companion-websites',
]);

function listingImage(image?: string): string | undefined {
  if (!image) return undefined;
  if (image.startsWith('http://') || image.startsWith('https://') || image.startsWith('/')) return image;
  return undefined;
}

function ainsfwSite(
  tool: Pick<AINsfwTool, 'name' | 'slug' | 'image' | 'sourceUrl' | 'tryNowUrl'>,
  openInNewTab = false,
  tryNowUrlOverride?: string,
): ExploreSite {
  const outbound = (tryNowUrlOverride || tool.tryNowUrl || tool.sourceUrl || '').trim();
  return {
    name: tool.name,
    url: `/ainsfw/${tool.slug}`,
    ...(outbound ? { externalUrl: outbound } : {}),
    image: listingImage(tool.image),
    icon: ainsfwListIconForSlug(tool.slug),
    openInNewTab,
  };
}

function pickLatestAiNsfw(
  allTools: AINsfwTool[],
  submissions: Array<AINsfwTool & { createdAt?: string }>,
  limit: number,
): AINsfwTool[] {
  const toolsBySlug = new Map(allTools.map((t) => [t.slug, t]));
  const submissionSlugs = new Set(submissions.map((t) => t.slug));

  const fromDb = submissions.filter((t) => t.createdAt);
  const fromPaid = AINSFW_PAID_CLIENTS
    .filter(({ slug }) => !submissionSlugs.has(slug) && toolsBySlug.has(slug))
    .map(({ slug, goLive }) => ({ ...toolsBySlug.get(slug)!, createdAt: goLive }));

  const dated = [...fromDb, ...fromPaid].sort(
    (a, b) => new Date(b.createdAt!).getTime() - new Date(a.createdAt!).getTime(),
  );

  const seen = new Set<string>();
  const out: AINsfwTool[] = [];
  for (const tool of dated) {
    if (out.length >= limit) break;
    if (seen.has(tool.slug)) continue;
    seen.add(tool.slug);
    out.push(tool);
  }
  for (const tool of [...AI_NSFW_TOOLS].reverse()) {
    if (out.length >= limit) break;
    if (seen.has(tool.slug)) continue;
    seen.add(tool.slug);
    out.push(tool);
  }
  for (const tool of submissions) {
    if (out.length >= limit) break;
    if (seen.has(tool.slug)) continue;
    seen.add(tool.slug);
    out.push(tool);
  }
  return out.slice(0, limit);
}

export async function loadExplorePageCategories(): Promise<{
  categories: ExploreCategory[];
  listed: Record<string, boolean>;
}> {
  const staticSlugs = new Set(AI_NSFW_TOOLS.map((t) => t.slug));
  let submissions: Array<AINsfwTool & { createdAt?: string }> = [];
  try {
    submissions = await getApprovedSubmissions(staticSlugs);
  } catch (e) {
    console.error('[explore] approved submissions failed', e);
  }

  const allTools = [...AI_NSFW_TOOLS, ...submissions];
  const latestAiNsfw = pickLatestAiNsfw(allTools, submissions, 20).map((tool) => ainsfwSite(tool));

  let paidBots: ExploreSite[] = [];
  try {
    await connectDB();
    const bots = await Bot.find({
      status: 'approved',
      $or: [{ paidBoost: true }, { paidBoostStars: { $gt: 0 } }, { boosted: true }],
    })
      .select('name slug image telegramLink')
      .sort({ createdAt: -1 })
      .lean<{ name: string; slug: string; image?: string; telegramLink?: string }[]>();
    paidBots = bots.map((bot) => ({
      name: bot.name,
      url: `/${bot.slug}`,
      externalUrl: bot.telegramLink || undefined,
      image: listingImage(bot.image),
    }));
  } catch (e) {
    console.error('[explore] paid bots failed', e);
  }

  const companions = allTools.filter((t) => t.category === 'AI Companion');
  const generatorTools = allTools.filter((t) => t.category === 'AI Porn Generator');
  let stats: Record<string, { featured?: boolean; upvotes?: number }> = {};
  try {
    stats = await getAllToolStats([...companions, ...generatorTools].map((t) => t.slug));
  } catch (e) {
    console.error('[explore] companion stats failed', e);
  }

  const byVotes = (tools: AINsfwTool[]) =>
    [...tools]
      .sort((a, b) => {
        const sa = stats[a.slug];
        const sb = stats[b.slug];
        const scoreA = (sa?.featured ? 1_000_000 : 0) + (sa?.upvotes || 0);
        const scoreB = (sb?.featured ? 1_000_000 : 0) + (sb?.upvotes || 0);
        return scoreB - scoreA || a.name.localeCompare(b.name);
      })
      .map((tool) => ainsfwSite(tool));

  const companionSites = byVotes(companions);
  const generatorSites = byVotes(generatorTools);

  const admin = await getExploreAdminSnapshot();
  const categories = applyExploreFeatured(
    applyExploreAdminData(
      withErogramExploreLists(latestAiNsfw, paidBots, companionSites, generatorSites),
      admin.overrides,
      admin.orders,
    ),
  ).map((category) =>
    AI_WEBSITE_LISTS.has(category.slug)
      ? { ...category, sites: keepAinsfwToolSites(category.sites, allTools) }
      : category,
  );
  return { categories, listed: admin.listed || {} };
}
