import type { ToolStatsData } from '@/lib/actions/ainsfw';

/**
 * List pages (hub, categories) only show a short card per tool, but were sending
 * every tool's full description in 3 languages plus admin-only stats fields to
 * the browser (~880 KB of HTML on /ainsfw). These helpers keep only what the
 * cards use. Tool detail pages are unaffected.
 */

const CARD_DESCRIPTION_WORDS = 30; // cards show 18 words

export function slimTool<T>(tool: T): T {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { description_de, description_es, description_pt, ...rest } = tool as Record<string, unknown>;
  if (typeof rest.description === 'string') {
    const words = rest.description.trim().split(/\s+/);
    if (words.length > CARD_DESCRIPTION_WORDS) {
      rest.description = words.slice(0, CARD_DESCRIPTION_WORDS).join(' ') + '…';
    }
  }
  return rest as T;
}

export function slimTools<T>(tools: T[]): T[] {
  return tools.map(slimTool);
}

/** Keep only the stats fields that list cards read. */
export function slimStats(map: Record<string, ToolStatsData>): Record<string, ToolStatsData> {
  const out: Record<string, ToolStatsData> = {};
  for (const [slug, s] of Object.entries(map)) {
    if (!s) continue;
    out[slug] = {
      upvotes: s.upvotes,
      downvotes: s.downvotes,
      featured: s.featured,
      reviews: s.reviews ?? [],
      ...(s.campaignId ? { campaignId: s.campaignId } : {}),
      ...(s.verified ? { verified: s.verified } : {}),
      ...(s.imageOverride ? { imageOverride: s.imageOverride } : {}),
      ...(s.coverManaged ? { coverManaged: s.coverManaged } : {}),
      ...(s.galleryManaged ? { galleryManaged: s.galleryManaged } : {}),
      ...(s.customGallery?.length ? { customGallery: s.customGallery } : {}),
      ...(s.hiddenGalleryUrls?.length ? { hiddenGalleryUrls: s.hiddenGalleryUrls } : {}),
      ...(s.previewVideoUrl ? { previewVideoUrl: s.previewVideoUrl } : {}),
    };
  }
  return out;
}
