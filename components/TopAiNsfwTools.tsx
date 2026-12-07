import Link from 'next/link';
import type { TopAiNsfwBlockData } from '@/lib/ainsfw/topAiNsfwPicks';

/** Internal links from Telegram pages to our AI NSFW section. No hooks: works on server and client pages. */
export default function TopAiNsfwTools({ data, className = 'mt-16' }: { data?: TopAiNsfwBlockData | null; className?: string }) {
  const tools = data?.tools || [];
  const categories = data?.categories || [];
  if (tools.length === 0) return null;
  return (
    <section className={`${className} rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-6`} aria-labelledby="top-ai-nsfw-tools">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 id="top-ai-nsfw-tools" className="text-xl sm:text-2xl font-black text-white tracking-tight">
            Top AI NSFW tools
          </h2>
          <p className="mt-1 text-sm text-white/55">The newest AI girlfriends, image generators and chat tools on EROGRAM.</p>
        </div>
        <Link href="/ainsfw" className="hidden sm:inline shrink-0 text-sm font-semibold text-[#4ade80] hover:text-[#86efac] underline underline-offset-2">
          Browse all AI NSFW tools
        </Link>
      </div>

      <ul className="mt-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {tools.map((tool) => (
          <li key={tool.href}>
            <Link
              href={tool.href}
              className="group block h-full overflow-hidden rounded-xl border border-white/10 bg-black/40 hover:border-[#22c55e]/60 transition-colors"
            >
              <div className="aspect-[4/3] bg-white/[0.04] overflow-hidden">
                {tool.image && (
                  <img
                    src={tool.image}
                    alt={`${tool.name} ${tool.category}`.trim()}
                    loading="lazy"
                    decoding="async"
                    width={320}
                    height={240}
                    className="h-full w-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                )}
              </div>
              <div className="px-3 py-2.5">
                <span className="block text-[15px] font-bold text-white leading-tight">{tool.name}</span>
                <span className="block mt-0.5 text-xs text-white/50">{tool.category}</span>
              </div>
            </Link>
          </li>
        ))}
      </ul>

      {categories.length > 0 && (
        <>
          <h3 className="mt-6 text-sm font-black uppercase tracking-[0.14em] text-white/70">Best AI tools by category</h3>
          <ul className="mt-3 grid grid-cols-2 lg:grid-cols-4 gap-3">
            {categories.map((cat) => (
              <li key={cat.href}>
                <Link
                  href={cat.href}
                  className="group relative block aspect-[16/9] overflow-hidden rounded-xl border border-white/10 bg-black/40 hover:border-[#22c55e]/60 transition-colors"
                >
                  {cat.image && (
                    <img
                      src={cat.image}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      width={320}
                      height={180}
                      className="absolute inset-0 h-full w-full object-cover opacity-60 group-hover:opacity-75 transition-opacity"
                    />
                  )}
                  <span className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />
                  <span className="absolute inset-x-0 bottom-0 p-3 text-sm sm:text-[15px] font-bold text-white leading-tight">{cat.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="mt-4 sm:hidden text-sm font-semibold">
        <Link href="/ainsfw" className="text-[#4ade80] underline underline-offset-2">
          Browse all AI NSFW tools
        </Link>
      </div>
    </section>
  );
}
