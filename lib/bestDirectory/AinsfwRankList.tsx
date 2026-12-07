'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import FallbackImage from '@/components/FallbackImage';
import type { DirectoryRankItem } from './types';

const PLACEHOLDER = process.env.NEXT_PUBLIC_PLACEHOLDER_IMAGE_URL || '/assets/placeholder-no-image.png';
type Dir = 'up' | 'down';

function imageSrc(image: string) {
  if (image && (image.startsWith('https://') || image.startsWith('http://') || image.startsWith('/'))) return image;
  return PLACEHOLDER;
}

function shortText(text: string) {
  const compact = text.replace(/\s+/g, ' ').trim();
  if (compact.length <= 120) return compact;
  const slice = compact.slice(0, 120);
  const space = slice.lastIndexOf(' ');
  return `${slice.slice(0, space > 0 ? space : 120).trimEnd()}…`;
}

function Arrow({ dir, filled }: { dir: Dir; filled: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" aria-hidden>
      {dir === 'up' ? <path d="M12 4 3 15h6v5h6v-5h6z" /> : <path d="M12 20 3 9h6V4h6v5h6z" />}
    </svg>
  );
}

function VoteButtons({ item }: { item: DirectoryRankItem }) {
  const slug = item.bookmarkId;
  const storageKey = `ainsfw_vote_${slug}`;
  const [counts, setCounts] = useState({ up: item.upvotes ?? 0, down: item.downvotes ?? 0 });
  const [mine, setMine] = useState<Dir | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved === 'up' || saved === 'down') setMine(saved);
    } catch {}
  }, [storageKey]);

  const vote = async (dir: Dir) => {
    if (busy) return;
    const next = mine === dir ? null : dir;
    const prevMine = mine;
    const prevCounts = counts;
    // Optimistic update so the tap feels instant.
    setMine(next);
    setCounts((c) => ({
      up: c.up + (next === 'up' ? 1 : 0) - (prevMine === 'up' ? 1 : 0),
      down: c.down + (next === 'down' ? 1 : 0) - (prevMine === 'down' ? 1 : 0),
    }));
    setBusy(true);
    setNote('');
    try {
      const res = await fetch('/api/ainsfw/vote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, dir: next }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Vote failed');
      setCounts({ up: data.upvotes, down: data.downvotes });
      try {
        localStorage.setItem(storageKey, next || '');
      } catch {}
    } catch (err) {
      setMine(prevMine);
      setCounts(prevCounts);
      setNote(err instanceof Error ? err.message : 'Vote failed');
    } finally {
      setBusy(false);
    }
  };

  const base =
    'inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg border text-[13px] font-bold tabular-nums transition-colors disabled:opacity-60';
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => vote('up')}
        disabled={busy}
        aria-pressed={mine === 'up'}
        aria-label={`Upvote ${item.name}`}
        className={`${base} ${mine === 'up' ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-white border-gray-200 text-emerald-700 hover:bg-emerald-50'}`}
      >
        <Arrow dir="up" filled={mine === 'up'} />
        {counts.up.toLocaleString()}
      </button>
      <button
        type="button"
        onClick={() => vote('down')}
        disabled={busy}
        aria-pressed={mine === 'down'}
        aria-label={`Downvote ${item.name}`}
        className={`${base} ${mine === 'down' ? 'bg-gray-700 border-gray-700 text-white' : 'bg-white border-gray-200 text-gray-500 hover:bg-gray-50'}`}
      >
        <Arrow dir="down" filled={mine === 'down'} />
        {counts.down.toLocaleString()}
      </button>
      {note ? <span className="text-[11px] text-red-600">{note}</span> : null}
    </div>
  );
}

export default function AinsfwRankList({ items, ctaLabel }: { items: DirectoryRankItem[]; ctaLabel: string }) {
  let rank = 0;
  return (
    <ol className="space-y-2.5 mb-16">
      {items.map((item, index) => {
        const sponsored = Boolean(item.sponsored);
        if (!sponsored) rank += 1;
        return (
          <li
            key={item.href}
            className={`relative rounded-xl bg-white p-3 sm:p-4 ${
              sponsored ? 'ring-2 ring-amber-400 shadow-[0_6px_24px_-10px_rgba(251,191,36,0.6)]' : 'border border-black/[0.06]'
            }`}
          >
            <div className="flex gap-3">
              <div className="flex flex-col items-center gap-1.5 shrink-0">
                <span className={`w-8 text-center text-lg font-black tabular-nums ${sponsored ? 'text-amber-500' : 'text-[#c0392f]'}`}>
                  {sponsored ? '★' : rank}
                </span>
                <Link href={item.href} className="relative block w-14 h-14 sm:w-16 sm:h-16 overflow-hidden rounded-lg bg-gray-100 ring-1 ring-inset ring-black/5">
                  <FallbackImage src={imageSrc(item.image)} alt={item.name} sizes="64px" className="object-cover" priority={index < 4} />
                </Link>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-[17px] sm:text-lg font-bold leading-tight text-gray-900">
                    <Link href={item.href} className="hover:text-[#c0392f]">{item.name}</Link>
                  </h2>
                  {sponsored ? (
                    <span className="px-1.5 py-0.5 rounded bg-amber-400 text-[10px] font-black uppercase tracking-wider text-black">Sponsored</span>
                  ) : null}
                </div>
                {item.category ? (
                  <p className="text-[11px] uppercase tracking-[0.12em] text-gray-400 mt-0.5">{item.category}</p>
                ) : null}
                {item.description ? (
                  <p className="text-[13px] sm:text-sm text-gray-500 leading-snug mt-1 line-clamp-2">{shortText(item.description)}</p>
                ) : null}
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between gap-2">
              <VoteButtons item={item} />
              <Link
                href={item.href}
                className="inline-flex items-center h-9 px-3.5 rounded-lg bg-[#c0392f] text-white text-[11px] font-bold uppercase tracking-wider whitespace-nowrap hover:opacity-90"
              >
                {ctaLabel} →
              </Link>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
