import { Metadata } from 'next';
import { slimTools, slimStats } from '@/lib/ainsfw/slimForList';
import { notFound } from 'next/navigation';
import connectDB from '@/lib/db/mongodb';
import { getToolBySlug, getToolsByCategory, AI_NSFW_TOOLS, toolSlug, invertToolSlug, getCategoryBySlug, CATEGORY_SLUGS, getLegacyToolSlugRedirect } from '@/app/ainsfw/data';
import CategoryClient from '@/app/ainsfw/[slug]/CategoryClient';
import { getBlogArticlesByCategory } from '@/lib/actions/blog';
import type { BlogCard } from '@/lib/actions/blog';
import { AINsfwSubmission } from '@/lib/models';
import type { AINsfwTool, AINsfwToolCategory } from '@/app/ainsfw/types';
import ToolDetailClient from '@/app/ainsfw/[slug]/ToolDetailClient';
import { getFullReview, getVerifiedSlugs, isPaidClientTool } from '@/app/ainsfw/fullReviews';
import { addedSinceDofollowCutoff } from '@/lib/ainsfw/listingFollow';
import { getListingBlocks } from '@/app/ainsfw/listingBlocks';
import { getToolStats, getAllToolStats, getApprovedSubmissions } from '@/lib/actions/ainsfw';
import { getAinsfwTrending } from '@/lib/actions/ainsfwTrending';
import { getActiveCampaigns, getPlacementFeedCampaigns } from '@/lib/actions/campaigns';
import { resolveFeaturedHubSlugs } from '@/lib/ainsfw/featuredHub';
import { getPopulatedHubCategories, mergeCategoryPageTools } from '@/lib/ainsfw/categoryListings';
import { pickRecentCategoryTools, RECENT_POOL_LIMIT } from '@/app/ainsfw/recentCategoryTools';
import { getAuthorBySlug } from '@/lib/actions/authors';
import { getAinsfwCategoryMeta, getAinsfwMetaDescription, getAinsfwMetaTitle } from '@/lib/ainsfw/metaDescriptions';
import { pickTagHashtagAlt, toolImageAlt } from '@/lib/ainsfw/imageAlt';
import { buildSocialMeta, buildMetadataAlternates, CANONICAL_BASE } from '@/lib/seo/socialMeta';
import { getLocale } from '@/lib/i18n/server';

// Pre-built at deploy (generateStaticParams below) + background refresh every
// 5 minutes (ISR): stable server HTML for Google, fresh stats/ads for users.
export const revalidate = 300;

const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://erogramx.com';

function submissionSlugCandidates(slug: string): string[] {
  const out = new Set<string>([slug]);
  const legacy = getLegacyToolSlugRedirect(slug);
  if (legacy) out.add(legacy);
  const alt = invertToolSlug(slug);
  if (alt) out.add(alt);
  return [...out];
}

function mapSubmissionToTool(d: {
  slug?: string;
  name: string;
  category: string;
  categories?: string[];
  vendor?: string;
  description?: string;
  image?: string;
  tags?: string[];
  subscription?: string;
  payment?: string[];
  tryNowUrl?: string;
  websiteUrl?: string;
  metaTitle?: string;
  metaDescription?: string;
  dofollow?: boolean;
  reviewCtaUrl?: string;
  createdAt?: Date | string;
  paidAt?: Date | string;
}): AINsfwTool {
  return {
    slug: d.slug || toolSlug(d.category, d.name),
    name: d.name,
    category: d.category as AINsfwToolCategory,
    categories:
      Array.isArray(d.categories) && d.categories.length > 0
        ? d.categories
        : d.category
          ? [d.category]
          : [],
    vendor: d.vendor || d.name,
    description: d.description || '',
    image: d.image || '/assets/image.jpg',
    tags: d.tags || [],
    subscription: d.subscription || '',
    payment: d.payment || [],
    tryNowUrl: d.tryNowUrl || d.websiteUrl || '',
    sourceUrl: d.websiteUrl || '',
    metaTitle: d.metaTitle || '',
    metaDescription: d.metaDescription || '',
    dofollow: !!d.dofollow,
    reviewCtaUrl: d.reviewCtaUrl || '',
    createdAt: d.paidAt || d.createdAt ? new Date((d.paidAt || d.createdAt) as string).toISOString() : undefined,
  };
}

async function getSubmissionTool(slug: string): Promise<AINsfwTool | null> {
  try {
    await connectDB();
    const candidates = submissionSlugCandidates(slug);
    const paidFilter = { status: 'approved', paymentStatus: 'paid', unlisted: { $ne: true } };

    let d = await AINsfwSubmission.findOne({ slug: { $in: candidates }, ...paidFilter }).lean() as any;
    if (!d) {
      const all = await AINsfwSubmission.find(paidFilter).lean() as any[];
      d = all.find((row) => {
        const stored = row.slug || toolSlug(row.category, row.name);
        const computed = toolSlug(row.category, row.name);
        return candidates.includes(stored) || candidates.includes(computed) || candidates.includes(row.slug);
      }) ?? null;
    }
    if (!d) return null;
    return mapSubmissionToTool(d);
  } catch { return null; }
}

export async function generateStaticParams() {
  const toolParams = AI_NSFW_TOOLS.map((tool) => ({ slug: tool.slug }));
  const catParams = Object.keys(CATEGORY_SLUGS).map((slug) => ({ slug }));
  return [...toolParams, ...catParams];
}

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const locale = await getLocale();
  const pathname = `/ainsfw/${slug}`;

  // Category page
  const category = getCategoryBySlug(slug);
  if (category) {
    const customCatMeta = getAinsfwCategoryMeta(slug);
    const title = customCatMeta?.title ?? `Best ${category} Tools 2026`;
    const description = customCatMeta?.en ?? `Browse the top ${category} tools reviewed and ranked by Erogram. Find the best ${category.toLowerCase()} options with real user ratings.`;
    const alternates = buildMetadataAlternates(pathname, locale);
    const url = alternates?.canonical?.toString() || `${CANONICAL_BASE}/ainsfw/${slug}`;

    return {
      title,
      description,
      alternates,
      other: { rating: 'adult' },
      ...buildSocialMeta({ title, description, url, type: 'website' }),
    };
  }

  const aiTool = getToolBySlug(slug) || await getSubmissionTool(slug);
  if (aiTool) {
    if (aiTool.slug !== slug) {
      const { permanentRedirect } = await import('next/navigation');
      permanentRedirect(`/ainsfw/${aiTool.slug}`);
    }
    const alternates = buildMetadataAlternates(pathname, locale);
    const toolPageUrl = alternates?.canonical?.toString() || `${CANONICAL_BASE}/ainsfw/${aiTool.slug}`;
    const toolImgUrl = aiTool.image.startsWith('http') ? aiTool.image : `${CANONICAL_BASE}${aiTool.image}`;

    const customTitle = getAinsfwMetaTitle(aiTool.slug);
    const title = customTitle ?? (aiTool.metaTitle || null) ?? `${aiTool.name} Review — Best ${aiTool.category} Tool 2026`;

    const masterDesc = getAinsfwMetaDescription(aiTool.slug);
    const toolDesc = masterDesc || aiTool.metaDescription || (aiTool.description ? aiTool.description.slice(0, 157) + (aiTool.description.length > 157 ? '...' : '') : '');

    return {
      title,
      description: toolDesc,
      keywords: `${aiTool.name}, ${aiTool.category}, ai nsfw tools, ${aiTool.tags.slice(0, 5).join(', ')}, erogram, best ${aiTool.category.toLowerCase()} 2026`,
      other: { rating: 'adult' },
      alternates,
      ...buildSocialMeta({
        title,
        description: toolDesc,
        url: toolPageUrl,
        type: 'website',
        image: toolImgUrl,
        imageAlt: toolImageAlt(aiTool, 0),
      }),
    };
  }

  return {
    title: 'Not Found',
    robots: { index: false, follow: false }
  };
}

export default async function AINsfwToolPage({ params }: PageProps) {
  const { slug } = await params;

  // Category page
  const category = getCategoryBySlug(slug);
  if (category) {
    const staticSlugs = new Set(AI_NSFW_TOOLS.map((t) => t.slug));
    const [allPaidSubmissions, topAdCampaigns, topBannerCampaigns, trendingTools] = await Promise.all([
      getApprovedSubmissions(),
      getPlacementFeedCampaigns('ainsfw-featured', 4).catch(() => []),
      getActiveCampaigns('top-banner', { page: 'ainsfw-page' }).catch(() => []),
      getAinsfwTrending(),
    ]);
    const placementSlugs = [...AI_NSFW_TOOLS, ...allPaidSubmissions].map((t) => t.slug);
    const placementStats = await getAllToolStats(placementSlugs);
    const { mergeToolContent } = await import('@/lib/ainsfw/toolContent');
    const catalogForCategory = AI_NSFW_TOOLS.map((t) => mergeToolContent(t, placementStats[t.slug]));
    const paidForCategory = allPaidSubmissions.map((t) => mergeToolContent(t, placementStats[t.slug]));
    const tools = mergeCategoryPageTools(
      category,
      [],
      paidForCategory,
      catalogForCategory,
    );
    const allStats = placementStats;
    const paidSubmissions = allPaidSubmissions.filter((t) => !staticSlugs.has(t.slug));
    const catalogToolsBySlug = new Map([
      ...catalogForCategory.map((t) => [t.slug, t] as const),
      ...paidForCategory.filter((t) => !staticSlugs.has(t.slug)).map((t) => [t.slug, t] as const),
    ]);
    const featuredHubSlugs = await resolveFeaturedHubSlugs();
    const recentTools = pickRecentCategoryTools(
      category,
      catalogToolsBySlug,
      paidForCategory as Array<(typeof paidForCategory)[number] & { createdAt?: string }>,
      RECENT_POOL_LIMIT,
      featuredHubSlugs,
    );
    const recentStats = await getAllToolStats(recentTools.map((t) => t.slug));
    const featuredHubStats = await getAllToolStats(featuredHubSlugs);
    const verifiedSlugs = getVerifiedSlugs(paidSubmissions.map((t) => t.slug), { ...allStats, ...recentStats, ...featuredHubStats });
    const featuredCatalogTools = [
      ...AI_NSFW_TOOLS,
      ...paidSubmissions.filter((t) => !staticSlugs.has(t.slug)),
    ];
    return (
      <CategoryClient
        category={category}
        tools={slimTools(tools)}
        allStats={slimStats(allStats)}
        recentTools={slimTools(recentTools)}
        recentStats={slimStats(recentStats)}
        featuredHubSlugs={featuredHubSlugs}
        featuredCatalogTools={slimTools(featuredCatalogTools)}
        featuredHubStats={slimStats(featuredHubStats)}
        verifiedSlugs={verifiedSlugs}
        topAdCampaigns={topAdCampaigns}
        topBannerCampaigns={topBannerCampaigns}
        trendingTools={trendingTools}
      />
    );
  }

  const catalogTool = getToolBySlug(slug);
  const submissionTool = await getSubmissionTool(slug);
  const aiTool = catalogTool
    ? submissionTool
      ? {
          ...catalogTool,
          categories: submissionTool.categories?.length ? submissionTool.categories : catalogTool.categories,
          tags: submissionTool.tags.length ? submissionTool.tags : catalogTool.tags,
          submissionTier: submissionTool.submissionTier,
          tryNowUrl: submissionTool.tryNowUrl || catalogTool.tryNowUrl,
          sourceUrl: submissionTool.sourceUrl || catalogTool.sourceUrl,
          dofollow: submissionTool.dofollow,
          reviewCtaUrl: submissionTool.reviewCtaUrl,
        }
      : catalogTool
    : submissionTool;
  if (!aiTool) {
    notFound();
  }
  if (aiTool.slug !== slug) {
    const { permanentRedirect } = await import('next/navigation');
    permanentRedirect(`/ainsfw/${aiTool.slug}`);
  }

  const staticSlugs = new Set(AI_NSFW_TOOLS.map((t) => t.slug));
  const paidSubmissions = await getApprovedSubmissions(staticSlugs);

  const fileReview = getFullReview(aiTool.slug);
  const isPaidClientListing = isPaidClientTool(aiTool.slug) || !!submissionTool;
  const listingBlocksRaw = getListingBlocks(aiTool.slug);

  const [toolStats, aiArticles, topAdCampaigns, topBannerCampaigns] = await Promise.all([
    getToolStats(aiTool.slug),
    getBlogArticlesByCategory('ai-nsfw', 4),
    getPlacementFeedCampaigns('ainsfw-featured', 4).catch(() => []),
    getActiveCampaigns('top-banner', { page: 'ainsfw-page' }).catch(() => []),
  ]);

  const allPaidForPlacements = await getApprovedSubmissions();
  const categoryPeers = mergeCategoryPageTools(
    aiTool.category,
    [],
    allPaidForPlacements,
    AI_NSFW_TOOLS,
  ).filter((t) => t.slug !== aiTool.slug);
  const featuredHubStats = await getAllToolStats(categoryPeers.map((t) => t.slug));
  const featuredHubToolsRaw = [...categoryPeers]
    .sort((a, b) => (featuredHubStats[b.slug]?.upvotes ?? 0) - (featuredHubStats[a.slug]?.upvotes ?? 0))
    .slice(0, 4);
  const featuredHubSlugs = featuredHubToolsRaw.map((t) => t.slug);
  const verifiedSlugs = getVerifiedSlugs(paidSubmissions.map((t) => t.slug), featuredHubStats);

  const savedIntro = toolStats.editorialReview?.shortDescription?.trim() || '';
  const savedHighlights = (toolStats.editorialReview?.featureHighlights || [])
    .filter((h) => h.title?.trim() && h.body?.trim())
    .map((h) => ({ title: h.title.trim(), body: h.body.trim() }));
  const fullReview = savedIntro || savedHighlights.length
    ? {
        shortDescription: savedIntro,
        featureHighlights: savedHighlights,
        sections: savedIntro ? [{ heading: '', body: savedIntro }] : [],
        alternatives: fileReview?.alternatives,
      }
    : fileReview;
  const showVerified = toolStats.verified === true || (toolStats.verified !== false && !!fullReview);
  const reviewAuthor = fullReview ? await getAuthorBySlug('eros') : undefined;
  const showListingBlocks = !!listingBlocksRaw && (
    !!fullReview || isPaidClientTool(aiTool.slug) || !!submissionTool
  );
  const listingBlocks = showListingBlocks ? listingBlocksRaw : undefined;

  const { mergeToolContent } = await import('@/lib/ainsfw/toolContent');
  const mergedTool = mergeToolContent(aiTool, toolStats);

  // Localized review text for DE/ES when it exists. An admin descriptionOverride
  // still wins, so mergeToolContent's result is never discarded.
  const pageLocale = await getLocale();
  const localizedDescription = (
    pageLocale === 'de' ? aiTool.description_de : pageLocale === 'es' ? aiTool.description_es : ''
  )?.trim();
  const hasOverride = mergedTool.description !== aiTool.description;
  const displayTool = localizedDescription && !hasOverride
    ? { ...mergedTool, description: localizedDescription }
    : mergedTool;
  const featuredHubTools = featuredHubToolsRaw.map((t) => mergeToolContent(t, featuredHubStats[t.slug]));

  const browseCategories = getPopulatedHubCategories(AI_NSFW_TOOLS, allPaidForPlacements).filter(
    (c) => c !== 'All',
  );

  const toolPageUrl = `${BASE_URL}/ainsfw/${displayTool.slug}`;
  const toolImgUrl = displayTool.image.startsWith('http') ? displayTool.image : `${BASE_URL}${displayTool.image}`;

  const toolBreadcrumb = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: BASE_URL },
      { '@type': 'ListItem', position: 2, name: 'AI NSFW Tools', item: `${BASE_URL}/ainsfw` },
      { '@type': 'ListItem', position: 3, name: displayTool.name, item: toolPageUrl },
    ],
  };

  const toolWebPage = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: `${displayTool.name} — ${displayTool.category} Tool Review`,
    description: displayTool.description,
    url: toolPageUrl,
    isPartOf: { '@type': 'WebSite', name: 'Erogram', url: BASE_URL },
    author: { '@type': 'Organization', name: 'Erogram.pro', url: BASE_URL },
  };

  const toolSoftware = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: displayTool.name,
    description: displayTool.description,
    url: toolPageUrl,
    applicationCategory: 'EntertainmentApplication',
    operatingSystem: 'Web',
    offers: {
      '@type': 'Offer',
      price: displayTool.subscription.toLowerCase().includes('free') ? '0' : '0',
      priceCurrency: 'USD',
      availability: 'https://schema.org/InStock',
    },
    provider: { '@type': 'Organization', name: 'Erogram.pro', url: BASE_URL },
    image: toolImgUrl,
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(toolBreadcrumb) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(toolWebPage) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(toolSoftware) }} />
      <ToolDetailClient
        tool={displayTool}
        fullReview={fullReview}
        showVerified={showVerified}
        reviewAuthor={reviewAuthor}
        aiArticles={aiArticles}
        initialStats={toolStats}
        listingBlocks={listingBlocks}
        featuredHubSlugs={featuredHubSlugs}
        featuredHubTools={featuredHubTools}
        featuredHubStats={featuredHubStats}
        verifiedSlugs={verifiedSlugs}
        topAdCampaigns={topAdCampaigns}
        browseCategories={browseCategories}
        topBannerCampaigns={topBannerCampaigns}
        visitRel={isPaidClientTool(aiTool.slug) || aiTool.dofollow || addedSinceDofollowCutoff(aiTool.createdAt) ? 'noopener noreferrer' : 'nofollow noopener noreferrer'}
      />
    </>
  );
}
