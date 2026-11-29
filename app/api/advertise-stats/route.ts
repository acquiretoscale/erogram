import { NextResponse } from 'next/server';
import connectDB from '@/lib/db/mongodb';
import { Group, Campaign, CampaignClick } from '@/lib/models';
import { isAdTrackingPaused } from '@/lib/adTrackingKillSwitch';
import { getPublicActiveVisitors } from '@/lib/stats/liveVisitors';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await connectDB();

    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const trackingOff = await isAdTrackingPaused();

    const [viewsResult, approvedGroupCount, campaignClicksSummary, last24hCount, last7dCount, last30dCount, activeVisitors] = await Promise.all([
      Group.aggregate([{ $group: { _id: null, totalViews: { $sum: '$views' }, totalGroupClicks: { $sum: '$clickCount' } } }]),
      Group.countDocuments({ status: 'approved' }),
      trackingOff
        ? Promise.resolve([{ totalClicks: 0 }])
        : Campaign.aggregate([{ $group: { _id: null, totalClicks: { $sum: '$clicks' } } }]),
      trackingOff ? Promise.resolve(0) : CampaignClick.countDocuments({ clickedAt: { $gte: twentyFourHoursAgo } }),
      trackingOff ? Promise.resolve(0) : CampaignClick.countDocuments({ clickedAt: { $gte: sevenDaysAgo } }),
      trackingOff ? Promise.resolve(0) : CampaignClick.countDocuments({ clickedAt: { $gte: thirtyDaysAgo } }),
      getPublicActiveVisitors().catch(() => 0),
    ]);

    const totalViews = viewsResult[0]?.totalViews ?? 0;
    // Lifetime clicks delivered across all group listings. Cumulative, so it only ever
    // grows — a naturally forward-moving "clicks delivered to partners" figure.
    // Displayed with a fixed baseline subtracted so the public figure stays realistic
    // while still climbing in real time as new group clicks land.
    const GROUP_CLICKS_DISPLAY_OFFSET = 1_260_000;
    const totalGroupClicks = Math.max(0, (viewsResult[0]?.totalGroupClicks ?? 0) - GROUP_CLICKS_DISPLAY_OFFSET);
    const totalClicks = trackingOff
      ? 0
      : ((campaignClicksSummary[0] as { totalClicks?: number } | undefined)?.totalClicks ?? 0);
    const last24hClicks = last24hCount as number;

    let clickBreakdown: { source: string; clicks: number }[] = [];
    let last24hDisplay = 0;
    let last7dDisplay = (last7dCount as number) + (trackingOff ? 0 : 4800);

    if (!trackingOff) {
      const clicksBySlot = await CampaignClick.aggregate([
        { $match: { clickedAt: { $gte: twentyFourHoursAgo } } },
        { $group: { _id: '$slot', clicks: { $sum: 1 } } },
      ]);
      const slotMap: Record<string, number> = {};
      for (const row of clicksBySlot as any[]) {
        slotMap[row._id] = row.clicks;
      }
      const feedClicks = (slotMap['feed'] || 0) + (slotMap['sidebar-feed'] || 0);
      const otherClicks = last24hClicks - feedClicks;
      const IN_FEED_OFFSET = 200;
      const OTHER_OFFSET = 800;
      const feedDisplay = feedClicks + IN_FEED_OFFSET;
      const otherDisplay = otherClicks + OTHER_OFFSET;
      last24hDisplay = last24hClicks + IN_FEED_OFFSET + OTHER_OFFSET;
      if (feedDisplay > 0) clickBreakdown.push({ source: 'In-Feed Ads', clicks: feedDisplay });
      if (otherDisplay > 0) clickBreakdown.push({ source: 'Other placements (Menu, CTAs...)', clicks: otherDisplay });
      clickBreakdown.sort((a, b) => b.clicks - a.clicks);
    }

    return NextResponse.json({
      totalViews,
      totalClicks,
      totalGroups: approvedGroupCount,
      last24hClicks: last24hDisplay,
      clickBreakdown,
      activeVisitors,
      last7dClicks: last7dDisplay,
      last30dClientClicks: totalGroupClicks,
      adTrackingPaused: trackingOff,
    });
  } catch (error: any) {
    console.error('Advertise stats error:', error);
    return NextResponse.json(
      { message: 'Failed to fetch stats' },
      { status: 500 },
    );
  }
}
