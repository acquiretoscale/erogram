'use client';

import Link from 'next/link';
import { useLocalePath } from '@/lib/i18n/client';

const LINKS = [
  { href: '/best-ainsfw', label: 'Best AI NSFW' },
  { href: '/best-ai-girlfriend', label: 'Best AI Girlfriend' },
  { href: '/best-undress-ai', label: 'Best Undress AI' },
  { href: '/best-ai-porn-generator', label: 'Best AI Porn Generator' },
] as const;

/** Bottom links on Best Telegram Groups pages. Homepage uses its own matching block. */
export default function UncensoredAiLinks() {
  const lp = useLocalePath();

  return (
    <section className="mt-16">
      <h2 className="text-2xl md:text-3xl font-black text-center mb-8">
        Explore the best Uncensored AI
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {LINKS.map((item) => (
          <Link
            key={item.href}
            href={lp(item.href)}
            className="glass p-5 rounded-2xl border border-white/10 hover:border-white/25 transition-colors text-center group"
          >
            <span className="text-lg font-bold group-hover:text-[#b31b1b] transition-colors">
              {item.label}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
