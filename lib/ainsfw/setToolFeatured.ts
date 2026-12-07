import connectDB from '@/lib/db/mongodb';
import { AINsfwToolStats, Campaign, Advertiser } from '@/lib/models';

// Server-only helpers (not a server action file, so these are NOT callable from the browser).

export async function getOrCreateNsfwAdvertiser() {
  let adv = await Advertiser.findOne({ name: 'AI NSFW Featured' }).lean() as any;
  if (!adv) {
    adv = await Advertiser.create({ name: 'AI NSFW Featured', email: 'internal@erogram.biz', company: 'Internal', status: 'active' });
  }
  return adv._id;
}

/** Turn the featured flag (and its campaign) on or off. Callers must check auth first. */
export async function setToolFeatured(slug: string, featured: boolean): Promise<boolean> {
  await connectDB();

  const doc = await AINsfwToolStats.findOneAndUpdate(
    { slug },
    { $set: { featured } },
    { upsert: true, new: true },
  ) as any;

  if (featured) {
    if (doc.campaignId) {
      await Campaign.findByIdAndUpdate(doc.campaignId, { $set: { status: 'active', isVisible: true } });
    } else {
      const advertiserId = await getOrCreateNsfwAdvertiser();
      const now = new Date();
      const endDate = new Date(now.getFullYear() + 2, now.getMonth(), now.getDate());
      const campaign = await Campaign.create({
        advertiserId,
        name: `Featured NSFW: ${slug}`,
        internalName: slug,
        slot: 'ainsfw',
        creative: '',
        destinationUrl: `/${slug}`,
        startDate: now,
        endDate,
        status: 'active',
        isVisible: true,
        adType: 'featured-nsfw',
        description: `Featured AI NSFW tool: ${slug}`,
        buttonText: 'Try Now',
      });
      await AINsfwToolStats.findOneAndUpdate({ slug }, { $set: { campaignId: campaign._id } });
    }
  } else {
    if (doc.campaignId) {
      await Campaign.findByIdAndUpdate(doc.campaignId, { $set: { status: 'paused', isVisible: false } });
    }
  }

  return featured;
}
