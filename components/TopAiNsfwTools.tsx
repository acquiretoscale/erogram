import Link from 'next/link';
import type { TopAiNsfwPick } from '@/lib/ainsfw/topAiNsfwPicks';

/** Internal links from Telegram pages to our AI NSFW section. No hooks: works on server and client pages. */
export default function TopAiNsfwTools({ picks, className = 'mt-16' }: { picks: TopAiNsfwPick[]; className?: string }) {
  if (!picks || picks.length === 0) return null;
  return (
    <section className={`${className} rounded-2xl border border-white/10 bg-white/[0.03] p-5 sm:p-6`} aria-labelledby="top-ai-nsfw-tools">
      <h2 id="top-ai-nsfw-tools" className="text-xl sm:text-2xl font-black text-white tracking-tight">
        Top AI NSFW tools
      </h2>
      <p className="mt-1 text-sm text-white/55">
        AI girlfriends, image generators and chat tools our visitors use the most.
      </p>
      <ul className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        {picks.map((pick) => (
          <li key={pick.href}>
            <Link
              href={pick.href}
              className="block h-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 hover:border-[#22c55e]/60 transition-colors"
            >
              <span className="block text-[15px] font-bold text-white">{pick.name}</span>
              <span className="block text-xs text-white/50">{pick.category}</span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold">
        <Link href="/ainsfw" className="text-[#4ade80] hover:text-[#86efac] underline underline-offset-2">
          Browse all AI NSFW tools
        </Link>
        <Link href="/best-ainsfw" className="text-[#4ade80] hover:text-[#86efac] underline underline-offset-2">
          Best AI NSFW tools ranked
        </Link>
      </div>
    </section>
  );
}
