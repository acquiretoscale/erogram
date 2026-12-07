'use client';

import { useState, useEffect, useCallback } from 'react';
import { AI_NSFW_TOOLS } from '@/app/ainsfw/data';
import type { AINsfwTool } from '@/app/ainsfw/types';
import {
  getAllToolStatsAdmin,
  adminSetToolVotes,
  adminSetFeatured,
  getAdminSubmissions,
  adminUpdateSubmission,
  adminApprovePaidAinsfwListing,
  type ToolStatsData,
  type AdminSubmission,
} from '@/lib/actions/ainsfw';
import { adminReallocateAinsfwToBot } from '@/lib/actions/adminReallocateAinsfwToBot';
import Link from 'next/link';

type SortKey = 'name' | 'category' | 'upvotes' | 'downvotes' | 'score' | 'reviews';

function submissionIsLive(sub: AdminSubmission): boolean {
  return sub.status === 'approved' && sub.paymentStatus === 'paid' && !sub.unlisted;
}

function submissionCanGoLive(sub: AdminSubmission): boolean {
  return !submissionIsLive(sub) && sub.status !== 'rejected';
}

export default function AINsfwTab() {
  const [stats, setStats] = useState<Record<string, ToolStatsData>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [sortKey, setSortKey] = useState<SortKey>('score');
  const [sortAsc, setSortAsc] = useState(false);
  const [editSlug, setEditSlug] = useState<string | null>(null);
  const [editUp, setEditUp] = useState(0);
  const [editDown, setEditDown] = useState(0);
  const [editUrl, setEditUrl] = useState('');
  const [toast, setToast] = useState('');

  // Submissions state
  const [subs, setSubs] = useState<AdminSubmission[]>([]);
  const [subsLoading, setSubsLoading] = useState(true);
  const [editSub, setEditSub] = useState<AdminSubmission | null>(null);
  const [editSubDesc, setEditSubDesc] = useState('');
  const [editSubUrl, setEditSubUrl] = useState('');
  const [editSubFeatured, setEditSubFeatured] = useState(false);
  const [editSubFeaturedDays, setEditSubFeaturedDays] = useState(30);
  const [editSubStatus, setEditSubStatus] = useState('pending');
  const [editSubUnlisted, setEditSubUnlisted] = useState(false);
  const [subSaving, setSubSaving] = useState(false);
  const [reallocatingId, setReallocatingId] = useState<string | null>(null);
  const [subPaymentFilter, setSubPaymentFilter] = useState<'all' | 'unpaid' | 'paid' | 'approve'>('all');
  const [approvingId, setApprovingId] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2500);
  };

  const fetchSubs = useCallback(async () => {
    setSubsLoading(true);
    try {
      const data = await getAdminSubmissions(localStorage.getItem('token') || '');
      setSubs(data);
    } catch {
      showToast('Failed to load submissions');
    } finally {
      setSubsLoading(false);
    }
  }, []);

  const filteredSubs = subs.filter((s) => {
    if (subPaymentFilter === 'unpaid') return s.paymentStatus === 'pending';
    if (subPaymentFilter === 'paid') return s.paymentStatus === 'paid';
    if (subPaymentFilter === 'approve') return submissionCanGoLive(s);
    return true;
  });
  const unpaidCount = subs.filter((s) => s.paymentStatus === 'pending').length;
  const needsApproval = subs.filter(submissionCanGoLive);

  const staticSlugs = new Set(AI_NSFW_TOOLS.map((t) => t.slug));
  const paidSubTools: AINsfwTool[] = subs
    .filter((s) => s.paymentStatus === 'paid' && !staticSlugs.has(s.slug))
    .map((s) => ({
      slug: s.slug, name: s.name, category: s.category as AINsfwTool['category'],
      vendor: s.vendor || s.name, description: s.description, image: s.image || '/assets/image.jpg',
      tags: [], subscription: '', payment: [], tryNowUrl: s.tryNowUrl || s.websiteUrl, sourceUrl: s.websiteUrl,
    }));
  const allAdminTools = [...AI_NSFW_TOOLS, ...paidSubTools];

  const fetchStats = useCallback(async (slugs: string[]) => {
    setLoading(true);
    try {
      const data = await getAllToolStatsAdmin(localStorage.getItem('token') || '', slugs);
      setStats((prev) => ({ ...prev, ...data }));
    } catch {
      showToast('Failed to load stats');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchSubs(); }, [fetchSubs]);

  useEffect(() => {
    const slugs = allAdminTools.map((t) => t.slug);
    if (slugs.length > 0) fetchStats(slugs);
  }, [subs]); // re-fetch stats when subs load

  const openEditSub = (sub: AdminSubmission) => {
    setEditSub(sub);
    setEditSubDesc(sub.description);
    setEditSubUrl(sub.tryNowUrl || sub.websiteUrl || '');
    setEditSubFeatured(sub.featured);
    setEditSubFeaturedDays(30);
    setEditSubStatus(sub.status);
    setEditSubUnlisted(!!sub.unlisted);
  };

  const saveSubEdit = async () => {
    if (!editSub) return;
    setSubSaving(true);
    try {
      const result = await adminUpdateSubmission(localStorage.getItem('token') || '', editSub._id, {
        description: editSubDesc,
        tryNowUrl: editSubUrl,
        status: editSubStatus,
        featured: editSubFeatured,
        featuredDays: editSubFeaturedDays,
        unlisted: editSubUnlisted,
      });
      if (result) {
        setSubs((prev) => prev.map((s) => (s._id === result._id ? result : s)));
        showToast('Submission updated');
      }
      setEditSub(null);
    } catch {
      showToast('Failed to update');
    } finally {
      setSubSaving(false);
    }
  };

  const handleApprovePaid = async (sub: AdminSubmission) => {
    const unpaid = sub.paymentStatus !== 'paid';
    const msg = unpaid
      ? `Publish "${sub.name}" on /ainsfw? This marks the listing paid and live (partner/manual approval).`
      : `Approve "${sub.name}" and publish on /ainsfw?`;
    if (!confirm(msg)) return;
    setApprovingId(sub._id);
    try {
      const result = await adminApprovePaidAinsfwListing(localStorage.getItem('token') || '', sub._id);
      if (result) {
        setSubs((prev) => prev.map((s) => (s._id === result._id ? result : s)));
        showToast(`Approved ${result.name}`);
      }
    } catch {
      showToast('Failed to approve');
    } finally {
      setApprovingId(null);
    }
  };

  const handleReallocateToBot = async (sub: AdminSubmission) => {
    if (!confirm(`Move "${sub.name}" to Telegram Bots? Removes AINSFW listing. No redirect.`)) return;
    setReallocatingId(sub._id);
    try {
      const result = await adminReallocateAinsfwToBot(sub._id, { featured: true });
      if (!result.success) {
        showToast(result.error || 'Failed');
        return;
      }
      setSubs((prev) => prev.filter((s) => s._id !== sub._id));
      showToast(`Moved to bot: /${result.botSlug}`);
    } catch {
      showToast('Failed to move to bot');
    } finally {
      setReallocatingId(null);
    }
  };

  const getStats = (slug: string): ToolStatsData =>
    stats[slug] || { upvotes: 0, downvotes: 0, featured: false, reviews: [] };

  const score = (slug: string) => {
    const s = getStats(slug);
    return s.upvotes - s.downvotes;
  };

  const openEdit = (tool: AINsfwTool) => {
    const s = getStats(tool.slug);
    setEditSlug(tool.slug);
    setEditUp(s.upvotes);
    setEditDown(s.downvotes);
    setEditUrl((s.tryNowUrlOverride || tool.tryNowUrl || '').trim());
  };

  const saveVotes = async () => {
    if (!editSlug) return;
    setSaving(editSlug);
    try {
      const result = await adminSetToolVotes(localStorage.getItem('token') || '', editSlug, editUp, editDown, editUrl);
      setStats((prev) => ({
        ...prev,
        [editSlug]: {
          ...getStats(editSlug),
          upvotes: result.upvotes,
          downvotes: result.downvotes,
          tryNowUrlOverride: editUrl.trim(),
        },
      }));
      setEditSlug(null);
      showToast('Saved');
    } catch {
      showToast('Failed to save');
    } finally {
      setSaving(null);
    }
  };

  const handleToggleFeatured = async (slug: string) => {
    const current = getStats(slug).featured;
    setSaving(slug);
    try {
      const newVal = await adminSetFeatured(localStorage.getItem('token') || '', slug, !current);
      setStats((prev) => ({
        ...prev,
        [slug]: { ...getStats(slug), featured: newVal },
      }));
      showToast(newVal ? 'Marked as featured' : 'Removed from featured');
    } catch {
      showToast('Failed to update featured');
    } finally {
      setSaving(null);
    }
  };

  const categories = ['All', ...new Set(allAdminTools.map((t) => t.category))];

  const filtered = allAdminTools.filter((t) => {
    if (catFilter !== 'All' && t.category !== catFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      return t.name.toLowerCase().includes(q) || t.vendor.toLowerCase().includes(q) || t.slug.includes(q);
    }
    return true;
  }).sort((a, b) => {
    let cmp = 0;
    switch (sortKey) {
      case 'name': cmp = a.name.localeCompare(b.name); break;
      case 'category': cmp = a.category.localeCompare(b.category); break;
      case 'upvotes': cmp = getStats(a.slug).upvotes - getStats(b.slug).upvotes; break;
      case 'downvotes': cmp = getStats(a.slug).downvotes - getStats(b.slug).downvotes; break;
      case 'score': cmp = score(a.slug) - score(b.slug); break;
      case 'reviews': cmp = (getStats(a.slug).reviews?.filter((r) => !r.status || r.status === 'approved').length || 0) - (getStats(b.slug).reviews?.filter((r) => !r.status || r.status === 'approved').length || 0); break;
    }
    return sortAsc ? cmp : -cmp;
  });

  const handleSort = (key: SortKey) => {
    if (sortKey === key) { setSortAsc(!sortAsc); }
    else { setSortKey(key); setSortAsc(false); }
  };

  const sortIcon = (key: SortKey) =>
    sortKey === key ? (sortAsc ? ' ▲' : ' ▼') : '';

  const totalUp = Object.values(stats).reduce((s, v) => s + (v.upvotes || 0), 0);
  const totalDown = Object.values(stats).reduce((s, v) => s + (v.downvotes || 0), 0);
  const totalReviews = Object.values(stats).reduce(
    (s, v) => s + (v.reviews?.filter((r) => !r.status || r.status === 'approved').length || 0),
    0,
  );
  const toolsWithVotes = Object.values(stats).filter((v) => v.upvotes > 0 || v.downvotes > 0).length;
  const featuredCount = Object.values(stats).filter((v) => v.featured).length;

  return (
    <div className="space-y-6">
      {/* Toast */}
      {toast && (
        <div className="fixed top-4 right-4 z-[100] bg-green-600 text-white text-sm font-semibold px-4 py-2.5 rounded-lg shadow-xl animate-fade-in">
          {toast}
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">AI NSFW Tools</h1>
          <p className="text-sm text-white/40 mt-0.5">Manage upvotes & downvotes · <Link href="/admin/reviews?type=ainsfw" className="text-yellow-400/80 hover:text-yellow-300 underline">Reviews hub</Link></p>
        </div>
        <button
          onClick={() => { fetchSubs(); fetchStats(allAdminTools.map(t => t.slug)); }}
          disabled={loading}
          className="px-4 py-2 rounded-lg text-sm font-semibold bg-white/[0.06] border border-white/[0.10] text-white/70 hover:text-white hover:bg-white/[0.10] transition-all disabled:opacity-40"
        >
          {loading ? 'Loading...' : 'Refresh'}
        </button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Total Tools', value: allAdminTools.length, color: 'text-blue-400' },
          { label: 'Featured', value: featuredCount, color: 'text-purple-400' },
          { label: 'Total Upvotes', value: totalUp, color: 'text-green-400' },
          { label: 'Total Reviews', value: totalReviews, color: 'text-yellow-400' },
        ].map((c) => (
          <div key={c.label} className="bg-white/[0.04] border border-white/[0.08] rounded-xl p-4">
            <p className="text-[11px] font-semibold text-white/40 uppercase tracking-wider">{c.label}</p>
            <p className={`text-2xl font-bold mt-1 ${c.color}`}>{c.value}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search tools..."
          className="flex-1 px-3 py-2 rounded-lg bg-white/[0.06] border border-white/[0.10] text-white text-sm placeholder:text-white/25 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
        />
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="px-3 py-2 rounded-lg bg-white/[0.06] border border-white/[0.10] text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50 appearance-none cursor-pointer"
        >
          {categories.map((c) => (
            <option key={c} value={c} className="bg-[#1a1a1a]">{c}</option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-white/[0.08]">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-white/[0.04] border-b border-white/[0.08]">
              {[
                { key: 'name' as SortKey, label: 'Tool' },
                { key: 'category' as SortKey, label: 'Category' },
                { key: 'upvotes' as SortKey, label: 'Upvotes' },
                { key: 'downvotes' as SortKey, label: 'Downvotes' },
                { key: 'score' as SortKey, label: 'Score' },
                { key: 'reviews' as SortKey, label: 'Reviews' },
              ].map((col) => (
                <th
                  key={col.key}
                  onClick={() => handleSort(col.key)}
                  className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-white/50 cursor-pointer hover:text-white/80 transition-colors whitespace-nowrap select-none"
                >
                  {col.label}{sortIcon(col.key)}
                </th>
              ))}
              <th className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-white/50">Featured</th>
              <th className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-white/50">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {loading ? (
              Array.from({ length: 6 }).map((_, i) => (
                <tr key={i} className="animate-pulse">
                  <td className="px-4 py-3" colSpan={8}><div className="h-4 bg-white/[0.06] rounded w-full" /></td>
                </tr>
              ))
            ) : filtered.length === 0 ? (
              <tr><td className="px-4 py-8 text-center text-white/30" colSpan={8}>No tools found</td></tr>
            ) : (
              filtered.map((tool) => {
                const s = getStats(tool.slug);
                const sc = s.upvotes - s.downvotes;
                return (
                  <tr key={tool.slug} className="hover:bg-white/[0.03] transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <img
                          src={tool.image || '/assets/image.jpg'}
                          alt={tool.name}
                          className="w-8 h-8 rounded-md object-cover shrink-0 border border-white/10"
                        />
                        <div>
                          <div className="flex items-center gap-1.5">
                            <p className="text-white font-medium text-[13px] truncate max-w-[160px]">{tool.name}</p>
                            {!staticSlugs.has(tool.slug) && (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-green-600/20 text-green-400 border border-green-500/20">PAID</span>
                            )}
                          </div>
                          <p className="text-white/30 text-[11px]">{tool.vendor}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-white/[0.06] text-white/60">{tool.category}</span>
                    </td>
                    <td className="px-4 py-3 text-green-400 font-semibold">{s.upvotes}</td>
                    <td className="px-4 py-3 text-red-400 font-semibold">{s.downvotes}</td>
                    <td className="px-4 py-3">
                      <span className={`font-bold ${sc > 0 ? 'text-green-400' : sc < 0 ? 'text-red-400' : 'text-white/30'}`}>
                        {sc > 0 ? `+${sc}` : sc}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {(s.reviews?.filter((r) => !r.status || r.status === 'approved').length || 0) > 0 || s.reviews?.some((r) => r.status === 'pending') ? (
                        <Link
                          href={`/admin/reviews?type=ainsfw&q=${encodeURIComponent(tool.slug)}`}
                          className="text-yellow-400 hover:text-yellow-300 font-semibold transition-colors"
                        >
                          {s.reviews.filter((r) => !r.status || r.status === 'approved').length}
                          {s.reviews.some((r) => r.status === 'pending') ? (
                            <span className="ml-1 text-[10px] text-yellow-300">+{s.reviews.filter((r) => r.status === 'pending').length}p</span>
                          ) : null}
                        </Link>
                      ) : (
                        <span className="text-white/20">0</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => handleToggleFeatured(tool.slug)}
                        disabled={saving === tool.slug}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-all disabled:opacity-40 ${
                          s.featured
                            ? 'bg-purple-600/30 text-purple-300 border-purple-500/30 hover:bg-purple-600/40'
                            : 'bg-white/[0.04] text-white/30 border-white/[0.08] hover:bg-white/[0.08] hover:text-white/50'
                        }`}
                      >
                        {s.featured ? '★ Featured' : '☆ Set'}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => openEdit(tool)}
                        className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-blue-600/20 text-blue-400 hover:bg-blue-600/30 border border-blue-500/20 transition-all"
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* ─── Submissions ─── */}
      <div className="mt-8">
        {needsApproval.length > 0 && (
          <div className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
            <p className="text-sm font-bold text-emerald-300 mb-2">
              {needsApproval.length} listing{needsApproval.length === 1 ? '' : 's'} ready to go live — click Approve
            </p>
            <div className="space-y-2">
              {needsApproval.map((sub) => (
                <div key={sub._id} className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-white font-semibold text-sm truncate">{sub.name}</p>
                    <p className="text-white/40 text-[11px] truncate">{sub.submissionTier} · {sub.slug}</p>
                  </div>
                  <button
                    onClick={() => handleApprovePaid(sub)}
                    disabled={approvingId === sub._id}
                    className="shrink-0 px-3 py-1.5 rounded-md text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50"
                  >
                    {approvingId === sub._id ? '…' : 'Approve'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
        <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
          <div>
            <h2 className="text-lg font-bold text-white">Submissions</h2>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {(['all', 'unpaid', 'paid', 'approve'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setSubPaymentFilter(f)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                  subPaymentFilter === f
                    ? 'bg-white/[0.12] border-white/[0.20] text-white'
                    : 'bg-white/[0.04] border-white/[0.08] text-white/50 hover:text-white'
                }`}
              >
                {f === 'all' ? 'All' : f === 'unpaid' ? `Unpaid (${unpaidCount})` : f === 'approve' ? `Approve (${needsApproval.length})` : 'Paid'}
              </button>
            ))}
            <button onClick={fetchSubs} disabled={subsLoading} className="px-4 py-2 rounded-lg text-sm font-semibold bg-white/[0.06] border border-white/[0.10] text-white/70 hover:text-white hover:bg-white/[0.10] transition-all disabled:opacity-40">
              {subsLoading ? 'Loading...' : 'Refresh'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-4">
          {[
            { label: 'Total', value: subs.length, color: 'text-blue-400' },
            { label: 'Unpaid', value: unpaidCount, color: 'text-orange-400' },
            { label: 'Paid', value: subs.filter(s => s.paymentStatus === 'paid').length, color: 'text-green-400' },
            { label: 'Featured', value: subs.filter(s => s.featured).length, color: 'text-purple-400' },
            { label: 'Not live yet', value: needsApproval.length, color: 'text-yellow-400' },
          ].map((c) => (
            <div key={c.label} className="bg-white/[0.04] border border-white/[0.08] rounded-xl p-4">
              <p className="text-[11px] font-semibold text-white/40 uppercase tracking-wider">{c.label}</p>
              <p className={`text-2xl font-bold mt-1 ${c.color}`}>{c.value}</p>
            </div>
          ))}
        </div>

        <div className="overflow-x-auto rounded-xl border border-white/[0.08]">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-white/[0.04] border-b border-white/[0.08]">
                {['Tool', 'Contact', 'Category', 'Tier', 'Status', 'Payment', 'Featured', 'Date', 'Actions'].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-white/50 whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {subsLoading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <tr key={i} className="animate-pulse"><td className="px-4 py-3" colSpan={9}><div className="h-4 bg-white/[0.06] rounded w-full" /></td></tr>
                ))
              ) : filteredSubs.length === 0 ? (
                <tr><td className="px-4 py-8 text-center text-white/30" colSpan={9}>No submissions yet</td></tr>
              ) : (
                filteredSubs.map((sub) => (
                  <tr key={sub._id} className={`hover:bg-white/[0.03] transition-colors ${submissionCanGoLive(sub) ? 'bg-emerald-500/[0.08]' : submissionIsLive(sub) ? '' : sub.paymentStatus === 'pending' ? 'bg-orange-500/[0.06]' : ''}`}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <img src={sub.image || '/assets/image.jpg'} alt={sub.name} className="w-8 h-8 rounded-md object-cover shrink-0 border border-white/10" />
                        <div>
                          <p className="text-white font-medium text-[13px] truncate max-w-[160px]">{sub.name}</p>
                          <p className="text-white/30 text-[11px] truncate max-w-[160px]">{sub.slug}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="space-y-0.5">
                        {sub.contactEmail ? (
                          <a href={`mailto:${sub.contactEmail}`} className="block text-[11px] text-blue-400 hover:underline truncate max-w-[140px]">{sub.contactEmail}</a>
                        ) : (
                          <span className="text-white/20 text-[11px]">—</span>
                        )}
                        {sub.contactTelegram ? (
                          <p className="text-[11px] text-white/50 truncate max-w-[140px]">{sub.contactTelegram}</p>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3"><span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-white/[0.06] text-white/60">{sub.category}</span></td>
                    <td className="px-4 py-3">
                      <span className={`text-[11px] font-bold px-2 py-0.5 rounded ${sub.submissionTier === 'boost' ? 'bg-orange-600/20 text-orange-400' : 'bg-white/[0.06] text-white/50'}`}>
                        {sub.submissionTier}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                        sub.status === 'approved' ? 'bg-green-600/20 text-green-400' :
                        sub.status === 'rejected' ? 'bg-red-600/20 text-red-400' :
                        'bg-yellow-600/20 text-yellow-400'
                      }`}>{sub.status}</span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded ${sub.paymentStatus === 'paid' ? 'bg-green-600/20 text-green-400' : 'bg-red-600/20 text-red-400'}`}>
                          {sub.paymentStatus}
                        </span>
                        {sub.unlisted && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-600/20 text-red-400">UNLISTED</span>}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {sub.featured ? (
                        <div>
                          <span className="text-purple-400 text-[11px] font-bold">★ Yes</span>
                          {sub.featuredExpiresAt && (
                            <p className="text-white/30 text-[10px]">until {new Date(sub.featuredExpiresAt).toLocaleDateString()}</p>
                          )}
                        </div>
                      ) : (
                        <span className="text-white/20 text-[11px]">No</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-white/40 text-[11px]">{new Date(sub.createdAt).toLocaleDateString()}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        {submissionCanGoLive(sub) && (
                          <button
                            onClick={() => handleApprovePaid(sub)}
                            disabled={approvingId === sub._id}
                            className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600/30 border border-emerald-500/20 transition-all disabled:opacity-50"
                            title="Approve, mark paid, publish on /ainsfw"
                          >
                            {approvingId === sub._id ? '…' : 'Approve'}
                          </button>
                        )}
                        <button
                          onClick={() => openEditSub(sub)}
                          className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-blue-600/20 text-blue-400 hover:bg-blue-600/30 border border-blue-500/20 transition-all"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => handleReallocateToBot(sub)}
                          disabled={reallocatingId === sub._id}
                          className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-sky-600/20 text-sky-400 hover:bg-sky-600/30 border border-sky-500/20 transition-all disabled:opacity-50"
                          title="Telegram bot submitted on wrong form — move to Bots"
                        >
                          {reallocatingId === sub._id ? '…' : '→ Bot'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Submission modal */}
      {editSub && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4" onClick={() => setEditSub(null)}>
          <div className="bg-[#141414] rounded-2xl border border-white/[0.10] shadow-2xl p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-white font-bold text-base mb-1">Edit Submission</h3>
            <p className="text-white/40 text-sm mb-5">{editSub.name} — {editSub.slug}</p>

            <div className="space-y-4">
              <div>
                <label className="text-[11px] font-semibold text-white/50 uppercase tracking-wider mb-1.5 block">Status</label>
                <select value={editSubStatus} onChange={(e) => setEditSubStatus(e.target.value)} className="w-full px-3 py-2.5 rounded-lg bg-white/[0.06] border border-white/[0.10] text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50 appearance-none cursor-pointer">
                  <option value="pending" className="bg-[#1a1a1a]">Pending</option>
                  <option value="approved" className="bg-[#1a1a1a]">Approved</option>
                  <option value="rejected" className="bg-[#1a1a1a]">Rejected</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-white/50 uppercase tracking-wider mb-1.5 block">Link</label>
                <input type="url" value={editSubUrl} onChange={(e) => setEditSubUrl(e.target.value)} placeholder="https://" className="w-full px-3 py-2.5 rounded-lg bg-white/[0.06] border border-white/[0.10] text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50" />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-white/50 uppercase tracking-wider mb-1.5 block">Description</label>
                <textarea value={editSubDesc} onChange={(e) => setEditSubDesc(e.target.value)} rows={5} className="w-full px-3 py-2.5 rounded-lg bg-white/[0.06] border border-white/[0.10] text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50 resize-none" />
              </div>

              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={editSubFeatured} onChange={(e) => setEditSubFeatured(e.target.checked)} className="w-4 h-4 rounded bg-white/[0.06] border-white/[0.20] text-purple-500 focus:ring-purple-500/50" />
                  <span className="text-sm text-white/70 font-semibold">Featured</span>
                </label>
                {editSubFeatured && (
                  <div className="flex items-center gap-2">
                    <input type="number" min={1} max={365} value={editSubFeaturedDays} onChange={(e) => setEditSubFeaturedDays(Math.max(1, parseInt(e.target.value) || 30))} className="w-20 px-2 py-1.5 rounded-lg bg-white/[0.06] border border-white/[0.10] text-white text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/50" />
                    <span className="text-white/40 text-sm">days</span>
                  </div>
                )}
              </div>

              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={editSubUnlisted} onChange={(e) => setEditSubUnlisted(e.target.checked)} className="w-4 h-4 rounded bg-white/[0.06] border-white/[0.20] text-red-500 focus:ring-red-500/50" />
                <span className="text-sm text-red-400 font-semibold">Unlisted</span>
                <span className="text-[10px] text-white/30">(hidden from public page)</span>
              </label>

              <div className="bg-white/[0.04] rounded-lg p-3 border border-white/[0.06] text-[11px] text-white/40 space-y-1">
                <p>Tier: <span className="text-white/60 font-semibold">{editSub.submissionTier}</span> · Payment: <span className="text-white/60 font-semibold">{editSub.paymentStatus}</span></p>
                <p>Email: <span className="text-white/60">{editSub.contactEmail || '—'}</span></p>
                <p>Telegram: <span className="text-white/60">{editSub.contactTelegram || '—'}</span></p>
                <p>Website: <a href={editSubUrl || editSub.websiteUrl} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">{editSubUrl || editSub.websiteUrl}</a></p>
              </div>
            </div>

            <div className="flex flex-col gap-3 mt-6">
              {submissionCanGoLive(editSub) && (
                <button
                  type="button"
                  onClick={async () => {
                    await handleApprovePaid(editSub);
                    setEditSub(null);
                  }}
                  disabled={approvingId === editSub._id}
                  className="w-full py-2.5 rounded-lg text-sm font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-all disabled:opacity-40"
                >
                  {approvingId === editSub._id ? 'Publishing…' : 'Approve & go live'}
                </button>
              )}
              <div className="flex gap-3">
                <button onClick={() => setEditSub(null)} className="flex-1 py-2.5 rounded-lg text-sm font-semibold text-white/50 hover:text-white bg-white/[0.06] hover:bg-white/[0.10] border border-white/[0.08] transition-all">Cancel</button>
                <button onClick={saveSubEdit} disabled={subSaving} className="flex-1 py-2.5 rounded-lg text-sm font-bold bg-blue-600 hover:bg-blue-700 text-white transition-all disabled:opacity-40">{subSaving ? 'Saving...' : 'Save'}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit modal */}
      {editSlug && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4" onClick={() => setEditSlug(null)}>
          <div className="bg-[#141414] rounded-2xl border border-white/[0.10] shadow-2xl p-6 w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-white font-bold text-base mb-1">
              Edit
            </h3>
            <p className="text-white/40 text-sm mb-5">
              {allAdminTools.find((t) => t.slug === editSlug)?.name}
            </p>

            <div className="space-y-4">
              <div>
                <label className="text-[11px] font-semibold text-white/50 uppercase tracking-wider mb-1.5 block">Link</label>
                <input
                  type="url"
                  value={editUrl}
                  onChange={(e) => setEditUrl(e.target.value)}
                  placeholder="https://"
                  className="w-full px-3 py-2.5 rounded-lg bg-white/[0.06] border border-white/[0.10] text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-white/50 uppercase tracking-wider mb-1.5 block">Upvotes</label>
                <input
                  type="number"
                  min={0}
                  value={editUp}
                  onChange={(e) => setEditUp(Math.max(0, parseInt(e.target.value) || 0))}
                  className="w-full px-3 py-2.5 rounded-lg bg-white/[0.06] border border-white/[0.10] text-white text-sm focus:outline-none focus:ring-2 focus:ring-green-500/50"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-white/50 uppercase tracking-wider mb-1.5 block">Downvotes</label>
                <input
                  type="number"
                  min={0}
                  value={editDown}
                  onChange={(e) => setEditDown(Math.max(0, parseInt(e.target.value) || 0))}
                  className="w-full px-3 py-2.5 rounded-lg bg-white/[0.06] border border-white/[0.10] text-white text-sm focus:outline-none focus:ring-2 focus:ring-red-500/50"
                />
              </div>
              <div className="text-center">
                <span className={`text-lg font-bold ${editUp - editDown > 0 ? 'text-green-400' : editUp - editDown < 0 ? 'text-red-400' : 'text-white/30'}`}>
                  Score: {editUp - editDown > 0 ? '+' : ''}{editUp - editDown}
                </span>
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setEditSlug(null)}
                className="flex-1 py-2.5 rounded-lg text-sm font-semibold text-white/50 hover:text-white bg-white/[0.06] hover:bg-white/[0.10] border border-white/[0.08] transition-all"
              >
                Cancel
              </button>
              <button
                onClick={saveVotes}
                disabled={saving === editSlug}
                className="flex-1 py-2.5 rounded-lg text-sm font-bold bg-blue-600 hover:bg-blue-700 text-white transition-all disabled:opacity-40"
              >
                {saving === editSlug ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
