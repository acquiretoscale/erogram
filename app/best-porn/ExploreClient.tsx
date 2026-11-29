'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import { EXPLORE_CATEGORIES, type ExploreCategory, type ExploreSite } from '@/lib/explore/topPornSitesData';
import { exploreMascotFallbackSrc, exploreMascotSrc } from '@/lib/explore/mascotIcons';
import { pickLabelForFirstPick } from '@/lib/explore/pickLabels';
import { exploreSiteKey } from '@/lib/explore/siteKey';
import { addExploreSite, approveExploreDraft, listExploreDrafts, loadExploreCategoriesForAdmin, removeExploreSite, saveExploreCategoryOrder, setExploreCategoryListed } from '@/lib/actions/exploreAdmin';
import { isExploreCategoryListed } from '@/lib/explore/applyExploreAdmin';
import { exploreListIconSrc } from '@/lib/explore/siteIconDomain';
import { exploreSiteOutboundRel } from '@/lib/explore/exploreOutboundRel';

const ACCENT = '#c0392f';
const FEATURED_PREVIEW = 10;
const DEFAULT_PREVIEW = 10;
const MASCOT_SIZE = 52;
const ROW_HEIGHT = 40;
const FEATURED_ROW_HEIGHT = 54;

const FEATURED_SLUGS = new Set([
  'best-premium-porn',
  'best-live-sex-cams',
  'best-ai-porn-sites',
  'best-vr-porn',
]);

const CATEGORY_GROUPS: string[][] = [
  ['best-premium-porn', 'best-live-sex-cams', 'best-ai-porn-sites', 'best-vr-porn'],
  ['best-telegram-porn-bots', 'best-ai-porn-generator-sites', 'best-ai-companion-websites'],
  ['best-live-asian-sex-cams', 'best-asian-porn-sites', 'best-premium-asian-porn-sites', 'best-uncensored-jav-porn-websites'],
  [
    'best-lesbian-porn-sites',
    'best-premium-lesbian-porn-site',
    'best-porn-for-women-sites',
    'best-premium-porn-for-women',
  ],
  ['best-premium-fetish-porn-sites', 'best-feet-porn-sites', 'best-premium-amateur-porn-site'],
  [
    'best-free-cam-girl-video-sites',
    'best-sex-chat',
    'best-escorts',
    'best-hookup',
  ],
  [
    'best-sex-toys-websites',
    'best-sex-dolls-brands',
    'best-buy-used-panties',
    'best-male-enhancement',
  ],
];

function isInternalExploreUrl(url: string): boolean {
  return url.startsWith('/');
}

const AI_TOOL_LISTS = new Set([
  'best-ai-porn-sites',
  'best-ai-porn-generator-sites',
  'best-ai-companion-websites',
]);

function outboundHref(site: ExploreSite): string {
  return site.externalUrl ?? site.url;
}

/** AI rows open the green tool page. The featured #1 opens the advertiser link. */
function featuredHref(site: ExploreSite, categorySlug: string, firstPick = false): string {
  if (AI_TOOL_LISTS.has(categorySlug) && site.url.startsWith('/ainsfw/')) {
    if (firstPick && site.externalUrl?.startsWith('http')) return site.externalUrl;
    return site.url;
  }
  return outboundHref(site);
}

function listingHref(site: ExploreSite): string {
  if (isInternalExploreUrl(site.url)) return site.url;
  return site.externalUrl ?? site.url;
}

function opensOutboundInNewTab(site: ExploreSite): boolean {
  return Boolean(site.externalUrl) || site.openInNewTab || !isInternalExploreUrl(outboundHref(site));
}

function showDetailIcon(site: ExploreSite): boolean {
  return Boolean(site.externalUrl && isInternalExploreUrl(site.url));
}

function groupCategories(categories: ExploreCategory[]): ExploreCategory[][] {
  const bySlug = new Map(categories.map((category) => [category.slug, category]));
  const used = new Set<string>();
  const groups: ExploreCategory[][] = [];

  for (const slugs of CATEGORY_GROUPS) {
    const row = slugs
      .map((slug) => bySlug.get(slug))
      .filter((category): category is ExploreCategory => Boolean(category));
    row.forEach((category) => used.add(category.slug));
    if (row.length > 0) groups.push(row);
  }

  const leftover = categories.filter((category) => !used.has(category.slug));
  if (leftover.length > 0) groups.push(leftover);
  return groups;
}

function featuredIndexBefore(sites: ExploreSite[], index: number): number {
  return sites.slice(0, index).filter((site) => site.featured).length;
}

function SiteFavicon({ site, large = false }: { site: ExploreSite; large?: boolean }) {
  const [imageFailed, setImageFailed] = useState(false);
  const src = !imageFailed ? exploreListIconSrc(site) : '';
  const size = large ? 32 : 24;

  if (!src) {
    return (
      <span
        className={`shrink-0 rounded-md border border-gray-200 bg-gray-100 flex items-center justify-center font-black text-gray-500 ${
          large ? 'w-8 h-8 text-[13px]' : 'w-6 h-6 text-[11px]'
        }`}
        aria-hidden
      >
        {site.name.charAt(0).toUpperCase()}
      </span>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      className={`shrink-0 rounded-md border border-gray-200 bg-white object-cover ${
        large ? 'w-8 h-8' : 'w-6 h-6'
      }`}
      onError={() => setImageFailed(true)}
    />
  );
}

function RowEditLink({ site }: { site: ExploreSite }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    setOn(localStorage.getItem('isAdmin') === 'true' || localStorage.getItem('isPublisher') === 'true');
  }, []);
  if (!on || !isInternalExploreUrl(site.url)) return null;
  const join = site.url.includes('?') ? '&' : '?';
  return (
    <Link href={`${site.url}${join}edit=1`} className="shrink-0 text-[9px] font-black uppercase tracking-wide text-[#c0392f] px-1">
      Edit
    </Link>
  );
}

function SiteNameLink({ site, featured = false }: { site: ExploreSite; featured?: boolean }) {
  const className = featured
    ? 'min-w-0 text-[16px] font-black leading-tight text-gray-900 hover:text-[#c0392f] transition-colors truncate'
    : 'min-w-0 text-[15px] font-semibold leading-tight text-gray-900 hover:text-[#c0392f] transition-colors truncate';
  const href = listingHref(site);
  const leaveSite = !isInternalExploreUrl(href);

  if (leaveSite && opensOutboundInNewTab(site)) {
    return (
      <a href={href} target="_blank" rel={exploreSiteOutboundRel(site)} className={className}>
        {site.name}
      </a>
    );
  }

  return (
    <Link href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {site.name}
    </Link>
  );
}

function SiteDetailIcon({ site }: { site: ExploreSite }) {
  if (!showDetailIcon(site)) return null;

  return (
    <Link
      href={site.url}
      target="_blank"
      rel="noopener noreferrer"
      className="shrink-0 ml-1 p-1 rounded-md text-[#c0392f]/70 hover:text-[#c0392f] hover:bg-red-100/80 transition-all opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
      aria-label={`${site.name} details`}
    >
      <svg
        viewBox="0 0 24 24"
        width={18}
        height={18}
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <circle cx="11" cy="11" r="7" />
        <path d="M20 20l-3.5-3.5" />
      </svg>
    </Link>
  );
}

function AdminMoveButtons({
  index,
  total,
  onMove,
  onDelete,
  saving,
  deleting,
}: {
  index: number;
  total: number;
  onMove: (direction: 'up' | 'down') => void;
  onDelete: () => void;
  saving: boolean;
  deleting: boolean;
}) {
  return (
    <span className="shrink-0 flex items-center gap-1 ml-auto opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto transition-opacity">
      <button
        type="button"
        disabled={saving || deleting || index === 0}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onMove('up');
        }}
        className="w-5 h-4 flex items-center justify-center rounded text-[10px] font-black text-[#c0392f] bg-red-100 hover:bg-red-200 disabled:opacity-30"
        aria-label="Move up"
      >
        ↑
      </button>
      <button
        type="button"
        disabled={saving || deleting || index >= total - 1}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onMove('down');
        }}
        className="w-5 h-4 flex items-center justify-center rounded text-[10px] font-black text-[#c0392f] bg-red-100 hover:bg-red-200 disabled:opacity-30"
        aria-label="Move down"
      >
        ↓
      </button>
      <button
        type="button"
        disabled={saving || deleting}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onDelete();
        }}
        className="w-5 h-5 flex items-center justify-center rounded text-[11px] font-black text-white bg-[#c0392f] hover:opacity-90 disabled:opacity-30"
        aria-label="Remove listing"
      >
        ×
      </button>
    </span>
  );
}

function CategoryMascot({ categoryIndex }: { categoryIndex: number }) {
  const [src, setSrc] = useState(exploreMascotSrc(categoryIndex));

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      width={MASCOT_SIZE}
      height={MASCOT_SIZE}
      loading="lazy"
      decoding="async"
      className="shrink-0 object-contain drop-shadow-[0_0_14px_rgba(192,57,47,0.7)]"
      style={{ width: MASCOT_SIZE, height: MASCOT_SIZE }}
      onError={() => setSrc(exploreMascotFallbackSrc(categoryIndex))}
    />
  );
}

const ROOT_SEE_ALL_SLUG: Record<string, string> = {
  'best-live-asian-sex-cams': 'best-asian-sex-cams',
  'best-live-sex-cams': 'best-live-sex-cam-websites',
  'best-telegram-porn-bots': 'best-telegram-bots',
};

function seeAllHrefFor(slug: string): string | undefined {
  return `/${ROOT_SEE_ALL_SLUG[slug] || slug}`;
}

function FeaturedLeaderPreview({ site, categorySlug }: { site: ExploreSite; categorySlug: string }) {
  const href = featuredHref(site, categorySlug, true);
  const newTab = opensOutboundInNewTab(site);
  const pickLabel = pickLabelForFirstPick(categorySlug);
  const image = site.image;
  if (!image) return null;

  const inner = (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={image}
        alt={site.name}
        loading="lazy"
        className="absolute left-1/2 top-1.5 h-10 w-auto max-w-[50%] -translate-x-1/2 object-contain"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
      <div className="absolute bottom-0 left-0 right-0 px-2.5 py-1 flex items-end justify-between gap-2">
        <div className="min-w-0 text-left">
          <span className="block text-[9px] font-black tracking-[0.12em] uppercase text-white/70 leading-none">#1</span>
          <span className="block text-[13px] font-black leading-tight text-white truncate">{site.name}</span>
        </div>
        {pickLabel ? (
          <span className="shrink-0 text-[8px] font-black tracking-[0.08em] uppercase text-white bg-[#c0392f] px-1.5 py-0.5 rounded max-w-[92px] text-center leading-tight">
            {pickLabel}
          </span>
        ) : null}
      </div>
    </>
  );
  const className =
    'group relative block w-full h-[72px] overflow-hidden border-b border-[#c0392f]/20 bg-[#120606]';

  return (
    <a href={href} target="_blank" rel={newTab ? exploreSiteOutboundRel(site) : 'noopener noreferrer'} className={className}>
      {inner}
    </a>
  );
}

function CategoryCard({
  category,
  categoryIndex,
  previewLimit,
  isAdmin,
  seeAllHref,
  listed,
  onListedChange,
}: {
  category: ExploreCategory;
  categoryIndex: number;
  previewLimit: number;
  isAdmin: boolean;
  seeAllHref?: string;
  listed: boolean;
  onListedChange?: (slug: string, listed: boolean) => void;
}) {
  const router = useRouter();
  const [expanded, setExpanded] = useState(false);
  const [sites, setSites] = useState(category.sites);
  const [savingOrder, setSavingOrder] = useState(false);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState('');
  const [newName, setNewName] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [listingBusy, setListingBusy] = useState(false);

  useEffect(() => {
    setSites(category.sites);
  }, [category.sites]);

  const total = sites.length;
  const visible = expanded || total <= previewLimit ? sites : sites.slice(0, previewLimit);
  const previewHeight = visible.reduce(
    (sum, site) => sum + (site.featured ? FEATURED_ROW_HEIGHT : ROW_HEIGHT),
    12,
  );

  async function persistOrder(nextSites: ExploreSite[]) {
    const token = localStorage.getItem('token');
    if (!token) return;
    setSavingOrder(true);
    try {
      await saveExploreCategoryOrder(
        token,
        category.slug,
        nextSites.map((site) => exploreSiteKey(site)),
      );
      setSites(nextSites);
      router.refresh();
    } catch (e) {
      console.error('[explore] save order failed', e);
    } finally {
      setSavingOrder(false);
    }
  }

  function moveSite(index: number, direction: 'up' | 'down') {
    const nextIndex = direction === 'up' ? index - 1 : index + 1;
    if (nextIndex < 0 || nextIndex >= sites.length) return;
    const next = [...sites];
    [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
    void persistOrder(next);
  }

  async function deleteSite(site: ExploreSite) {
    const token = localStorage.getItem('token');
    if (!token) return;
    const key = exploreSiteKey(site);
    setDeletingKey(key);
    try {
      await removeExploreSite(token, category.slug, key);
      setSites((prev) => prev.filter((s) => exploreSiteKey(s) !== key));
      router.refresh();
    } catch (e) {
      console.error('[explore] delete failed', e);
    } finally {
      setDeletingKey(null);
    }
  }

  async function handleAddSite(e: React.FormEvent) {
    e.preventDefault();
    const token = localStorage.getItem('token');
    if (!token) return;
    setAdding(true);
    setAddError('');
    try {
      await addExploreSite(token, {
        categorySlug: category.slug,
        name: newName,
        externalUrl: newUrl,
        description: newDescription,
      });
      setNewName('');
      setNewUrl('');
      setNewDescription('');
      setShowAddForm(false);
      setExpanded(true);
      router.refresh();
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Add failed');
    } finally {
      setAdding(false);
    }
  }

  async function handleToggleListed() {
    const token = localStorage.getItem('token');
    if (!token) return;
    setListingBusy(true);
    try {
      await setExploreCategoryListed(token, category.slug, !listed);
      onListedChange?.(category.slug, !listed);
      router.refresh();
    } catch (e) {
      console.error('[explore] list toggle failed', e);
    } finally {
      setListingBusy(false);
    }
  }

  const leader = sites.find((site) => site.featured && site.image);

  return (
    <section
      id={category.slug}
      className={`mb-4 rounded-2xl border bg-white overflow-hidden shadow-[0_8px_24px_-12px_rgba(0,0,0,0.35)] ${
        leader ? 'border-[#c0392f]/45 ring-1 ring-[#c0392f]/25' : 'border-[#c0392f]/20'
      }`}
    >
      <div className="px-4 py-3 border-b border-[#c0392f]/20 bg-[#1a0808] flex items-start gap-3 shadow-[inset_0_1px_0_rgba(255,138,138,0.1)]">
        <CategoryMascot categoryIndex={categoryIndex} />
        <div className="min-w-0 flex-1 pt-0.5">
          <h2 className="text-[15px] font-black tracking-[0.05em] uppercase text-white leading-tight">
            {category.title}
            {isAdmin && !listed ? (
              <span className="ml-2 align-middle text-[8px] font-black tracking-[0.1em] text-amber-300">UNLISTED</span>
            ) : null}
          </h2>
          {category.description ? (
            <p className="mt-1.5 text-[12px] leading-snug text-white/55 font-medium">
              {category.description}
            </p>
          ) : null}
        </div>
        {isAdmin ? (
          <div className="shrink-0 flex flex-col items-end gap-1">
            <button
              type="button"
              disabled={listingBusy}
              onClick={() => void handleToggleListed()}
              className="text-[9px] font-black tracking-[0.1em] uppercase text-white bg-black/40 border border-white/20 px-2 py-1 rounded hover:bg-black/60 disabled:opacity-50"
            >
              {listingBusy ? '...' : listed ? 'Delist' : 'List'}
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="text-[9px] font-black tracking-[0.1em] uppercase text-white bg-[#c0392f] px-2 py-1 rounded hover:opacity-90"
            >
              {showAddForm ? 'Close' : '+ Add'}
            </button>
          </div>
        ) : null}
      </div>

      {leader ? <FeaturedLeaderPreview site={leader} categorySlug={category.slug} /> : null}

      {isAdmin && showAddForm ? (
        <form onSubmit={(e) => void handleAddSite(e)} className="px-3 py-3 border-b border-[#c0392f]/15 bg-red-50/50 space-y-2">
          <input
            type="text"
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Site name"
            className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-900"
          />
          <input
            type="url"
            required
            value={newUrl}
            onChange={(e) => setNewUrl(e.target.value)}
            placeholder="Website URL"
            className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-900"
          />
          <textarea
            value={newDescription}
            onChange={(e) => setNewDescription(e.target.value)}
            placeholder="Description (optional)"
            rows={2}
            className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-900"
          />
          {addError ? <p className="text-xs font-semibold text-red-600">{addError}</p> : null}
          <button
            type="submit"
            disabled={adding}
            className="w-full py-2 rounded-lg text-[10px] font-black tracking-[0.12em] uppercase text-white disabled:opacity-50"
            style={{ background: ACCENT }}
          >
            {adding ? 'Adding...' : 'Add listing'}
          </button>
        </form>
      ) : null}

      <div
        className={`px-3 py-2.5 bg-white ${expanded ? '' : 'overflow-hidden'}`}
        style={!expanded && total > 0 ? { height: `${previewHeight}px` } : undefined}
      >
        <ol>
          {visible.length === 0 ? (
            <li className="py-6 text-center text-sm font-semibold text-gray-400">No sites yet</li>
          ) : (
            visible.map((site, index) => {
              const moveIndex = sites.findIndex((s) => exploreSiteKey(s) === exploreSiteKey(site));
              const safeMoveIndex = moveIndex >= 0 ? moveIndex : index;
              const rowHeight = site.featured ? FEATURED_ROW_HEIGHT : ROW_HEIGHT;
              const rankClass = site.featured
                ? 'w-5 text-sm font-black text-[#c0392f]'
                : 'w-5 text-sm font-black text-[#c0392f]/80';
              const rowClass = `group flex items-center gap-2.5 border-b border-gray-100 last:border-b-0 hover:bg-red-50 ${
                site.featured ? 'bg-red-50/40' : ''
              }`;
              const pickLabel =
                site.featured && featuredIndexBefore(sites, safeMoveIndex) === 0
                  ? pickLabelForFirstPick(category.slug)
                  : null;

              if (site.featured) {
                const href = featuredHref(site, category.slug, index === 0);
                const newTab = opensOutboundInNewTab(site);
                return (
                  <li key={`${category.slug}-${exploreSiteKey(site)}-${index}`} style={{ height: `${rowHeight}px` }}>
                    <div className={`${rowClass} h-full`}>
                      <a
                        href={href}
                        target="_blank"
                        rel={newTab ? exploreSiteOutboundRel(site) : 'noopener noreferrer'}
                        className="flex items-center gap-2.5 min-w-0 flex-1 h-full"
                      >
                        <span className={`shrink-0 tabular-nums text-right ${rankClass}`}>{index + 1}</span>
                        <SiteFavicon site={site} large />
                        <span className="min-w-0 text-[16px] font-black leading-tight text-gray-900 truncate">
                          {site.name}
                        </span>
                        {pickLabel ? (
                          <span className="shrink-0 ml-auto text-[8px] font-black tracking-[0.08em] uppercase text-white bg-[#c0392f] px-1.5 py-0.5 rounded max-w-[92px] text-center leading-tight">
                            {pickLabel}
                          </span>
                        ) : null}
                      </a>
                      <RowEditLink site={site} />
                      {isAdmin ? (
                        <AdminMoveButtons
                          index={safeMoveIndex}
                          total={sites.length}
                          onMove={(dir) => moveSite(safeMoveIndex, dir)}
                          onDelete={() => void deleteSite(site)}
                          saving={savingOrder}
                          deleting={deletingKey === exploreSiteKey(site)}
                        />
                      ) : null}
                    </div>
                  </li>
                );
              }

              return (
                <li
                  key={`${category.slug}-${exploreSiteKey(site)}-${index}`}
                  className={rowClass}
                  style={{ height: `${rowHeight}px` }}
                >
                  <span className={`shrink-0 tabular-nums text-right ${rankClass}`}>{index + 1}</span>
                  <SiteFavicon site={site} />
                  <SiteNameLink site={site} />
                  <RowEditLink site={site} />
                  {isAdmin ? (
                    <AdminMoveButtons
                      index={safeMoveIndex}
                      total={sites.length}
                      onMove={(dir) => moveSite(safeMoveIndex, dir)}
                      onDelete={() => void deleteSite(site)}
                      saving={savingOrder}
                      deleting={deletingKey === exploreSiteKey(site)}
                    />
                  ) : null}
                  <SiteDetailIcon site={site} />
                </li>
              );
            })
          )}
        </ol>
      </div>

      {seeAllHref ? (
        <Link
          href={seeAllHref}
          className="block w-full py-2.5 px-3 text-[11px] font-black tracking-[0.14em] uppercase text-white text-center border-t border-[#c0392f]/20 hover:opacity-90"
          style={{ background: ACCENT }}
        >
          {total > 0 ? `SEE ALL ${total} SITES →` : 'SEE THE WHOLE LIST →'}
        </Link>
      ) : total > previewLimit ? (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="w-full py-2.5 px-3 text-[11px] font-black tracking-[0.14em] uppercase text-white border-t border-[#c0392f]/20 hover:opacity-90"
          style={{ background: ACCENT }}
        >
          {expanded ? 'SHOW LESS ↑' : `SEE ALL ${total} SITES →`}
        </button>
      ) : null}
    </section>
  );
}

export default function ExploreClient({
  categories = EXPLORE_CATEGORIES,
  listedOverrides = {},
}: {
  categories?: ExploreCategory[];
  listedOverrides?: Record<string, boolean>;
}) {
  const router = useRouter();
  const [isAdmin, setIsAdmin] = useState(false);
  const [drafts, setDrafts] = useState<{ categorySlug: string; siteKey: string; name: string }[]>([]);
  const [approvingKey, setApprovingKey] = useState('');
  const [adminCategories, setAdminCategories] = useState<ExploreCategory[] | null>(null);
  const [adminListed, setAdminListed] = useState<Record<string, boolean> | null>(null);
  const sourceCategories = adminCategories || categories;
  const sourceListed = adminListed || listedOverrides;
  const listedBySlug = useMemo(
    () =>
      Object.fromEntries(
        sourceCategories.map((category) => [category.slug, isExploreCategoryListed(category.slug, sourceListed)]),
      ),
    [sourceCategories, sourceListed],
  );
  const visibleCategories = useMemo(
    () => sourceCategories.filter((category) => listedBySlug[category.slug] || isAdmin),
    [sourceCategories, listedBySlug, isAdmin],
  );
  const groups = useMemo(() => groupCategories(visibleCategories), [visibleCategories]);

  useEffect(() => {
    setIsAdmin(localStorage.getItem('isAdmin') === 'true');
    const token = localStorage.getItem('token');
    if (!token) return;
    const loadAdmin = () =>
      loadExploreCategoriesForAdmin(token).then((payload) => {
        setAdminCategories(payload.categories);
        setAdminListed(payload.listed);
      });
    if (localStorage.getItem('isAdmin') === 'true') void loadAdmin().catch(() => {});
    fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.isAdmin) {
          setIsAdmin(true);
          localStorage.setItem('isAdmin', 'true');
          return loadAdmin();
        }
        if (data?.isPublisher) localStorage.setItem('isPublisher', 'true');
      })
      .catch(() => {});
    if (localStorage.getItem('isAdmin') === 'true' || localStorage.getItem('isPublisher') === 'true') {
      listExploreDrafts(token).then(setDrafts).catch(() => {});
    }
  }, []);

  return (
    <div className="explore-page explore-bg explore-scanlines min-h-screen text-white relative">
      <Navbar accent={ACCENT} />

      <div className="relative z-10 px-4 sm:px-6 py-3 sm:py-3.5 border-b border-[#c0392f]/15 bg-[#140404]/80 backdrop-blur-xl mt-24 sm:mt-28">
        <div className="max-w-[1520px] mx-auto flex items-center justify-between gap-3">
          <nav className="flex items-center text-xs text-gray-500 gap-1.5 min-w-0">
            <Link href="/" className="hover:text-white transition-colors shrink-0">
              Home
            </Link>
            <span className="shrink-0">/</span>
            <span className="text-white font-semibold truncate">Porn Websites</span>
          </nav>
        </div>
      </div>

      <div className="relative z-10 max-w-[1520px] mx-auto px-5 sm:px-8 lg:px-10 pt-8 sm:pt-10 pb-16">
        {drafts.length > 0 ? (
          <div className="mb-6 rounded-xl border border-amber-400/40 bg-amber-950/40 px-4 py-3">
            <p className="text-[11px] font-black uppercase tracking-wide text-amber-200 mb-2">Drafts waiting for approval</p>
            <ul className="space-y-2">
              {drafts.map((draft) => (
                <li key={`${draft.categorySlug}-${draft.siteKey}`} className="flex items-center justify-between gap-3 text-sm text-white">
                  <span className="truncate">{draft.name}</span>
                  {isAdmin ? (
                    <button
                      type="button"
                      disabled={approvingKey === draft.siteKey}
                      onClick={() => {
                        const token = localStorage.getItem('token') || '';
                        setApprovingKey(draft.siteKey);
                        approveExploreDraft(token, draft.categorySlug, draft.siteKey)
                          .then(() => {
                            setDrafts((prev) => prev.filter((row) => row.siteKey !== draft.siteKey));
                            router.refresh();
                          })
                          .catch(() => {})
                          .finally(() => setApprovingKey(''));
                      }}
                      className="shrink-0 px-2 py-1 rounded bg-[#c0392f] text-[10px] font-black uppercase"
                    >
                      {approvingKey === draft.siteKey ? '...' : 'Approve'}
                    </button>
                  ) : (
                    <span className="shrink-0 text-[10px] font-bold uppercase text-amber-200">Draft</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <div className="text-center mb-8 sm:mb-10">
          <div className="explore-hero-title-row mb-3">
            <h1 className="explore-hero-title text-[28px] sm:text-[36px] md:text-[42px]">
              EXPLORE PORN WEBSITES
            </h1>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/explore/directory-badge.webp"
              alt=""
              width={88}
              height={88}
              className="explore-directory-badge"
              loading="eager"
              decoding="async"
            />
          </div>
          <p className="text-white/45 text-sm sm:text-base max-w-2xl mx-auto leading-relaxed">
            EROGAMX reviews the best porn sites of 2026 and share with you the top ones.
            Find AI porn Tools, adult porn websites all sorted by quality!
          </p>
        </div>

        <div className="space-y-8 sm:space-y-10">
          {groups.map((group) => (
            <div
              key={group.map((category) => category.slug).join('-')}
              className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
            >
              {group.map((category) => {
                const categoryIndex = sourceCategories.findIndex((c) => c.slug === category.slug);
                return (
                  <CategoryCard
                    key={category.slug}
                    category={category}
                    categoryIndex={categoryIndex}
                    previewLimit={FEATURED_SLUGS.has(category.slug) ? FEATURED_PREVIEW : DEFAULT_PREVIEW}
                    isAdmin={isAdmin}
                    listed={listedBySlug[category.slug] !== false}
                    onListedChange={(slug, nextListed) => {
                      setAdminListed((prev) => ({ ...(prev || listedOverrides), [slug]: nextListed }));
                    }}
                    seeAllHref={seeAllHrefFor(category.slug)}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <Footer />
    </div>
  );
}
