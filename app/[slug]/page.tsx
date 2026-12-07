import { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import mongoose from 'mongoose';
import connectDB from '@/lib/db/mongodb';
import { getCreatorReviews } from '@/lib/actions/ofCreatorProfile';
import { Group, Bot, Post } from '@/lib/models';
import JoinClient from './JoinClient';
import { getTelegramMemberCount } from '@/lib/utils/telegram';
import { getActiveCampaigns } from '@/lib/actions/campaigns';
import { getLocale } from '@/lib/i18n/server';
import { LOCALES, localePath } from '@/lib/i18n';
import type { Locale } from '@/lib/i18n';
import { getToolBySlug, getToolsByCategory, AI_NSFW_TOOLS, toolSlug, invertToolSlug } from '@/app/ainsfw/data';
import { AINsfwSubmission } from '@/lib/models';
import type { AINsfwTool } from '@/app/ainsfw/types';
import ToolDetailClient from '@/app/ainsfw/[slug]/ToolDetailClient';
import { getToolStats } from '@/lib/actions/ainsfw';
import { getBotStats } from '@/lib/actions/botVotes';
import { getGroupMetaDescription } from '@/lib/groups/metaDescriptions';
import { getBotMetaDescription } from '@/lib/bots/metaDescriptions';
import { getAinsfwMetaDescription } from '@/lib/ainsfw/metaDescriptions';
import { getTrendingCreators } from '@/lib/actions/publicData';
import { buildSocialMeta, CANONICAL_BASE } from '@/lib/seo/socialMeta';
import {
  buildBotListingMetaDescription,
  buildExploreListingMetaDescription,
  buildGroupListingMetaDescription,
  resolveEntityMetaDescription,
} from '@/lib/seo/entityMetaDescription';
import { isBlacklistedPublicPathSegment } from '@/lib/ofsearch/creatorBlacklist';
import ExploreSiteListingClient from '@/app/best-porn/[slug]/ExploreSiteListingClient';
import { getExploreSiteAlternatives, exploreSiteListingPath } from '@/lib/explore/exploreSiteListings';
import { resolveExploreListingByRootSlug } from '@/lib/actions/exploreAdmin';
import { resolveExploreListingVisitRel } from '@/lib/actions/linkExchangePartners';
import { getHomeFeaturedOfCreator } from '@/lib/explore/getHomeFeaturedOfCreator';
import { getAinsfwTrending } from '@/lib/actions/ainsfwTrending';
import { getTopAiNsfwBlock } from '@/lib/ainsfw/topAiNsfwPicks';

// Pre-built at deploy (all approved groups + bots via generateStaticParams below)
// + background refresh every 5 minutes (ISR): Google sees stable server HTML like
// /best-telegram-groups, while new groups, view counts, stats and ads stay fresh.
export const revalidate = 300;
export const dynamicParams = true;

export async function generateStaticParams() {
  try {
    await connectDB();
    const [groups, bots] = await Promise.all([
      Group.find({ status: 'approved', premiumOnly: { $ne: true }, category: { $ne: 'Hentai' } })
        .select('slug').lean(),
      Bot.find({ status: 'approved' }).select('slug').lean(),
    ]);
    const slugs = [
      ...(groups as any[]).map((g) => g.slug),
      ...(bots as any[]).map((b) => b.slug),
    ].filter(Boolean);
    return slugs.map((slug: string) => ({ slug }));
  } catch {
    return [];
  }
}

const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://erogramx.com';
const PLACEHOLDER_REL = process.env.NEXT_PUBLIC_PLACEHOLDER_IMAGE_URL || '/assets/placeholder-no-image.png';
const PLACEHOLDER_ABS = PLACEHOLDER_REL.startsWith('http') ? PLACEHOLDER_REL : `${BASE_URL}/assets/placeholder-no-image.png`;

async function getSubmissionTool(slug: string): Promise<AINsfwTool | null> {
  try {
    await connectDB();
    const alt = invertToolSlug(slug);
    const slugQuery = alt && alt !== slug ? { $in: [slug, alt] } : slug;
    const d = await AINsfwSubmission.findOne({ slug: slugQuery, status: 'approved', paymentStatus: 'paid' }).lean() as any;
    if (!d) return null;
    return {
      slug: toolSlug(d.category, d.name), name: d.name, category: d.category, vendor: d.vendor || d.name,
      description: d.description, image: d.image || '/assets/image.jpg', tags: d.tags || [],
      subscription: d.subscription || '', payment: d.payment || [],
      tryNowUrl: d.tryNowUrl || d.websiteUrl, sourceUrl: d.websiteUrl,
    };
  } catch { return null; }
}

function safeImageUrl(img: unknown, fallback: string): string {
  return (typeof img === 'string' && img.startsWith('https://')) ? img : fallback;
}

const RANKING_COVER_QUERIES: Array<{ href: string; category?: string; country?: string }> = [
  { href: '/best-telegram-groups/blowjob', category: 'Blowjob' },
  { href: '/best-telegram-groups/onlyfans', category: 'Onlyfans' },
  { href: '/best-telegram-groups/milf', category: 'MILF' },
  { href: '/best-telegram-groups/big-ass', category: 'Big Ass' },
  { href: '/best-telegram-groups/feet', category: 'Feet' },
  { href: '/best-telegram-groups/fetish', category: 'Fetish' },
  { href: '/best-telegram-groups/asian', category: 'Asian' },
  { href: '/best-telegram-groups/country/china', country: 'China' },
  { href: '/best-telegram-groups/anal', category: 'Anal' },
  { href: '/groups' },
  { href: '/best-telegram-groups/country/uk', country: 'UK' },
  { href: '/es/best-telegram-groups/milf', category: 'MILF' },
];

async function getRankingCoverImages(): Promise<Record<string, string>> {
  try {
    await connectDB();
    const out: Record<string, string> = {};
    await Promise.all(RANKING_COVER_QUERIES.map(async ({ href, ...filter }) => {
      const doc = await Group.findOne({
        status: 'approved',
        premiumOnly: { $ne: true },
        ...(Object.keys(filter).length > 0 ? filter : {}),
        image: { $regex: /^https/i },
      })
        .sort({ views: -1 })
        .select('image')
        .lean() as { image?: string } | null;
      if (doc?.image) out[href] = doc.image;
    }));
    return out;
  } catch {
    return {};
  }
}

async function getVaultTeaser() {
  try {
    await connectDB();
    let groups = await Group.find({ showOnVaultTeaser: true, premiumOnly: true, status: 'approved', image: { $nin: [null, ''] }, memberCount: { $gte: 80000 } })
      .sort({ vaultTeaserOrder: 1 })
      .select('name image category categories country memberCount vaultTeaserOrder vaultCategories')
      .lean();

    if (groups.length > 12) {
      const shuffled = [...groups].sort(() => Math.random() - 0.5);
      groups = shuffled.slice(0, 12);
    }

    if (groups.length === 0) {
      groups = await Group.find({ premiumOnly: true, status: 'approved', image: { $nin: [null, ''] }, memberCount: { $gte: 80000 } })
        .sort({ memberCount: -1 })
        .limit(12)
        .select('name image category categories country memberCount vaultCategories')
        .lean();
    }

    return (groups as any[]).map(g => ({
      _id: g._id.toString(),
      name: (g.name || '') as string,
      image: (g.image || '') as string,
      category: (g.category || '') as string,
      country: (g.country || '') as string,
      memberCount: (g.memberCount || 0) as number,
      vaultCategories: (g as any).vaultCategories || [],
    }));
  } catch {
    return [];
  }
}

interface PageProps {
  params: Promise<{ slug: string }>;
}

type SimilarGroup = {
  _id: string;
  name: string;
  slug: string;
  category: string;
  categories: string[];
  country: string;
  description: string;
  image: string;
};

async function getGroup(slug: string, locale: string = 'en') {
  try {
    await connectDB();

    const group = await Group.findOne({ slug })
      .populate('createdBy', 'username showNicknameUnderGroups')
      .lean();

    if (!group) {
      return null;
    }

    const groupId = (group as any)._id;
    const isDeleted = (group as any).status === 'deleted';

    // Only increment view count for non-deleted groups
    // Views are counted by the client ping (trackEntityView) — the page is
    // ISR-cached, so a server-side increment would only fire once per rebuild.

    // Background update of member count if stale (older than 24h)
    const lastUpdate = (group as any).memberCountUpdatedAt ? new Date((group as any).memberCountUpdatedAt) : new Date(0);
    const now = new Date();
    if ((now.getTime() - lastUpdate.getTime()) > 24 * 60 * 60 * 1000 && (group as any).telegramLink) {
      getTelegramMemberCount((group as any).telegramLink).then(count => {
        if (count !== null) {
          Group.findByIdAndUpdate(groupId, {
            memberCount: count,
            memberCountUpdatedAt: now
          }).catch(err => console.error('Error updating member count:', err));
        }
      }).catch(err => console.error('Error fetching member count:', err));
    }

    // Fetch latest reviews
    const reviews = await Post.find({
      groupId: groupId,
      status: 'approved'
    })
      .sort({ createdAt: -1 })
      .limit(5)
      .select('authorName content rating createdAt')
      .lean();

    const isPremium = (group as any).premiumOnly === true;

    const rawCats = (group as any).categories;
    const categories = rawCats?.length ? rawCats : [(group as any).category, (group as any).country].filter(Boolean);

    const descField = locale === 'de' ? 'description_de' : locale === 'es' ? 'description_es' : '';
    const localizedDesc = descField && (group as any)[descField] ? (group as any)[descField] : (group as any).description;

    const result = {
      _id: (group as any)._id.toString(),
      name: (group as any).name,
      slug: (group as any).slug,
      category: (group as any).category,
      categories,
      country: (group as any).country,
      telegramLink: isPremium ? '' : (group as any).telegramLink,
      description: localizedDesc,
      image: safeImageUrl((group as any).image, PLACEHOLDER_REL),
      views: (group as any).views || 0,
      memberCount: (group as any).memberCount || 0,
      createdAt: (group as any).createdAt,
      status: (group as any).status as string,
      premiumOnly: isPremium,
      linkedCreatorSlug: (group as any).linkedCreatorSlug || '',
      reviews: reviews.map((r: any) => ({
        _id: r._id.toString(),
        authorName: r.authorName || 'Anonymous',
        content: r.content,
        rating: r.rating,
        createdAt: r.createdAt
      })),
      createdBy: (group as any).createdBy ? {
        username: (group as any).createdBy.username,
        showNicknameUnderGroups: (group as any).createdBy.showNicknameUnderGroups
      } : null,
      hasTranslations: !!((group as any).description_de?.trim() || (group as any).description_es?.trim()),
      paidBoost: !!(group as any).paidBoost,
      paidBoostStars: (group as any).paidBoostStars ?? null,
      boosted: !!(group as any).boosted,
      boostExpiresAt: (group as any).boostExpiresAt ? new Date((group as any).boostExpiresAt).toISOString() : null,
    };

    return result;
  } catch (error: any) {
    console.error('Error fetching group:', error);
    return null;
  }
}

async function getBot(slug: string, locale: string = 'en') {
  try {
    await connectDB();

    const bot = await Bot.findOne({ slug })
      .populate('createdBy', 'username showNicknameUnderGroups')
      .lean();

    if (!bot) {
      return null;
    }

    // Views are counted by the client ping (trackEntityView) — ISR-cached page.
    const botId = (bot as any)._id;

    // Background update of member count if stale (older than 24h)
    const lastUpdate = (bot as any).memberCountUpdatedAt ? new Date((bot as any).memberCountUpdatedAt) : new Date(0);
    const now = new Date();
    if ((now.getTime() - lastUpdate.getTime()) > 24 * 60 * 60 * 1000 && (bot as any).telegramLink) {
      getTelegramMemberCount((bot as any).telegramLink).then(count => {
        if (count !== null) {
          Bot.findByIdAndUpdate(botId, {
            memberCount: count,
            memberCountUpdatedAt: now
          }).catch(err => console.error('Error updating member count:', err));
        }
      }).catch(err => console.error('Error fetching member count:', err));
    }

    // Fetch latest reviews
    const reviews = await Post.find({
      groupId: botId,
      status: 'approved'
    })
      .sort({ createdAt: -1 })
      .limit(5)
      .select('authorName content rating createdAt')
      .lean();

    const rawBotCats = (bot as any).categories;
    const botCategories = rawBotCats?.length ? rawBotCats : [(bot as any).category, (bot as any).country].filter(Boolean);

    const botDescField = locale === 'de' ? 'description_de' : locale === 'es' ? 'description_es' : '';
    const localizedBotDesc = botDescField && (bot as any)[botDescField] ? (bot as any)[botDescField] : (bot as any).description;

    const result = {
      _id: (bot as any)._id.toString(),
      name: (bot as any).name,
      slug: (bot as any).slug,
      category: (bot as any).category,
      categories: botCategories,
      country: (bot as any).country,
      telegramLink: (bot as any).telegramLink,
      description: localizedBotDesc,
      image: safeImageUrl((bot as any).image, PLACEHOLDER_REL),
      views: (bot as any).views || 0,
      clickCount: (bot as any).clickCount || 0,
      memberCount: (bot as any).memberCount || 0,
      createdAt: (bot as any).createdAt,
      reviews: reviews.map((r: any) => ({
        _id: r._id.toString(),
        authorName: r.authorName || 'Anonymous',
        content: r.content,
        rating: r.rating,
        createdAt: r.createdAt
      })),
      createdBy: (bot as any).createdBy ? {
        username: (bot as any).createdBy.username,
        showNicknameUnderGroups: (bot as any).createdBy.showNicknameUnderGroups
      } : null,
      hasTranslations: !!((bot as any).description_de?.trim() || (bot as any).description_es?.trim()),
      paidBoost: !!(bot as any).paidBoost,
      paidBoostStars: (bot as any).paidBoostStars ?? null,
      boosted: !!(bot as any).boosted,
      boostExpiresAt: (bot as any).boostExpiresAt ? new Date((bot as any).boostExpiresAt).toISOString() : null,
    };

    return result;
  } catch (error: any) {
    console.error('Error fetching bot:', error);
    return null;
  }
}

async function getRandomSimilarGroups(currentGroupId: string, category?: string): Promise<SimilarGroup[]> {
  try {
    await connectDB();

    const currentObjectId = new mongoose.Types.ObjectId(currentGroupId);

    // First try to find groups in the same category
    let matchStage: any = {
      status: 'approved',
      isAdvertisement: { $ne: true },
      premiumOnly: { $ne: true },
      _id: { $ne: currentObjectId },
    };

    if (category) {
      matchStage.$or = [{ categories: category }, { category: category }];
    }

    let groups = await Group.aggregate([
      { $match: matchStage },
      { $sample: { size: 6 } },
      {
        $project: {
          _id: 1,
          name: 1,
          slug: 1,
          category: 1,
          categories: 1,
          country: 1,
          description: 1,
          image: 1,
        },
      },
    ]);

    // If not enough groups in same category, fill with random groups
    if (groups.length < 6) {
      const existingIds = [currentObjectId, ...groups.map((g: any) => g._id)];
      const needed = 6 - groups.length;

      const randomGroups = await Group.aggregate([
        {
          $match: {
            status: 'approved',
            isAdvertisement: { $ne: true },
            premiumOnly: { $ne: true },
            _id: { $nin: existingIds },
          },
        },
        { $sample: { size: needed } },
        {
          $project: {
            _id: 1,
            name: 1,
            slug: 1,
            category: 1,
            categories: 1,
            country: 1,
            description: 1,
            image: 1,
          },
        },
      ]);

      groups = [...groups, ...randomGroups];
    }

    return groups.map((g: any) => {
      const cats = g.categories?.length ? g.categories : [g.category, g.country].filter(Boolean);
      return {
        _id: g._id.toString(),
        name: String(g.name || '').slice(0, 150),
        slug: String(g.slug || '').slice(0, 100),
        category: String(g.category || '').slice(0, 50),
        categories: cats,
        country: String(g.country || '').slice(0, 50),
        description: String(g.description || '').slice(0, 220),
        image: safeImageUrl(g.image, PLACEHOLDER_REL),
      };
    });
  } catch (error: any) {
    console.error('Error fetching similar groups:', error);
    return [];
  }
}

async function getRandomSimilarBots(currentBotId: string): Promise<SimilarGroup[]> {
  try {
    await connectDB();

    const currentObjectId = new mongoose.Types.ObjectId(currentBotId);

    const bots = await Bot.aggregate([
      {
        $match: {
          status: 'approved',
          isAdvertisement: { $ne: true },
          _id: { $ne: currentObjectId },
        },
      },
      { $sample: { size: 6 } },
      {
        $project: {
          _id: 1,
          name: 1,
          slug: 1,
          category: 1,
          categories: 1,
          country: 1,
          description: 1,
          image: 1,
        },
      },
    ]);

    return bots.map((b: any) => {
      const cats = b.categories?.length ? b.categories : [b.category, b.country].filter(Boolean);
      return {
        _id: b._id.toString(),
        name: String(b.name || '').slice(0, 150),
        slug: String(b.slug || '').slice(0, 100),
        category: String(b.category || '').slice(0, 50),
        categories: cats,
        country: String(b.country || '').slice(0, 50),
        description: String(b.description || '').slice(0, 220),
        image: safeImageUrl(b.image, PLACEHOLDER_REL),
      };
    });
  } catch (error: any) {
    console.error('Error fetching similar bots:', error);
    return [];
  }
}

async function getGroupReviewStats(groupId: string) {
  try {
    await connectDB();

    const reviews = await Post.find({
      groupId: groupId,
      status: 'approved'
    }).select('rating').lean();

    if (reviews.length === 0) {
      return null;
    }

    const totalRating = reviews.reduce((sum, review) => sum + review.rating, 0);
    const averageRating = totalRating / reviews.length;

    return {
      ratingCount: reviews.length,
      ratingValue: Math.round(averageRating * 10) / 10, // Round to 1 decimal place
    };
  } catch (error: any) {
    console.error('Error fetching group review stats:', error);
    return null;
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  if (isBlacklistedPublicPathSegment(slug)) {
    notFound();
  }
  const locale = await getLocale();
  // Static-safe canonical: derive from slug + locale (BTG pattern), not the request path.
  const pathname = localePath(`/${slug}`, locale);

  const exploreListing = await resolveExploreListingByRootSlug(slug);
  if (exploreListing) {
    const listingPath = exploreSiteListingPath(exploreListing.slug, exploreListing.categorySlug);
    const listingPathname = localePath(listingPath, locale);
    const url = `${BASE_URL}${listingPathname}`;
    const title = `${exploreListing.name} - Visit Porn Website`;
    const description = resolveEntityMetaDescription(
      '',
      exploreListing.description,
      buildExploreListingMetaDescription({
        name: exploreListing.name,
        slug: exploreListing.slug,
        categoryTitle: exploreListing.categoryTitle,
      }),
    );
    return {
      title,
      description,
      keywords: `porn website, ${exploreListing.name}, adult website, ${exploreListing.categoryTitle}, porn site, erotic sites, adult listings`,
      other: { rating: 'adult' },
      alternates: { canonical: url },
      ...buildSocialMeta({
        title,
        description,
        url,
        type: 'website',
        image: exploreListing.image,
        imageAlt: `${exploreListing.name} - Porn Website`,
      }),
    };
  }

  // Try to find a group first
  const group = await getGroup(slug, locale);
  if (group) {
    if (group.premiumOnly) {
      return {
        title: 'Premium Content',
        robots: { index: false, follow: false },
      };
    }

    if (group.category === 'Hentai') {
      return {
        title: group.name,
        robots: { index: false, follow: false },
      };
    }

    const groupUrl = `${BASE_URL}${pathname}`;

    // Title comes from the database (user-submitted content)
    const ogTitle = `${group.name} - Join Porn Telegram Group`;

    // Description prefers the master list (generated + injected).
    // Falls back to the entity's own description if no master entry yet.
    const masterDesc = getGroupMetaDescription(group.slug, locale);
    const description = resolveEntityMetaDescription(
      masterDesc,
      group.description,
      buildGroupListingMetaDescription({
        name: group.name,
        slug: group.slug,
        memberCount: group.memberCount,
        categories: group.categories,
        category: group.category,
        country: group.country,
        locale,
      }),
    );

    return {
      // Root layout already appends "| EROGRAMX.com" via `metadata.title.template`.
      title: ogTitle,
      description,
      keywords: `NSFW telegram group, ${group.name}, adult telegram community, ${(group.categories || [group.category, group.country].filter(Boolean)).join(', ')}, telegram chat, erotic groups, adult messaging`,
      other: {
        rating: 'adult',
      },
      alternates: {
        canonical: groupUrl,
      },
      ...buildSocialMeta({
        title: ogTitle,
        description,
        url: groupUrl,
        type: 'website',
        image: safeImageUrl(group.image, PLACEHOLDER_ABS),
        imageAlt: `${group.name} - NSFW Telegram Group`,
      }),
    };
  }

  // If no group found, try to find a bot
  const bot = await getBot(slug, locale);
  if (bot) {
    const botUrl = `${BASE_URL}${pathname}`;

    const botTitle = `${bot.name} - Use Porn Telegram Bot`;

    // Description from master list (preferred), title from DB
    const masterBotDesc = getBotMetaDescription(bot.slug, locale);
    const finalDescription = resolveEntityMetaDescription(
      masterBotDesc,
      bot.description,
      buildBotListingMetaDescription({
        name: bot.name,
        slug: bot.slug,
        categories: bot.categories,
        category: bot.category,
        country: bot.country,
        locale,
      }),
    );

    return {
      title: botTitle,
      description: finalDescription,
      keywords: `NSFW telegram bot, ${bot.name}, adult telegram bot, ${(bot.categories || [bot.category, bot.country].filter(Boolean)).join(', ')}, telegram bot, erotic bots, adult bot`,
      alternates: {
        canonical: botUrl,
      },
      ...buildSocialMeta({
        title: botTitle,
        description: finalDescription,
        url: botUrl,
        type: 'website',
        image: safeImageUrl(bot.image, PLACEHOLDER_ABS),
        imageAlt: `${bot.name} - NSFW Telegram Bot`,
      }),
    };
  }

  // If neither found, try AI NSFW tool (static list, then DB submissions)
  const aiTool = getToolBySlug(slug) || await getSubmissionTool(slug);
  if (aiTool) {
    permanentRedirect(`/ainsfw/${aiTool.slug}`);
  }

  // If nothing found
  const notFoundTitle = 'Not Found - Discover Porn Telegram Communities';
  const notFoundDescription = 'The requested NSFW Telegram community or bot could not be found. Discover thousands of adult communities and bots on Erogram.pro.';
  return {
    title: notFoundTitle,
    description: notFoundDescription,
    ...buildSocialMeta({
      title: notFoundTitle,
      description: notFoundDescription,
      url: CANONICAL_BASE,
      type: 'website',
    }),
  };
}

export default async function JoinPage({ params }: PageProps) {
  // Static like /best-telegram-groups: no per-request device detection.
  // The client re-detects mobile/Telegram on mount, so defaults are safe.
  const isMobile = false;
  const isTelegram = false;

  const { slug } = await params;
  if (isBlacklistedPublicPathSegment(slug)) {
    notFound();
  }
  const locale = await getLocale();

  const exploreListing = await resolveExploreListingByRootSlug(slug);
  if (exploreListing) {
    const visitRel = await resolveExploreListingVisitRel(exploreListing.slug);
    const alternatives = getExploreSiteAlternatives(exploreListing.slug, 40, exploreListing.categorySlug);
    const pageUrl = `${BASE_URL}${exploreSiteListingPath(exploreListing.slug, exploreListing.categorySlug)}`;
    const pageName = `${exploreListing.name} - Visit Porn Website`;
    const breadcrumbJsonLd = {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: BASE_URL },
        { '@type': 'ListItem', position: 2, name: 'Porn Websites', item: `${BASE_URL}/best-porn` },
        { '@type': 'ListItem', position: 3, name: exploreListing.name, item: pageUrl },
      ],
    };
    const webPageJsonLd = {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: pageName,
      description: exploreListing.description || `Visit ${exploreListing.name}.`,
      url: pageUrl,
      isPartOf: {
        '@type': 'WebSite',
        name: 'Erogram',
        url: BASE_URL,
      },
    };
    const organizationJsonLd = {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: exploreListing.name,
      description: exploreListing.description,
      url: pageUrl,
      ...(exploreListing.externalUrl ? { sameAs: exploreListing.externalUrl } : {}),
      image: exploreListing.image || PLACEHOLDER_ABS,
      memberOf: {
        '@type': 'WebSite',
        name: 'Erogram',
        url: BASE_URL,
      },
    };
    return (
      <>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(webPageJsonLd) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }} />
        <ExploreSiteListingClient listing={exploreListing} alternatives={alternatives} visitRel={visitRel} />
      </>
    );
  }

  // Try to find a group first
  const group = await getGroup(slug, locale);
  if (group) {
    const similarGroups = await getRandomSimilarGroups(group._id, group.category);
    const reviewData = await getCreatorReviews(group.slug);
    const reviewStats = reviewData.count > 0
      ? { ratingCount: reviewData.count, ratingValue: reviewData.avg }
      : null;
    const pageUrl = `${BASE_URL}/${group.slug}`;
    const breadcrumbJsonLd = {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Home',
          item: BASE_URL,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Groups',
          item: `${BASE_URL}/groups`,
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: group.name,
          item: pageUrl,
        },
      ],
    };

    const webPageJsonLd: Record<string, any> = {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: `${group.name} - Join NSFW Telegram Group`,
      description: group.description || `Join ${group.name} on Telegram.`,
      url: pageUrl,
      isPartOf: {
        '@type': 'WebSite',
        name: 'Erogram',
        url: BASE_URL,
      },
    };

    const organizationJsonLd: Record<string, any> = {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: group.name,
      description: group.description,
      url: pageUrl,
      ...(group.telegramLink ? { sameAs: group.telegramLink } : {}),
      image: safeImageUrl(group.image, PLACEHOLDER_ABS),
      ...(group.createdAt ? { foundingDate: new Date(group.createdAt).getFullYear().toString() } : {}),
      memberOf: {
        '@type': 'WebSite',
        name: 'Erogram',
        url: BASE_URL,
      },
    };

    // Add aggregate rating if reviews exist
    if (reviewStats) {
      organizationJsonLd.aggregateRating = {
        '@type': 'AggregateRating',
        ratingValue: reviewStats.ratingValue,
        reviewCount: reviewStats.ratingCount,
        bestRating: 5,
        worstRating: 1,
      };
    }

    const [joinCtaCampaigns, topBannerCampaigns, vaultTeaser, featuredCreators, rankingCoverImages, joinFeaturedOfCreator, trendingTools] = await Promise.all([
      getActiveCampaigns('join-cta'),
      getActiveCampaigns('top-banner', { page: 'group', device: isMobile ? 'mobile' : 'desktop' }),
      getVaultTeaser(),
      getTrendingCreators().catch(() => []),
      getRankingCoverImages(),
      getHomeFeaturedOfCreator(),
      getAinsfwTrending(),
    ]);
    const joinCtaCampaign = joinCtaCampaigns[0] ?? null;
    const topBannerForPage =
      topBannerCampaigns.length > 0 && topBannerCampaigns[0].creative ? topBannerCampaigns : [];
    // Trending creators are only a fallback when no agnostic sidebar ads are assigned.
    const sidebarCreators = featuredCreators;

    return (
      <>
        {/* Strip all structured data for premium-only groups to prevent any SEO signal leakage */}
        {!group.premiumOnly && (
          <>
            <script
              type="application/ld+json"
              dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
            />
            <script
              type="application/ld+json"
              dangerouslySetInnerHTML={{ __html: JSON.stringify(webPageJsonLd) }}
            />
            <script
              type="application/ld+json"
              dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }}
            />
          </>
        )}
        <JoinClient entity={group} type="group" similarGroups={similarGroups} initialIsMobile={isMobile} initialIsTelegram={isTelegram} joinCtaCampaign={joinCtaCampaign} topBannerCampaigns={topBannerForPage} isDeleted={group.status === 'deleted'} vaultTeaser={vaultTeaser} featuredCreators={sidebarCreators} rankingCoverImages={rankingCoverImages} joinFeaturedOfCreator={joinFeaturedOfCreator} trendingTools={trendingTools} aiNsfwBlock={group.premiumOnly ? null : await getTopAiNsfwBlock()} />
      </>
    );
  }

  // If no group found, try to find a bot
  const bot = await getBot(slug, locale);
  if (bot) {
    const pageUrl = `${BASE_URL}/${bot.slug}`;
    const breadcrumbJsonLd = {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Home',
          item: BASE_URL,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Bots',
          item: `${BASE_URL}/bots`,
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: bot.name,
          item: pageUrl,
        },
      ],
    };

    const webPageJsonLd: Record<string, any> = {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: `${bot.name} - Use NSFW Telegram Bot`,
      description: bot.description || `Use ${bot.name} on Telegram.`,
      url: pageUrl,
      isPartOf: {
        '@type': 'WebSite',
        name: 'Erogram',
        url: BASE_URL,
      },
    };

    const softwareApplicationJsonLd: Record<string, any> = {
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: bot.name,
      description: bot.description,
      url: pageUrl,
      applicationCategory: 'EntertainmentApplication',
      operatingSystem: 'Telegram',
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
      },
      provider: {
        '@type': 'WebSite',
        name: 'Erogram',
        url: BASE_URL,
      },
      image: safeImageUrl(bot.image, PLACEHOLDER_ABS),
      ...(bot.createdAt ? { datePublished: new Date(bot.createdAt).toISOString().split('T')[0] } : {}),
      ...(bot.clickCount > 0 ? {
        aggregateRating: {
          '@type': 'AggregateRating',
          ratingValue: Math.min(5, Math.round((3.5 + (Math.log10(Math.max(bot.clickCount, 1)) / 5) * 1.5) * 10) / 10),
          ratingCount: bot.clickCount,
          bestRating: 5,
          worstRating: 1,
        },
      } : {}),
    };

    const [joinCtaCampaigns2, topBannerCampaigns2, vaultTeaser2, featuredCreators2, botStatsData] = await Promise.all([
      getActiveCampaigns('join-cta'),
      getActiveCampaigns('top-banner', { page: 'bot', device: isMobile ? 'mobile' : 'desktop' }),
      getVaultTeaser(),
      getTrendingCreators().catch(() => []),
      getBotStats(bot.slug),
    ]);
    const joinCtaCampaign = joinCtaCampaigns2[0] ?? null;
    const topBannerForPage =
      topBannerCampaigns2.length > 0 && topBannerCampaigns2[0].creative ? topBannerCampaigns2 : [];
    const sidebarCreators2 = featuredCreators2;

    return (
      <>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(webPageJsonLd) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareApplicationJsonLd) }}
        />
        <JoinClient entity={bot} type="bot" similarGroups={[]} initialIsMobile={isMobile} initialIsTelegram={isTelegram} joinCtaCampaign={joinCtaCampaign} topBannerCampaigns={topBannerForPage} vaultTeaser={vaultTeaser2} featuredCreators={sidebarCreators2} botStats={botStatsData} />
      </>
    );
  }

  // If neither found, try AI NSFW tool (static list, then DB submissions)
  const aiTool = getToolBySlug(slug) || await getSubmissionTool(slug);
  if (aiTool) {
    permanentRedirect(`/ainsfw/${aiTool.slug}`);
  }

  // If nothing found, show not found
  notFound();
}
