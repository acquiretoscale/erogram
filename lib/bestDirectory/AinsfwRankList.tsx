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

function Chevron({ dir, size = 18 }: { dir: Dir; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {dir === 'up' ? <path d="M6 15l6-6 6 6" /> : <path d="M6 9l6 6 6-6" />}
    </svg>
  );
}

type Live = { counts: Record<string, [number, number]>; votes: Record<string, Dir> };

function VoteButtons({ item, live }: { item: DirectoryRankItem; live: Live | null }) {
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

  // The page itself is cached: swap in the live numbers (and this device's vote) once they arrive.
  useEffect(() => {
    if (!live) return;
    const fresh = live.counts[slug];
    setCounts({ up: fresh?.[0] ?? 0, down: fresh?.[1] ?? 0 });
    setMine(live.votes[slug] ?? null);
  }, [live, slug]);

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

  return (
    <div className="flex flex-col items-center gap-1 shrink-0">
      <button
        type="button"
        onClick={() => vote('up')}
        disabled={busy}
        aria-pressed={mine === 'up'}
        aria-label={`Upvote ${item.name}`}
        className={`flex flex-col items-center justify-center w-14 h-16 sm:w-16 sm:h-[72px] rounded-xl border-2 transition-all active:scale-95 disabled:opacity-70 ${
          mine === 'up'
            ? 'bg-[#c0392f] border-[#c0392f] text-white shadow-[0_6px_16px_-6px_rgba(192,57,47,0.7)]'
            : 'bg-white border-gray-200 text-gray-700 hover:border-[#c0392f] hover:text-[#c0392f]'
        }`}
      >
        <Chevron dir="up" size={20} />
        <span className="text-[15px] font-extrabold tabular-nums leading-none mt-0.5">{counts.up.toLocaleString()}</span>
      </button>
      <button
        type="button"
        onClick={() => vote('down')}
        disabled={busy}
        aria-pressed={mine === 'down'}
        aria-label={`Downvote ${item.name}`}
        className={`inline-flex items-center gap-0.5 h-7 px-2 rounded-lg text-[12px] font-bold tabular-nums transition-colors disabled:opacity-70 ${
          mine === 'down' ? 'bg-gray-800 text-white' : 'text-gray-400 hover:text-gray-700 hover:bg-gray-100'
        }`}
      >
        <Chevron dir="down" size={14} />
        {counts.down.toLocaleString()}
      </button>
      {note ? <span className="max-w-[4.5rem] text-center text-[10px] leading-tight text-red-600">{note}</span> : null}
    </div>
  );
}

export default function AinsfwRankList({ items, ctaLabel }: { items: DirectoryRankItem[]; ctaLabel: string }) {
  const [live, setLive] = useState<Live | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch('/api/ainsfw/vote', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.counts) setLive({ counts: data.counts, votes: data.votes || {} });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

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
            <div className="flex items-start gap-3 sm:gap-4">
              <Link
                href={item.href}
                className="relative block shrink-0 w-20 h-20 sm:w-28 sm:h-28 overflow-hidden rounded-xl bg-gray-100 ring-1 ring-inset ring-black/5"
              >
                <FallbackImage src={imageSrc(item.image)} alt={item.name} sizes="(min-width: 640px) 112px, 80px" className="object-cover" priority={index < 4} />
                <span
                  className={`absolute top-1 left-1 min-w-[1.5rem] h-6 px-1.5 rounded-md text-[12px] font-black tabular-nums flex items-center justify-center ${
                    sponsored ? 'bg-amber-400 text-black' : 'bg-black/75 text-white'
                  }`}
                >
                  {sponsored ? '★' : `#${rank}`}
                </span>
              </Link>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-[17px] sm:text-xl font-bold leading-tight text-gray-900">
                    <Link href={item.href} className="hover:text-[#c0392f]">{item.name}</Link>
                  </h2>
                  {sponsored ? (
                    <span className="px-1.5 py-0.5 rounded bg-amber-400 text-[10px] font-black uppercase tracking-wider text-black">Featured</span>
                  ) : null}
                </div>
                {item.category ? (
                  <p className="text-[11px] uppercase tracking-[0.12em] text-gray-400 mt-0.5 truncate">{item.category}</p>
                ) : null}
                {item.description ? (
                  <p className="text-[13px] sm:text-sm text-gray-500 leading-snug mt-1 line-clamp-2">{shortText(item.description)}</p>
                ) : null}
                <Link
                  href={item.href}
                  className="inline-flex items-center mt-2 text-[12px] font-bold uppercase tracking-wider text-[#c0392f] hover:underline"
                >
                  {ctaLabel} →
                </Link>
              </div>
              <VoteButtons item={item} live={live} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}
