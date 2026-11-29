import { getLegacyToolSlugRedirect } from '@/app/ainsfw/data';
import type { AINsfwTool } from '@/app/ainsfw/types';
import type { ExploreSite } from '@/lib/explore/topPornSitesData';

function nameToken(name: string): string {
  return name.toLowerCase().split('.')[0].replace(/[^a-z0-9]+/g, '');
}

/** Match a porn-site row to a real AI tool. Names must match exactly so a Telegram bot is not treated as the tool. */
export function findCatalogToolForSite(site: ExploreSite, tools: AINsfwTool[]): AINsfwTool | undefined {
  const slug = site.url.match(/\/ainsfw\/([^/?#]+)/)?.[1];
  if (slug) {
    const direct = tools.find((tool) => tool.slug === slug);
    if (direct) return direct;
    const legacy = getLegacyToolSlugRedirect(slug);
    if (legacy) {
      const redirected = tools.find((tool) => tool.slug === legacy);
      if (redirected) return redirected;
    }
    const bySlug = tools.filter((tool) => {
      const token = nameToken(tool.name);
      return token.length >= 6 && slug.replace(/-/g, '').includes(token);
    });
    if (bySlug.length === 1) return bySlug[0];
  }

  const siteToken = nameToken(site.name);
  if (siteToken.length < 4) return undefined;
  const hits = tools.filter((tool) => nameToken(tool.name) === siteToken);
  return hits.length === 1 ? hits[0] : undefined;
}

/** Green tool page. Returns null when this row is not an AI tool (bots stay out of these lists). */
export function linkSiteToAinsfwTool(site: ExploreSite, tools: AINsfwTool[]): ExploreSite | null {
  const tool = findCatalogToolForSite(site, tools);
  if (!tool) return site.url.startsWith('/ainsfw/') ? site : null;

  const green = `/ainsfw/${tool.slug}`;
  const outbound = (site.externalUrl || (site.url.startsWith('http') ? site.url : '')).trim();
  if (site.url === green && !site.openInNewTab) return site;
  return {
    ...site,
    url: green,
    ...(outbound ? { externalUrl: outbound } : {}),
    openInNewTab: false,
  };
}

export function keepAinsfwToolSites(sites: ExploreSite[], tools: AINsfwTool[]): ExploreSite[] {
  return sites.flatMap((site) => {
    const next = linkSiteToAinsfwTool(site, tools);
    return next ? [next] : [];
  });
}
