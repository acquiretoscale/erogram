'use client';

import { useCallback, useEffect, useState } from 'react';
import { approveAinsfwDraft, listAinsfwDrafts, rejectDraft } from '@/lib/actions/publisher';
import { approveExploreDraft, listExploreDrafts } from '@/lib/actions/exploreAdmin';
import { listPartnerDrafts, reviewPartnerDraft } from '@/lib/actions/linkExchangePartners';

type Row = {
  key: string;
  section: 'AI NSFW' | 'Porn websites' | 'Partners';
  name: string;
  url: string;
  dofollow: boolean;
  by: string;
  at: string;
  approve: (t: string) => Promise<unknown>;
  reject: (t: string) => Promise<unknown>;
};

/** Drafts from publishers and agents. Approve = goes live. Reject = deleted. */
export default function DraftsReviewTab() {
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const token = localStorage.getItem('token') || '';
    const [ai, porn, partners] = await Promise.all([listAinsfwDrafts(token), listExploreDrafts(token), listPartnerDrafts(token)]);
    setRows([
      ...ai.map((d): Row => ({
        key: `ai-${d.id}`, section: 'AI NSFW', name: d.name, url: d.url, dofollow: d.dofollow, by: d.by, at: d.at,
        approve: (t) => approveAinsfwDraft(t, d.id),
        reject: (t) => rejectDraft(t, { kind: 'ainsfw', id: d.id }),
      })),
      ...porn.map((d): Row => ({
        key: `porn-${d.categorySlug}-${d.siteKey}`, section: 'Porn websites', name: d.name, url: d.externalUrl, dofollow: d.dofollow, by: d.by, at: d.at,
        approve: (t) => approveExploreDraft(t, d.categorySlug, d.siteKey),
        reject: (t) => rejectDraft(t, { kind: 'porn', categorySlug: d.categorySlug, siteKey: d.siteKey }),
      })),
      ...partners.map((d): Row => ({
        key: `partner-${d.id}`, section: 'Partners', name: d.name, url: d.url, dofollow: d.dofollow, by: d.by, at: d.at,
        approve: (t) => reviewPartnerDraft(t, d.id, true),
        reject: (t) => reviewPartnerDraft(t, d.id, false),
      })),
    ].sort((a, b) => b.at.localeCompare(a.at)));
  }, []);

  useEffect(() => { void load(); }, [load]);

  const act = async (row: Row, kind: 'approve' | 'reject') => {
    setBusy(row.key);
    setError('');
    try {
      await row[kind](localStorage.getItem('token') || '');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
    } finally {
      setBusy('');
    }
  };

  if (!rows.length) return <p className="text-sm text-white/40 py-6">No drafts waiting.</p>;

  return (
    <div className="space-y-2">
      {error ? <p className="text-sm text-red-400">{error}</p> : null}
      {rows.map((row) => (
        <div key={row.key} className="flex items-center gap-3 rounded-lg border border-white/10 bg-white/[0.03] px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white truncate">{row.name}</p>
            <p className="text-[11px] text-white/40 truncate">
              {row.section} · {row.dofollow ? 'Dofollow' : 'Nofollow'} · by {row.by || 'unknown'} · <a href={row.url} target="_blank" rel="noopener noreferrer" className="underline">{row.url}</a>
            </p>
          </div>
          <button type="button" disabled={!!busy} onClick={() => void act(row, 'reject')} className="rounded-md bg-white/10 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-40">Reject</button>
          <button type="button" disabled={!!busy} onClick={() => void act(row, 'approve')} className="rounded-md bg-emerald-500 px-3 py-1.5 text-xs font-bold text-black disabled:opacity-40">Approve</button>
        </div>
      ))}
    </div>
  );
}
