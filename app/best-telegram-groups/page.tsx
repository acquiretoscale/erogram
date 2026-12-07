import React from 'react';
import { Metadata } from 'next';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import { visibleCategories, categorySlug } from '@/app/groups/constants';
import { getLocale, getPathname } from '@/lib/i18n/server';
import { getDictionary, LOCALES, localePath } from '@/lib/i18n';

import connectDB from '@/lib/db/mongodb';
import { Group } from '@/lib/models';
import { buildSocialMeta, buildMetadataAlternates, CANONICAL_BASE } from '@/lib/seo/socialMeta';
import UncensoredAiLinks from '@/components/UncensoredAiLinks';
import TopAiNsfwTools from '@/components/TopAiNsfwTools';
import { pickTopAiNsfw } from '@/lib/ainsfw/topAiNsfwPicks';

const canonicalBase = CANONICAL_BASE;

export async function generateMetadata(): Promise<Metadata> {
    const locale = await getLocale();
    const pathname = await getPathname();
    const dict = await getDictionary(locale);
    const alternates = buildMetadataAlternates(pathname, locale);
    const canonical = alternates?.canonical?.toString() || `${CANONICAL_BASE}${pathname}`;

    return {
        title: dict.meta.bestGroupsIndexTitle,
        description: dict.meta.bestGroupsIndexDesc,
        alternates,
        ...buildSocialMeta({
            title: dict.meta.bestGroupsIndexTitle,
            description: dict.meta.bestGroupsIndexDesc,
            url: canonical,
            type: 'website',
        }),
    };
}

export default async function BestGroupsIndexPage() {
    const locale = await getLocale();
    const dict = await getDictionary(locale);

    await connectDB();

    // Get categories with at least 1 approved group
    const categoryCounts = await Group.aggregate([
        { $match: { status: 'approved', premiumOnly: { $ne: true } } },
        { $group: { _id: '$category', count: { $sum: 1 } } }
    ]);
    const activeCategories = new Set(categoryCounts.map(c => c._id));

    const sortedCategories = visibleCategories
        .filter(c => c !== 'All' && activeCategories.has(c))
        .sort();

    return (
        <div className="min-h-screen bg-[#111111] text-[#f5f5f5]">
            <Navbar />

            <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-16">
                <div className="text-center mb-16">
                    <h1 className="text-4xl md:text-5xl lg:text-6xl font-black mb-6 leading-tight">
                        {dict.bestGroups.curatedTitle} <span className="gradient-text">{dict.bestGroups.topLists}</span>
                    </h1>
                    <p className="text-xl text-gray-400 max-w-2xl mx-auto">
                        {dict.bestGroups.indexDesc}
                    </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                    {sortedCategories.map((category) => (
                        <Link
                            key={category}
                            href={localePath(`/best-telegram-groups/${categorySlug(category)}`, locale)}
                            className="glass p-6 rounded-2xl hover-glow transition-all duration-300 group border border-white/5 hover:border-white/20"
                        >
                            <h2 className="text-xl font-bold mb-2 group-hover:text-[#b31b1b] transition-colors">
                                {dict.bestGroups.bestCategory.replace('{category}', category)}
                            </h2>
                            <p className="text-sm text-gray-400">
                                {dict.bestGroups.top10.replace('{category}', category)}
                            </p>
                        </Link>
                    ))}
                </div>
                <TopAiNsfwTools picks={pickTopAiNsfw('/best-telegram-groups')} />
                <UncensoredAiLinks />
            </main>
        </div>
    );
}
