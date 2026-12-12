import mongoose, { Schema, models, model, type Model } from 'mongoose';

/** Dev HMR keeps stale Mongoose compilations — enum/schema edits need a fresh model. */
function freshModel(name: string, schema: Schema): Model<any> {
  if (process.env.NODE_ENV !== 'production' && mongoose.models[name]) {
    delete mongoose.models[name];
  }
  return (models[name] || model(name, schema)) as Model<any>;
}

// User Schema
export const userSchema = new Schema(
  {
    username: { type: String, required: true, unique: true },
    email: { type: String, sparse: true, default: undefined },
    password: { type: String },
    /** Publisher role: can add/edit listings via the publisher panel. Set in /admin/users. */
    isPublisher: { type: Boolean, default: false },
    /** Publisher may publish live. Off = drafts only (an admin approves). */
    canPublish: { type: Boolean, default: false },
    /** SHA-256 of the publisher's permanent API key (egk_...). The key itself is never stored. */
    apiKeyHash: { type: String, default: null, select: false, index: true },
    emailVerified: { type: Boolean, default: false },
    emailVerifyToken: { type: String, default: null },
    emailVerifyTokenExpires: { type: Date, default: null },
    passwordResetToken: { type: String, default: null },
    passwordResetTokenExpires: { type: Date, default: null },
    telegramId: { type: Number, unique: true, sparse: true },
    telegramUsername: { type: String, default: null },
    firstName: { type: String, default: null },
    bio: { type: String, default: null, maxlength: 160 },
    photoUrl: { type: String, default: null },
    sex: { type: String, enum: ['male', 'female', null], default: null },
    ip: { type: String },
    userAgent: { type: String },
    browser: { type: String },
    os: { type: String },
    device: { type: String },
    country: { type: String },
    city: { type: String },
    timezone: { type: String },
    language: { type: String },
    referrer: { type: String },
    lastLogin: { type: Date },
    loginCount: { type: Number, default: 0 },
    joinedGroups: [{ type: Schema.Types.ObjectId, ref: 'Group' }],
    savedGroups: [{ type: Schema.Types.ObjectId, ref: 'Group' }],
    isAdmin: { type: Boolean, default: false },
    /**
     * SEED USER / NOT A REAL USER.
     * Ghost account for community/engagement seeding only.
     * No email, no Telegram, no Google, never logged in as a person.
     * ALWAYS filter `{ isSeedUser: { $ne: true } }` when counting or treating "real users".
     */
    isSeedUser: { type: Boolean, default: false, index: true },
    isProfileVisible: { type: Boolean, default: true },
    hideTelegramHandle: { type: Boolean, default: false },
    showTelegramHandle: { type: Boolean, default: true },
    showNicknameUnderGroups: { type: Boolean, default: true },
    premium: { type: Boolean, default: false },
    premiumPlan: { type: String, enum: ['monthly', 'quarterly', 'yearly', 'lifetime', null], default: null },
    premiumSince: { type: Date, default: null },
    premiumExpiresAt: { type: Date, default: null },
    paymentMethod: { type: String, enum: ['stars', 'crypto', null], default: null },
    lastPaymentChargeId: { type: String, default: null },
    savedCreators: [{ type: Schema.Types.ObjectId, ref: 'OnlyFansCreator' }],
    /** Unified My Likes order keys: "group:id", "bot:id", "onlyfans:id", "ainsfw:slug" */
    savedLikesOrder: { type: [String], default: [] },
    /** My Likes media grid order — ProfileFeedLike mediaKey strings */
    likedMediaOrder: { type: [String], default: [] },
    interests: { type: [String], default: [] },
    aiInterests: { type: [String], default: [] },
    preferredPlatforms: { type: [String], default: [] },
    interestedInAI: { type: Boolean, default: false },
    onboardingCompleted: { type: Boolean, default: false },
    profileTheme: {
      type: String,
      enum: ['light', 'night', 'cyberpunk', 'onlyfans', 'pornhub', 'telegram', 'erogram', 'console', null],
      default: null,
    },
    stats: {
      groupsCreated: { type: Number, default: 0 },
      groupsSaved: { type: Number, default: 0 },
      commentsPosted: { type: Number, default: 0 },
      lastActivity: { type: Date, default: Date.now },
    },
    /** Set when the logged-in user accepts the PWA install prompt (Android/Chrome). */
    pwaInstalledAt: { type: Date, default: null },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

// Group Schema
export const groupSchema = new Schema(
  {
    name: { type: String, required: true },
    slug: { type: String, required: true, unique: true },
    category: { type: String, default: '' },
    country: { type: String, default: '' },
    categories: { type: [String], default: [] },
    telegramLink: {
      type: String,
      required: function () {
        return !this.isAdvertisement;
      },
      validate: {
        validator: function (v: string) {
          if (this.isAdvertisement) return true;
          return /^https:\/\/t\.me\/.+$/.test(v);
        },
        message: 'Telegram link must start with https://t.me/',
      },
    },
    description: { type: String, required: true },
    description_de: { type: String, default: '' },
    description_es: { type: String, default: '' },
    image: {
      type: String,
      required: [true, 'Group image is required'],
      default: '/assets/image.jpg',
    },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    createdByUsername: { type: String, default: '' },
    status: { type: String, enum: ['pending', 'approved', 'rejected', 'scheduled', 'deleted'], default: 'pending' },
    deletedAt: { type: Date, default: null },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },
    createdAt: { type: Date, default: Date.now },
    pinned: { type: Boolean, default: false },
    featured: { type: Boolean, default: false },
    featuredOrder: { type: Number, default: 999 },
    featuredAt: { type: Date, default: null },
    boosted: { type: Boolean, default: false },
    boostExpiresAt: { type: Date, default: null },
    boostDuration: { type: String, enum: ['1d', '7d', '10d', '14d', '30d', 'lifetime', null], default: null },
    paidBoost: { type: Boolean, default: false },
    paidBoostStars: { type: Number, default: null },
    lastPaymentChargeId: { type: String, default: null },
    topGroupSlot: { type: Number, default: null },
    // CSV bulk-import scheduling fields
    scheduledPublishAt: { type: Date, default: null },
    importBatchId: { type: String, default: null },
    importSource: { type: String, default: null },
    sourceImageUrl: { type: String, default: null },
    publishedAt: { type: Date, default: null },
    views: { type: Number, default: 0 },
    weeklyViews: { type: Number, default: 0 },
    weeklyClicks: { type: Number, default: 0 },
    /** Daily view counts for last-48h: key = "YYYY-MM-DD" (UTC), value = count */
    viewsByDay: { type: Map, of: Number, default: new Map() },
    isAdvertisement: { type: Boolean, default: false },
    advertisementUrl: { type: String },
    advertiserId: { type: Schema.Types.ObjectId, ref: 'Advertiser', required: false },
    clickCount: { type: Number, default: 0 },
    /** Daily click counts for last-48h: key = "YYYY-MM-DD" (UTC), value = count */
    clickCountByDay: { type: Map, of: Number, default: new Map() },
    lastClickedAt: { type: Date },
    memberCount: { type: Number, default: 0 },
    memberCountUpdatedAt: { type: Date },
    verified: { type: Boolean, default: false },
    premiumOnly: { type: Boolean, default: false },
    showOnVaultTeaser: { type: Boolean, default: false },
    vaultTeaserOrder: { type: Number, default: 999 },
    vaultCategories: { type: [String], default: [] },
    hideFromStories: { type: Boolean, default: false },
    storyViews: { type: Number, default: 0 },
    likes: { type: Number, default: 0 },
    dislikes: { type: Number, default: 0 },
    linkedCreatorSlug: { type: String, default: '' },
    contactTelegram: { type: String, default: '' },
    contactEmail: { type: String, default: '' },
  },
  { timestamps: true }
);

groupSchema.index({ createdBy: 1, status: 1 });
groupSchema.index({ status: 1, scheduledPublishAt: 1 });
groupSchema.index({ publishedAt: 1 });
groupSchema.index({ premiumOnly: 1, status: 1 });
groupSchema.index({ showOnVaultTeaser: 1, vaultTeaserOrder: 1 });
groupSchema.index({ categories: 1, status: 1 });
groupSchema.index({ featured: 1, featuredOrder: 1 });
groupSchema.index({ boosted: 1, boostExpiresAt: 1 });
groupSchema.index({ topGroupSlot: 1 });
// Top Groups candidate scan sorts approved groups by recent clicks.
groupSchema.index({ status: 1, weeklyClicks: -1, views: -1 });

// Post/Comment Schema
export const postSchema = new Schema(
  {
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', required: true },
    author: { type: Schema.Types.ObjectId, ref: 'User' }, // Optional for anonymous reviews
    authorName: { type: String, default: 'Anonymous' }, // For anonymous reviews
    content: { type: String, required: true },
    rating: { type: Number, min: 1, max: 5, required: true },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'approved' }, // For moderation
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },
    ip: { type: String }, // For rate limiting
    userAgent: { type: String },
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);
// Review counts and ratings are looked up by group on every group page.
postSchema.index({ groupId: 1, status: 1 });

// Report Schema
export const reportSchema = new Schema(
  {
    type: { type: String, enum: ['group'], required: true },
    targetId: { type: Schema.Types.ObjectId, required: true },
    reportedBy: { type: Schema.Types.ObjectId, ref: 'User' }, // Optional for anonymous reports
    reason: { type: String, required: true },
    status: { type: String, enum: ['pending', 'resolved'], default: 'pending' },
    createdAt: { type: Date, default: Date.now },
    groupDetails: { type: Object },
    createdBy: { type: Object },
  },
  { timestamps: true }
);

// Article Schema
export const articleSchema = new Schema(
  {
    title: { type: String, required: true },
    slug: { type: String, required: true, unique: true },
    content: { type: String, required: true },
    excerpt: { type: String, required: false }, // No default - will be explicitly set
    featuredImage: { type: String, required: false }, // No default - will be explicitly set
    author: { type: Schema.Types.ObjectId, ref: 'User', required: false }, // No default - will be explicitly set
    status: { type: String, enum: ['draft', 'published'], default: 'draft', required: true },
    publishedAt: { type: Date, required: false },
    views: { type: Number, default: 0 },
    weeklyViews: { type: Number, default: 0 },
    viewsByDay: { type: Map, of: Number, default: new Map() },
    advertiserId: { type: Schema.Types.ObjectId, ref: 'Advertiser', required: false },
    tags: [{ type: String }],
    // Blog category slug: 'ai-nsfw' | 'telegram-groups-bots' | 'onlyfans-creators' | 'adult-entertainment' | 'asian-porn' | 'jav-porn' | 'sex-wellness'
    blogCategory: { type: String, default: 'adult-entertainment' },
    // Byline author — references an Author doc by slug (see authorSchema). Default 'eros'.
    authorSlug: { type: String, default: 'eros' },
    // Manual pick for the /blog "Must Read" cover. Not auto-newest.
    featured: { type: Boolean, default: false, index: true },
    // SEO Metadata fields
    metaTitle: { type: String, required: false },
    metaDescription: { type: String, required: false },
    metaKeywords: { type: String, required: false },
    ogImage: { type: String, required: false },
    ogTitle: { type: String, required: false },
    ogDescription: { type: String, required: false },
    twitterCard: { type: String, enum: ['summary', 'summary_large_image'], default: 'summary_large_image', required: false },
    twitterImage: { type: String, required: false },
    twitterTitle: { type: String, required: false },
    twitterDescription: { type: String, required: false },
    videoBlocks: [{
      url: { type: String, required: true },
      caption: { type: String },
      link: { type: String },
      linktext: { type: String },
      position: { type: String, enum: ['after_intro', 'middle', 'end'], default: 'end' },
    }],
    ctaBlocks: [{
      url: { type: String, required: true },
      text: { type: String, required: true },
      headline: { type: String },
      description: { type: String },
      position: { type: String, enum: ['after_intro', 'middle', 'end'], default: 'end' },
    }],
  },
  {
    timestamps: true,
    strictPopulate: false,
    minimize: false // Don't omit empty objects
  }
);

// Create indexes for performance
articleSchema.index({ status: 1, publishedAt: -1, createdAt: -1 });
articleSchema.index({ author: 1 });
articleSchema.index({ blogCategory: 1, status: 1, publishedAt: -1 });
// Note: slug index is already created by unique: true constraint, no need to duplicate

// Advert Schema
export const advertSchema = new Schema(
  {
    name: { type: String, required: true },
    slug: { type: String, required: true, unique: true },
    category: { type: String, required: true },
    country: { type: String, required: true },
    url: {
      type: String, required: true, validate: {
        validator: function (v: string) {
          return /^https?:\/\//.test(v);
        },
        message: 'URL must start with http:// or https://'
      }
    },
    description: { type: String, required: true },
    image: { type: String, required: true, default: '/assets/image.jpg' },
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
    pinned: { type: Boolean, default: false },
    clickCount: { type: Number, default: 0 },
    lastClickedAt: { type: Date },
    views: { type: Number, default: 0 },
    // Popup advert fields
    isPopupAdvert: { type: Boolean, default: false },
    buttonText: { type: String, default: 'Visit Site' },
    redirectTimer: { type: Number, default: 7 }, // Countdown in seconds
    // Additional buttons
    button2Enabled: { type: Boolean, default: false },
    button2Text: { type: String, default: '' },
    button2Url: { type: String, default: '' },
    button3Enabled: { type: Boolean, default: false },
    button3Text: { type: String, default: '' },
    button3Url: { type: String, default: '' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

// Bot Schema
export const botSchema = new Schema(
  {
    name: { type: String, required: true },
    slug: { type: String, required: true, unique: true },
    category: { type: String, default: '' },
    country: { type: String, default: '' },
    categories: { type: [String], default: [] },
    telegramLink: {
      type: String,
      required: function () {
        return !this.isAdvertisement;
      },
      validate: {
        validator: function (v: string) {
          if (this.isAdvertisement) return true;
          return /^https:\/\/t\.me\/.+$/.test(v);
        },
        message: 'Telegram link must start with https://t.me/',
      },
    },
    description: { type: String, required: true },
    description_de: { type: String, default: '' },
    description_es: { type: String, default: '' },
    image: {
      type: String,
      required: [true, 'Bot image is required'],
      default: '/assets/image.jpg',
    },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    createdByUsername: { type: String, default: '' },
    status: { type: String, enum: ['pending', 'approved', 'rejected', 'deleted'], default: 'pending' },
    deletedAt: { type: Date, default: null },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },
    createdAt: { type: Date, default: Date.now },
    pinned: { type: Boolean, default: false },
    topBot: { type: Boolean, default: false },
    /** Fixed Top Bots row on /bots (1–4). Cleared when slot reassigned. */
    topBotSlot: { type: Number, default: null },
    showVerified: { type: Boolean, default: false },
    featured: { type: Boolean, default: false },
    featuredOrder: { type: Number, default: 999 },
    featuredAt: { type: Date, default: null },
    boosted: { type: Boolean, default: false },
    boostExpiresAt: { type: Date, default: null },
    boostDuration: { type: String, enum: ['1d', '7d', '14d', '30d', 'lifetime', null], default: null },
    paidBoost: { type: Boolean, default: false },
    paidBoostStars: { type: Number, default: null },
    lastPaymentChargeId: { type: String, default: null },
    publishedAt: { type: Date, default: null },
    views: { type: Number, default: 0 },
    isAdvertisement: { type: Boolean, default: false },
    advertisementUrl: { type: String },
    clickCount: { type: Number, default: 0 },
    clickCountByDay: { type: Map, of: Number, default: new Map() },
    lastClickedAt: { type: Date },
    memberCount: { type: Number, default: 0 },
    memberCountUpdatedAt: { type: Date },
    contactTelegram: { type: String, default: '' },
    contactEmail: { type: String, default: '' },
  },
  { timestamps: true }
);

botSchema.index({ createdBy: 1, status: 1 });
botSchema.index({ categories: 1, status: 1 });
botSchema.index({ topBotSlot: 1 });

// Category Schema
export const categorySchema = new Schema(
  {
    name: { type: String, required: true, unique: true },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

// Country Schema
export const countrySchema = new Schema(
  {
    name: { type: String, required: true, unique: true },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

// Join Page Button Configuration Schema
export const buttonConfigSchema = new Schema(
  {
    button1: {
      text: { type: String, required: true, default: 'Join Telegram' },
      link: { type: String, required: true, default: '' },
      color: { type: String, required: true, default: 'from-blue-500 to-purple-600' },
    },
    button2: {
      text: { type: String, required: true, default: 'Browse Groups' },
      link: { type: String, required: true, default: '/groups' },
      color: { type: String, required: true, default: 'from-green-500 to-emerald-600' },
    },
    button3: {
      text: { type: String, required: true, default: 'Learn More' },
      link: { type: String, required: true, default: '/' },
      color: { type: String, required: true, default: 'from-orange-500 to-red-600' },
    },
  },
  { timestamps: true }
);


// Site Configuration Schema
export const siteConfigSchema = new Schema(
  {
    navbarButton1: {
      text: { type: String, required: true, default: 'Casual dating' },
      url: { type: String, required: true, default: 'https://go.cm-trk6.com/aff_c?offer_id=11167&aff_id=93961&url_id=19191&source=erogramx.com&aff_sub=feed' },
      enabled: { type: Boolean, default: true },
    },
    navbarButton2: {
      text: { type: String, required: true, default: '' },
      url: { type: String, required: true, default: '' },
      enabled: { type: Boolean, default: false },
    },
    navbarButton3: {
      text: { type: String, required: true, default: '' },
      url: { type: String, required: true, default: '' },
      enabled: { type: Boolean, default: false },
    },
    filterBanner1: {
      enabled: { type: Boolean, default: false },
      title: { type: String, default: '' },
      description: { type: String, default: '' },
      image: { type: String, default: '' },
      url: { type: String, default: '' },
      buttonText: { type: String, default: 'Visit Site' },
    },
    filterBanner2: {
      enabled: { type: Boolean, default: false },
      title: { type: String, default: '' },
      description: { type: String, default: '' },
      image: { type: String, default: '' },
      url: { type: String, default: '' },
      buttonText: { type: String, default: 'Visit Site' },
    },
    filterBanner3: {
      enabled: { type: Boolean, default: false },
      title: { type: String, default: '' },
      description: { type: String, default: '' },
      image: { type: String, default: '' },
      url: { type: String, default: '' },
      buttonText: { type: String, default: 'Visit Site' },
    },
    filterButton: {
      text: { type: String, default: '' },
      url: { type: String, default: '' },
    },
    topBanner: {
      imageUrl: { type: String, default: '' },
      url: { type: String, default: '' },
    },
    generalSettings: {
      type: Schema.Types.Mixed,
      default: () => ({}),
    },
    vaultTeaserCategories: {
      type: [{ name: String, visible: { type: Boolean, default: true }, order: { type: Number, default: 0 } }],
      default: [],
    },
    mediakit: {
      type: Schema.Types.Mixed,
      default: null,
    },
  },
  { timestamps: true }
);

// Tracking/Analytics Event Schema
//
// This is intentionally permissive (strict: false) to avoid breaking any existing
// analytics payloads written by API routes.
export const trackingEventSchema = new Schema(
  {},
  {
    timestamps: true,
    strict: false,
    minimize: false,
  }
);

// Type for a tracking event document (fields are dynamic)
export type TrackingEvent = mongoose.Document & {
  createdAt: Date;
  updatedAt: Date;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
};

// System Configuration Schema
export const systemConfigSchema = new Schema(
  {
    key: { type: String, required: true, unique: true }, // e.g., 'view_reset'
    value: { type: Schema.Types.Mixed },
    lastUpdated: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

// Image Schema (stores uploaded images as binary in MongoDB)
export const imageSchema = new Schema(
  {
    data: { type: Buffer, required: true },
    contentType: { type: String, required: true },
    filename: { type: String, required: true },
  },
  { timestamps: true }
);

// Advertiser Schema
export const advertiserSchema = new Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true },
    company: { type: String, default: '' },
    logo: { type: String, default: '' },
    notes: { type: String, default: '' },
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
    // Per-advertiser daily click cap across ALL their ads platform-wide (brain: ad-vision).
    // 0 or null = uncapped. When today's clicks >= cap, ALL this advertiser's ads yield
    // their slots to other advertisers / Erogram-own ads for the rest of the UTC day.
    dailyClickCap: { type: Number, default: 0 },
    // OF Agency tag: an advertiser flagged as an OnlyFans agency. Their OF-creator ads roll up
    // under them for reporting; this is the on-ramp to per-agency self-serve accounts later.
    // Plain flag (not a new entity) so OF tracking can be cut/filtered fast without a mess.
    isOfAgency: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// Campaign Schema
export const campaignSchema = new Schema(
  {
    advertiserId: { type: Schema.Types.ObjectId, ref: 'Advertiser', required: true },
    name: { type: String, required: true },
    internalName: { type: String, default: '' },
    slot: {
      type: String,
      enum: ['top-banner', 'homepage-hero', 'feed', 'navbar-cta', 'join-cta', 'filter-cta', 'sidebar-feed', 'article-link', 'ainsfw', 'trending-on-erogram'],
      required: true,
    },
    creative: { type: String, required: false, default: '' },
    destinationUrl: {
      type: String,
      required: true,
      validate: {
        validator: function (v: string) {
          return /^https?:\/\//.test(v) || /^\//.test(v);
        },
        message: 'URL must start with http://, https://, or /',
      },
    },
    startDate: { type: Date, required: true },
    endDate: { type: Date, default: null },
    status: { type: String, enum: ['active', 'paused', 'ended'], default: 'active' },
    isVisible: { type: Boolean, default: true },
    impressions: { type: Number, default: 0 },
    clicks: { type: Number, default: 0 },
    // Feed-specific fields
    position: { type: Number, default: null },
    feedTier: { type: Number, default: null }, // 1=top, 2=middle, 3=bottom (only for slot=feed)
    tierSlot: { type: Number, default: null }, // 1-5 within tier (1=Top Groups, 2=after 2 groups, 3=after 7, 4=after 12+loops, 5=Featured Bot)
    description: { type: String, default: '' },
    category: { type: String, default: 'All' },
    country: { type: String, default: 'All' },
    buttonText: { type: String, default: 'Visit Site' },
    // Home In Feed block format: 'banner' = 1 wide image/video, 'card' = part of the 4-up grid.
    blockFormat: { type: String, enum: ['banner', 'card'], default: 'card' },
    // Optional video URL for video ad variant (feed slot only)
    videoUrl: { type: String, default: '' },
    // Configurable badge label (e.g. "Trending", "Hot", "New") — shown on the card
    badgeText: { type: String, default: '' },
    // Show a verified checkmark next to the ad title (like Instagram verified)
    verified: { type: Boolean, default: false },
    // Optional fixed star rating shown on the card (overrides random seeded rating when set).
    adRating: { type: Number, default: null },
    adReviewCount: { type: Number, default: null },
    // Ad type: 'advertiser' (image/video), 'premium' (group mosaic), 'featured-bot' (slot-5 bot spotlight),
    // 'featured-nsfw' (nsfw spotlight), or 'onlyfans-creator' (single OF creator campaign — renders like image ad)
    adType: { type: String, enum: ['advertiser', 'premium', 'featured-bot', 'featured-nsfw', 'onlyfans-creator'], default: 'advertiser' },
    // For onlyfans-creator ads: the creator's username (for display + linkback). destinationUrl stores the OF URL.
    ofUsername: { type: String, default: '' },
    // UNIFIED OF SYNC (brain: ad-engine-unify): the TrendingOFCreator featured slot this campaign mirrors.
    ofTrendingId: { type: Schema.Types.ObjectId, ref: 'TrendingOFCreator', default: null },
    // For premium ads: which category to pull featured groups from
    premiumCategory: { type: String, default: '' },
    // For premium ads: hand-picked group IDs to show (overrides automatic category query)
    premiumGroupIds: { type: [Schema.Types.ObjectId], default: [] },
    // Social proof indicator shown on the card: 'none' | 'visiting' | 'clicks' | 'trending' | 'random'
    socialProof: { type: String, enum: ['none', 'visiting', 'clicks', 'trending', 'random'], default: 'random' },
    // Banner page targeting: which surfaces this top-banner/homepage-hero appears on (empty = all).
    // See lib/bannerPages.ts (hub vs individual vs ranking families).
    bannerPages: { type: [String], default: [] },
    // Banner device targeting: 'all' | 'mobile' | 'desktop'
    bannerDevice: { type: String, enum: ['all', 'mobile', 'desktop'], default: 'all' },

    // ── UNIFIED AD ENGINE (additive — brain node: ad-engine-unify) ──
    // Named placements this ad targets (e.g. ['top-groups-1','feed-2']). See lib/adPlacements.ts.
    // EMPTY = legacy tierSlot/feedTier logic still applies (full back-compat, nothing changes).
    placements: { type: [String], default: [] },
    // Keyword/category targeting for niche placements (Phase 4): e.g. ['MILF'] → show on MILF pages.
    targetKeywords: { type: [String], default: [] },
    // Optional rotation weight (% visibility share when multiple ads share a slot). null = equal rotation.
    weight: { type: Number, default: null },
    // Optional daily click cap. When reached, the ad yields its slot for the day. null = uncapped.
    dailyClickCap: { type: Number, default: null },
    // Priority tier for slot resolution. 'normal' | 'boost' (boost = higher fill priority). Logic later.
    priority: { type: String, enum: ['normal', 'boost'], default: 'normal' },
  },
  { timestamps: true }
);

campaignSchema.index({ slot: 1, status: 1, isVisible: 1, startDate: 1, endDate: 1 });
campaignSchema.index({ slot: 1, feedTier: 1, tierSlot: 1 });

// CampaignClick Schema (for per-day click stats; Campaign.clicks is the all-time total)
export const campaignClickSchema = new Schema(
  {
    campaignId: { type: Schema.Types.ObjectId, ref: 'Campaign', required: true },
    clickedAt: { type: Date, required: true, default: Date.now },
    placement: { type: String, default: '' },
    // Denormalized at click time so stats group directly instead of joining every
    // click row back to Campaign. advertiserId/slot are the campaign's values as of
    // the click; historical rows before this field existed are filled by the backfill.
    advertiserId: { type: Schema.Types.ObjectId, ref: 'Advertiser', default: null },
    slot: { type: String, default: '' },
  },
  { timestamps: true }
);
campaignClickSchema.index({ clickedAt: 1 });
campaignClickSchema.index({ campaignId: 1, clickedAt: 1 });
// Serves the dashboard's range-by-advertiser and range-by-slot groupings without a join.
campaignClickSchema.index({ clickedAt: 1, advertiserId: 1 });
campaignClickSchema.index({ clickedAt: 1, slot: 1 });

// CampaignImpressionDaily: daily aggregated impression counts for period-specific CTR
export const campaignImpressionDailySchema = new Schema(
  {
    campaignId: { type: Schema.Types.ObjectId, ref: 'Campaign', required: true },
    date: { type: String, required: true }, // "YYYY-MM-DD"
    count: { type: Number, default: 0 },
  },
  { timestamps: false }
);
campaignImpressionDailySchema.index({ campaignId: 1, date: 1 }, { unique: true });
campaignImpressionDailySchema.index({ date: 1 });

// StorySlideContent — admin-managed slides for EROGRAM announcements, AI GF ads, random girl CTAs
export const storySlideContentSchema = new Schema(
  {
    categorySlug: { type: String, required: true, index: true },
    mediaType: { type: String, enum: ['image', 'video', 'premium-grid'], required: true },
    mediaUrl: { type: String, default: '' },
    ctaText: { type: String, default: '' },
    ctaUrl: { type: String, default: '' },
    duration: { type: Number, default: 24 },
    expiresAt: { type: Date, default: null },
    enabled: { type: Boolean, default: true },
    clientName: { type: String, default: '' },
    sortOrder: { type: Number, default: 0 },
    views: { type: Number, default: 0 },
    caption: { type: String, default: '' },
    likes: { type: Number, default: 0 },
    clicks: { type: Number, default: 0 },
    ctaPosition: { type: String, enum: ['top', 'middle', 'bottom'], default: 'bottom' },
    ctaColor: { type: String, default: 'blue' },
    premiumGroups: [{
      name: String,
      slug: String,
      image: String,
      memberCount: Number,
      category: String,
    }],
  },
  { timestamps: true }
);
storySlideContentSchema.index({ categorySlug: 1, enabled: 1, expiresAt: 1 });

// Premium Funnel Event Schema
export const premiumEventSchema = new Schema(
  {
    event: {
      type: String,
      required: true,
      enum: [
        'page_view',
        'modal_open',
        'plan_click',
        'crypto_plan_click',
        'invoice_created',
        'invoice_error',
        'crypto_invoice_created',
        'crypto_invoice_error',
        'pre_checkout',
        'payment_success',
        'crypto_payment_success',
        'crypto_partial_payment',
        'crypto_webhook_waiting',
        'crypto_webhook_confirming',
        'crypto_webhook_confirmed',
        'crypto_webhook_sending',
        'crypto_webhook_partially_paid',
        'crypto_webhook_finished',
        'crypto_webhook_failed',
        'crypto_webhook_refunded',
        'crypto_webhook_expired',
        'already_premium',
        'slots_full',
        'submission_invoice_created',
        'submission_invoice_error',
        'submission_crypto_invoice_created',
        'submission_crypto_invoice_error',
        'submission_pre_checkout',
        'submission_payment_success',
        'custom_checkout_invoice_created',
        'custom_checkout_invoice_error',
        'custom_checkout_paid',
      ],
    },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    username: { type: String, default: null },
    plan: { type: String, enum: ['monthly', 'quarterly', 'yearly', 'lifetime', null], default: null },
    source: { type: String, enum: ['premium_page', 'upgrade_modal', 'server'], default: null },
    paymentMethod: { type: String, enum: ['stars', 'crypto', null], default: null },
    reason: { type: String, default: null },
    errorMessage: { type: String, default: null },
    chargeId: { type: String, default: null },
    orderId: { type: String, default: null },
    paymentId: { type: String, default: null },
    ip: { type: String, default: null },
    userAgent: { type: String, default: null },
    entityType: { type: String, default: null },
    listingType: { type: String, default: null },
  },
  { timestamps: true }
);
premiumEventSchema.index({ event: 1, createdAt: -1 });
premiumEventSchema.index({ userId: 1, createdAt: -1 });
premiumEventSchema.index({ createdAt: -1 });
premiumEventSchema.index({ event: 1, entityType: 1, createdAt: -1 });

// Stars Rate (USD/USDT per Star) — one row per UTC day
export const starsRateSchema = new Schema(
  {
    date: { type: String, required: true, unique: true }, // "YYYY-MM-DD" (UTC)
    usdtPerStar: { type: Number, required: true },
    tonPerStar: { type: Number, required: false, default: null },
    usdtPerTon: { type: Number, required: false, default: null },
    source: { type: String, required: true, default: 'telegram_stars_rates' },
    fetchedAt: { type: Date, required: true, default: Date.now },
  },
  { timestamps: true }
);
starsRateSchema.index({ fetchedAt: -1 });

// Bookmark Schema
export const bookmarkSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    itemType: { type: String, enum: ['group', 'bot'], required: true },
    itemId: { type: Schema.Types.ObjectId, required: true },
    folderId: { type: Schema.Types.ObjectId, ref: 'BookmarkFolder', default: null },
  },
  { timestamps: true }
);
bookmarkSchema.index({ userId: 1, itemType: 1, itemId: 1 }, { unique: true });
bookmarkSchema.index({ userId: 1, folderId: 1 });

// BookmarkFolder Schema
export const bookmarkFolderSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, maxlength: 40 },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// Admin Push Subscription Schema — stores admin browser push subscriptions
export const adminPushSubscriptionSchema = new Schema(
  {
    endpoint: { type: String, required: true, unique: true },
    keys: {
      p256dh: { type: String, required: true },
      auth: { type: String, required: true },
    },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

// PWA install events — one per browser (guest or logged-in)
export const pwaInstallSchema = new Schema(
  {
    clientId: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
);
pwaInstallSchema.index({ createdAt: -1 });

// Premium pricing config (singleton — one document with key='default')
const planSubSchema = {
  priceUsd: { type: Number, required: true },
  starsAmount: { type: Number, default: null },
  days: { type: Number, required: true },
  label: { type: String, required: true },
  description: { type: String, default: '' },
};
const premiumConfigSchema = new Schema(
  {
    key: { type: String, default: 'default', unique: true },
    monthly: { ...planSubSchema, starsAmount: { type: Number, default: 865 }, priceUsd: { type: Number, default: 12.97 }, days: { type: Number, default: 30 }, label: { type: String, default: 'Erogram VIP (1 Month)' }, description: { type: String, default: '30-day unlimited access — Secret Vault, bookmarks & more' } },
    quarterly: { ...planSubSchema, starsAmount: { type: Number, default: 1332 }, priceUsd: { type: Number, default: 19.97 }, days: { type: Number, default: 90 }, label: { type: String, default: 'Erogram VIP (3 Months)' }, description: { type: String, default: '3-month unlimited access — Secret Vault, bookmarks & more' } },
    yearly: { ...planSubSchema, starsAmount: { type: Number, default: 1934 }, priceUsd: { type: Number, default: 29 }, days: { type: Number, default: 365 }, label: { type: String, default: 'Erogram VIP (1 Year)' }, description: { type: String, default: '1-year unlimited access — Secret Vault, bookmarks & more' } },
    offerBadge: { type: String, default: '80% OFF' },
    offerText: { type: String, default: 'Launch price ends soon' },
  },
  { timestamps: true }
);

// Vote Schema (like/dislike on vault groups)
const voteSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', required: true },
    vote: { type: String, enum: ['like', 'dislike'], required: true },
  },
  { timestamps: true }
);
voteSchema.index({ userId: 1, groupId: 1 }, { unique: true });
voteSchema.index({ groupId: 1 });

// Manual Revenue (partner deals, affiliate payouts, ad sales logged by admin)
export const manualRevenueSchema = new Schema(
  {
    amount: { type: Number, required: true },
    currency: { type: String, default: 'USD' },
    description: { type: String, required: true },
    clientName: { type: String, default: '' },
    category: {
      type: String,
      enum: ['monthly_ad', 'one_time_ad', 'affiliate', 'sponsored', 'partnership', 'other'],
      default: 'monthly_ad',
    },
    recurring: { type: Boolean, default: false },
    paidAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);
manualRevenueSchema.index({ paidAt: -1 });
manualRevenueSchema.index({ category: 1 });

// Premium Pricing Schema (per-plan documents for Stars-based pricing)
export const premiumPricingSchema = new Schema(
  {
    plan: { type: String, required: true, unique: true },
    starsPrice: { type: Number, required: true },
    starsOriginalPrice: { type: Number, required: true },
    enabled: { type: Boolean, default: true },
    discountLabel: { type: String, default: '' },
    bestseller: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// Newsletter subscribers — lean email capture (no email service yet; just stored + viewed in admin).
const newsletterSubscriberSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    source: { type: String, default: 'blog' }, // where they signed up (blog, article slug, etc.)
    status: { type: String, enum: ['subscribed', 'unsubscribed'], default: 'subscribed' },
  },
  { timestamps: true }
);

// Export models
export const NewsletterSubscriber = models.NewsletterSubscriber || model('NewsletterSubscriber', newsletterSubscriberSchema);
export const Vote = models.Vote || model('Vote', voteSchema);
export const User = freshModel('User', userSchema);
export const Group = freshModel('Group', groupSchema);
export const Bot = freshModel('Bot', botSchema);
export const Post = models.Post || model('Post', postSchema);
export const Report = models.Report || model('Report', reportSchema);
export const Article = models.Article || model('Article', articleSchema);

// Blog author — magazine byline identity (E-E-A-T). Managed in /admin article section.
export const authorSchema = new Schema(
  {
    slug: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    role: { type: String, default: 'Staff Writer' },
    bio: { type: String, default: '' },
    avatar: { type: String, default: '' },
    socials: {
      x: { type: String, default: '' },
      telegram: { type: String, default: '' },
      instagram: { type: String, default: '' },
      website: { type: String, default: '' },
    },
  },
  { timestamps: true, minimize: false }
);
export const Author = models.Author || model('Author', authorSchema);
export const Advert = models.Advert || model('Advert', advertSchema);
export const Category = models.Category || model('Category', categorySchema);
export const Country = models.Country || model('Country', countrySchema);
export const ButtonConfig = models.ButtonConfig || model('ButtonConfig', buttonConfigSchema);
export const SiteConfig = models.SiteConfig || model('SiteConfig', siteConfigSchema);
export const SystemConfig = models.SystemConfig || model('SystemConfig', systemConfigSchema);
export const TrackingEvent =
  (models.TrackingEvent as mongoose.Model<TrackingEvent>) ||
  model<TrackingEvent>('TrackingEvent', trackingEventSchema);
export const Image = models.Image || model('Image', imageSchema);
export const Advertiser = models.Advertiser || model('Advertiser', advertiserSchema);
export const Campaign = freshModel('Campaign', campaignSchema);
export const CampaignClick = models.CampaignClick || model('CampaignClick', campaignClickSchema);
export const CampaignImpressionDaily = models.CampaignImpressionDaily || model('CampaignImpressionDaily', campaignImpressionDailySchema);
export const StorySlideContent = models.StorySlideContent || model('StorySlideContent', storySlideContentSchema);
export const PremiumEvent = freshModel('PremiumEvent', premiumEventSchema);
export const StarsRate = models.StarsRate || model('StarsRate', starsRateSchema);
export const Bookmark = models.Bookmark || model('Bookmark', bookmarkSchema);
export const BookmarkFolder = models.BookmarkFolder || model('BookmarkFolder', bookmarkFolderSchema);
export const AdminPushSubscription = models.AdminPushSubscription || model('AdminPushSubscription', adminPushSubscriptionSchema);
export const PwaInstall = models.PwaInstall || model('PwaInstall', pwaInstallSchema);
export const PremiumConfig = models.PremiumConfig || model('PremiumConfig', premiumConfigSchema);
export const ManualRevenue = models.ManualRevenue || model('ManualRevenue', manualRevenueSchema);
export const PremiumPricing = models.PremiumPricing || model('PremiumPricing', premiumPricingSchema);

// Custom Checkout — one shared /checkout link. The client types the amount and tool name, then pays.
export const customCheckoutSchema = new Schema(
  {
    publicId: { type: String, required: true, unique: true, index: true },
    description: { type: String, required: true },
    amountUsd: { type: Number, required: true, min: 1 },
    clientName: { type: String, default: '' },
    clientEmail: { type: String, default: '' },
    note: { type: String, default: '' },
    status: { type: String, enum: ['pending', 'paid'], default: 'pending' },
    paymentId: { type: String, default: null },
    paidAt: { type: Date, default: null },
    createdByUsername: { type: String, default: '' },
  },
  { timestamps: true }
);
customCheckoutSchema.index({ createdAt: -1 });
export const CustomCheckout = freshModel('CustomCheckout', customCheckoutSchema);

// Best Group Pick Schema – admin-curated picks for "Best Telegram Groups" pages
export const bestGroupPickSchema = new Schema(
  {
    targetType: { type: String, enum: ['category', 'country'], required: true },
    targetValue: { type: String, required: true },
    group: { type: Schema.Types.ObjectId, ref: 'Group', required: true },
    position: { type: Number, required: true, min: 1, max: 10 },
  },
  { timestamps: true }
);

bestGroupPickSchema.index({ targetType: 1, targetValue: 1, position: 1 }, { unique: true });
bestGroupPickSchema.index({ targetType: 1, targetValue: 1, group: 1 }, { unique: true });

export const BestGroupPick = models.BestGroupPick || model('BestGroupPick', bestGroupPickSchema);

// OnlyFans Creator Schema — scraped via Apify
export const onlyFansCreatorSchema = new Schema(
  {
    name: { type: String, required: true },
    username: { type: String, required: true },
    slug: { type: String, required: true, unique: true },
    categories: { type: [String], default: [] },
    avatar: { type: String, default: '' },
    avatarThumbC50: { type: String, default: '' },
    avatarThumbC144: { type: String, default: '' },
    header: { type: String, default: '' },
    bio: { type: String, default: '' },
    subscriberCount: { type: Number, default: 0 },
    likesCount: { type: Number, default: 0 },
    mediaCount: { type: Number, default: 0 },
    photosCount: { type: Number, default: 0 },
    videosCount: { type: Number, default: 0 },
    audiosCount: { type: Number, default: 0 },
    postsCount: { type: Number, default: 0 },
    price: { type: Number, default: 0 },
    isFree: { type: Boolean, default: false },
    isVerified: { type: Boolean, default: false },
    url: { type: String, required: true },
    gender: { type: String, enum: ['female', 'male', 'unknown'], default: 'unknown' },
    clicks: { type: Number, default: 0 },
    clicksPrev: { type: Number, default: 0 },
    rankPrev: { type: Number, default: 0 },
    clicksSnapshotDate: { type: String, default: '' },
    featured: { type: Boolean, default: false },
    featuredAt: { type: Date, default: null },
    featuredExpiresAt: { type: Date, default: null },
    featuredPaymentId: { type: String, default: null },
    scrapedAt: { type: Date, default: Date.now },
    lastSeen: { type: String, default: '' },
    location: { type: String, default: '' },
    website: { type: String, default: '' },
    joinDate: { type: String, default: '' },
    onlyfansId: { type: Number, default: 0 },
    hasStories: { type: Boolean, default: false },
    hasStream: { type: Boolean, default: false },
    hasScheduledStream: { type: Boolean, default: false },
    tipsEnabled: { type: Boolean, default: false },
    tipsTextEnabled: { type: Boolean, default: false },
    tipsMin: { type: Number, default: 0 },
    tipsMinInternal: { type: Number, default: 0 },
    tipsMax: { type: Number, default: 0 },
    finishedStreamsCount: { type: Number, default: 0 },
    showMediaCount: { type: Boolean, default: false },
    isRestricted: { type: Boolean, default: false },
    canEarn: { type: Boolean, default: false },
    canChat: { type: Boolean, default: false },
    privateArchivedPostsCount: { type: Number, default: 0 },
    favoritesCount: { type: Number, default: 0 },
    firstPublishedPostDate: { type: String, default: '' },
    subscriptionBundles: { type: Schema.Types.Mixed, default: null },
    promotions: { type: [Schema.Types.Mixed], default: [] },
    instagramUrl: { type: String, default: '' },
    instagramUsername: { type: String, default: '' },
    twitterUrl: { type: String, default: '' },
    tiktokUrl: { type: String, default: '' },
    fanslyUrl: { type: String, default: '' },
    fanvueUrl: { type: String, default: '' },
    privacyUrl: { type: String, default: '' },
    pornhubUrl: { type: String, default: '' },
    telegramUrl: { type: String, default: '' },
    linktreeUrl: { type: String, default: '' },
    allmylinksUrl: { type: String, default: '' },
    beaconsUrl: { type: String, default: '' },
    redditUrl: { type: String, default: '' },
    patreonUrl: { type: String, default: '' },
    extraPhotos: { type: [String], default: [] },
    /** Ad A/B split-test only — never mixed with profile feed extraPhotos / videos. */
    adRotationPhotos: { type: [String], default: [] },
    extraVideos: { type: [String], default: [] },
    submittedByUser: { type: Boolean, default: false },
    submittedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    submittedByUsername: { type: String, default: '' },
    submitterType: { type: String, enum: ['creator', 'agency'], default: 'creator' },
    lookingForAgency: { type: Boolean, default: null },
    submitContactMethod: { type: String, enum: ['telegram', 'whatsapp', null], default: null },
    submitContactValue: { type: String, default: '' },
    submissionStatus: { type: String, enum: ['approved', 'pending', 'rejected'], default: 'approved' },
    deleted: { type: Boolean, default: false },
    deletedAt: { type: Date, default: null },
    adminImported: { type: Boolean, default: false },
    publicPage: { type: Boolean, default: false },
  },
  { timestamps: true }
);
onlyFansCreatorSchema.index({ categories: 1, clicks: -1 });
onlyFansCreatorSchema.index({ clicks: -1 });
onlyFansCreatorSchema.index({ featured: 1 });
onlyFansCreatorSchema.index({ subscriberCount: -1 });
onlyFansCreatorSchema.index({ deleted: 1 });
onlyFansCreatorSchema.index({ submittedBy: 1, submissionStatus: 1 });

export const OnlyFansCreator = models.OnlyFansCreator || model('OnlyFansCreator', onlyFansCreatorSchema);

// Creator profile ownership claim — user requests to manage an existing scraped profile
const creatorProfileClaimSchema = new Schema(
  {
    creatorSlug: { type: String, required: true, index: true },
    creatorUsername: { type: String, required: true },
    creatorName: { type: String, default: '' },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    erogramUsername: { type: String, default: '' },
    fullName: { type: String, required: true },
    email: { type: String, required: true },
    contact: { type: String, required: true },
    accountType: { type: String, enum: ['individual', 'agency'], required: true },
    reason: { type: String, required: true },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
    reviewedAt: { type: Date, default: null },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true },
);
creatorProfileClaimSchema.index({ creatorSlug: 1, status: 1 });
creatorProfileClaimSchema.index({ userId: 1, status: 1 });

export const CreatorProfileClaim = models.CreatorProfileClaim || model('CreatorProfileClaim', creatorProfileClaimSchema);

// Creator Review Schema — user ratings for OnlyFans creator pages
const creatorReviewSchema = new Schema(
  {
    creatorSlug: { type: String, required: true, index: true },
    author: { type: Schema.Types.ObjectId, ref: 'User' },
    authorName: { type: String, default: 'Anonymous' },
    content: { type: String, default: '' },
    rating: { type: Number, min: 1, max: 5, required: true },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'approved' },
    ip: { type: String },
  },
  { timestamps: true }
);
creatorReviewSchema.index({ creatorSlug: 1, status: 1 });
creatorReviewSchema.index({ creatorSlug: 1, author: 1 }, { unique: true, sparse: true });

export const CreatorReview = models.CreatorReview || model('CreatorReview', creatorReviewSchema);

// Article Comment Schema — user comments on blog articles (moderated, no rating)
const articleCommentSchema = new Schema(
  {
    articleSlug: { type: String, required: true, index: true },
    author: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    authorName: { type: String, default: 'Anonymous' },
    content: { type: String, required: true },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    ip: { type: String },
  },
  { timestamps: true }
);
articleCommentSchema.index({ articleSlug: 1, status: 1 });

export const ArticleComment = models.ArticleComment || model('ArticleComment', articleCommentSchema);

const profileFeedLikeSchema = new Schema(
  {
    mediaKey: { type: String, required: true, index: true },
    creatorId: { type: Schema.Types.ObjectId, ref: 'OnlyFansCreator', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);
profileFeedLikeSchema.index({ mediaKey: 1, userId: 1 }, { unique: true });

export const ProfileFeedLike = models.ProfileFeedLike || model('ProfileFeedLike', profileFeedLikeSchema);

const profileFeedCommentSchema = new Schema(
  {
    mediaKey: { type: String, required: true, index: true },
    creatorId: { type: Schema.Types.ObjectId, ref: 'OnlyFansCreator', required: true },
    author: { type: Schema.Types.ObjectId, ref: 'User' },
    authorName: { type: String, default: 'User' },
    content: { type: String, required: true, maxlength: 500 },
    status: { type: String, enum: ['approved', 'pending', 'rejected'], default: 'approved' },
  },
  { timestamps: true },
);
profileFeedCommentSchema.index({ mediaKey: 1, status: 1, createdAt: -1 });

export const ProfileFeedComment = models.ProfileFeedComment || model('ProfileFeedComment', profileFeedCommentSchema);

// Blog "Creator of the Month" — single admin-controlled paid cover slot on /blog
const blogFeaturedCreatorSchema = new Schema(
  {
    name: { type: String, required: true },
    username: { type: String, default: '' },
    monthLabel: { type: String, default: '' },
    blurb: { type: String, default: '' },
    coverImage: { type: String, default: '' },
    avatar: { type: String, default: '' },
    destinationUrl: { type: String, default: '' },
    ctaLabel: { type: String, default: 'See the feature' },
    active: { type: Boolean, default: true },
    clicks: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export const BlogFeaturedCreator = models.BlogFeaturedCreator || model('BlogFeaturedCreator', blogFeaturedCreatorSchema);

// Trending on Erogram — admin-curated chart shown on onlyfanssearch
const trendingErogramSchema = new Schema(
  {
    creatorId:  { type: Schema.Types.ObjectId, ref: 'OnlyFansCreator' },
    name:       { type: String, required: true },
    username:   { type: String, required: true },
    slug:       { type: String, required: true },
    avatar:     { type: String, default: '' },
    points:     { type: Number, default: 0 },
    pointsDelta:{ type: Number, default: 0 },
    position:   { type: Number, required: true },
    active:     { type: Boolean, default: true },
  },
  { timestamps: true },
);
trendingErogramSchema.index({ position: 1 });
trendingErogramSchema.index({ active: 1, position: 1 });

export const TrendingErogram = models.TrendingErogram || model('TrendingErogram', trendingErogramSchema);

// Trending OF Creator — paid promoted spots shown on all onlyfans-search pages
const trendingOFCreatorSchema = new Schema(
  {
    name:          { type: String, required: true },
    username:      { type: String, required: true },
    avatar:        { type: String, default: '' },
    url:           { type: String, required: true },
    bio:           { type: String, default: '' },
    categories:    { type: [String], default: [] },
    position:      { type: Number, min: 1, required: true },
    active:        { type: Boolean, default: true },
    clicks:        { type: Number, default: 0 },
    note:          { type: String, default: '' },
    dealPrice:     { type: Number, default: 0 },
    clickBudget:   { type: Number, default: 0 },   // 0 = unlimited; > 0 = auto-pause when clicks >= budget
    dailyClickCap: { type: Number, default: 0 },   // 0 = unlimited; > 0 = stop counting after N clicks/day
    isStarPick:    { type: Boolean, default: false }, // true = added by star button (NOT a paid client)
    // Public "trend % on Erogram" shown on Top-10 promoted cards. 0 = unset (hidden). Set 100–400 in /OF.
    trendPercent:  { type: Number, default: 0, min: 0, max: 999 },
    liveHourStart: { type: Number, default: -1, min: -1, max: 23 }, // -1 = never live; 0–23 = GMT hour start
    liveHourEnd:   { type: Number, default: -1, min: -1, max: 23 }, // -1 = never live; 0–23 = GMT hour end
    // When true: ad ONLY renders during the live window (liveHourStart–liveHourEnd). Outside that window = hidden entirely.
    liveOnly:      { type: Boolean, default: false },
    // DEPRECATED (migrated into the creator album = OnlyFansCreator.avatar + extraPhotos).
    // Kept only so old docs don't error; no longer read for rendering.
    adImages:           { type: [String], default: [] },
    activeImageIndex:   { type: Number, default: -1 },
    // PAUSED ad-rotation images (avatar + adRotationPhotos only — not profile feed extras).
    pausedImageUrls:    { type: [String], default: [] },
    // When split test was started (to compute 48h auto-winner window).
    splitTestStartedAt: { type: Date, default: null },
    // UNIFIED OF SYNC (brain: ad-engine-unify): which Ad Network campaign owns/mirrors this slot, and where it came from.
    linkedCampaignId: { type: Schema.Types.ObjectId, ref: 'Campaign', default: null },
    source:           { type: String, enum: ['ofadmin', 'ad-network', 'self-serve'], default: 'ofadmin' },
    // OF agency client this creator belongs to (for /ofm combined tracking). null = no agency.
    ofClientId:       { type: Schema.Types.ObjectId, ref: 'OFClient', default: null },
  },
  { timestamps: true },
);
trendingOFCreatorSchema.index({ position: 1 }, { unique: true });
trendingOFCreatorSchema.index({ ofClientId: 1 });

export const TrendingOFCreator = models.TrendingOFCreator || model('TrendingOFCreator', trendingOFCreatorSchema);

// Daily click log for trending creators — powers the admin chart + daily cap enforcement
const trendingClickDailySchema = new Schema(
  {
    creatorId: { type: Schema.Types.ObjectId, ref: 'TrendingOFCreator', required: true },
    date:      { type: String, required: true }, // "YYYY-MM-DD"
    clicks:    { type: Number, default: 0 },
  },
  { timestamps: false },
);
trendingClickDailySchema.index({ creatorId: 1, date: 1 }, { unique: true });
trendingClickDailySchema.index({ date: 1 });

export const TrendingClickDaily = models.TrendingClickDaily || model('TrendingClickDaily', trendingClickDailySchema);

// OF Agency Client — groups several creators under ONE paying agency with a combined click goal + deadline.
// Powers the /ofm tracking dashboard. Creators are linked via TrendingOFCreator.ofClientId.
const ofClientSchema = new Schema(
  {
    name:        { type: String, required: true },     // e.g. "OF Colombia"
    goalClicks:  { type: Number, default: 0 },         // combined target (e.g. 3000)
    startDate:   { type: Date, default: Date.now },
    endDate:     { type: Date, required: true },        // deadline (e.g. +1 week)
    dealPrice:   { type: Number, default: 0 },
    active:      { type: Boolean, default: true },
    note:        { type: String, default: '' },
  },
  { timestamps: true },
);

export const OFClient = models.OFClient || model('OFClient', ofClientSchema);

// OFM Settings — stores Apify API keys for rotation (when one is burned, next is used)
export const ofmSettingsSchema = new Schema(
  {
    key: { type: String, default: 'default', unique: true },
    apifyKeys: [
      {
        label: { type: String, default: '' },
        apiKey: { type: String, required: true },
        active: { type: Boolean, default: true },
        burned: { type: Boolean, default: false },
        usageCount: { type: Number, default: 0 },
        lastUsedAt: { type: Date, default: null },
        addedAt: { type: Date, default: Date.now },
      },
    ],
    apifyActor: { type: String, default: 'igolaizola/onlyfans-scraper' },
  },
  { timestamps: true },
);

export const OFMSettings = models.OFMSettings || model('OFMSettings', ofmSettingsSchema);

// Search Query Schema — logs every user search on /onlyfans-search
export const searchQuerySchema = new Schema(
  {
    query: { type: String, required: true },
    queryNormalized: { type: String, required: true, unique: true },
    searchCount: { type: Number, default: 1 },
    lastSearchedAt: { type: Date, default: Date.now },
    scraped: { type: Boolean, default: false },
    scrapeStatus: { type: String, enum: ['pending', 'scraping', 'done', 'failed'], default: 'pending' },
    scrapedAt: { type: Date, default: null },
    resultsCount: { type: Number, default: 0 },
  },
  { timestamps: true },
);
searchQuerySchema.index({ searchCount: -1 });
searchQuerySchema.index({ scraped: 1 });
searchQuerySchema.index({ createdAt: -1 });

export const SearchQuery = models.SearchQuery || model('SearchQuery', searchQuerySchema);

// Scrape Run Log — persists every Apify scrape run for cost tracking
export const scrapeRunSchema = new Schema(
  {
    source: { type: String, enum: ['bulk', 'search', 'import', 'admin'], required: true },
    query: { type: String, required: true },
    runId: { type: String, default: '' },
    actorId: { type: String, default: '' },
    status: { type: String, enum: ['running', 'succeeded', 'failed', 'aborted', 'timed-out'], default: 'running' },
    maxItems: { type: Number, default: 200 },
    totalItems: { type: Number, default: 0 },
    saved: { type: Number, default: 0 },
    skipped: { type: Number, default: 0 },
    clean: { type: Boolean, default: false },
    error: { type: String, default: '' },
    apiKeyHint: { type: String, default: '' },
    startedAt: { type: Date, default: Date.now },
    completedAt: { type: Date, default: null },
    durationMs: { type: Number, default: 0 },
  },
  { timestamps: true },
);
scrapeRunSchema.index({ createdAt: -1 });
scrapeRunSchema.index({ source: 1 });
scrapeRunSchema.index({ status: 1 });
scrapeRunSchema.index({ query: 1 });

export const ScrapeRun = models.ScrapeRun || model('ScrapeRun', scrapeRunSchema);

// AI NSFW Tool — votes + reviews (per-tool aggregate)
const ainsfwToolStatsSchema = new Schema(
  {
    slug: { type: String, required: true, unique: true, index: true },
    upvotes: { type: Number, default: 0 },
    downvotes: { type: Number, default: 0 },
    featured: { type: Boolean, default: false, index: true },
    campaignId: { type: Schema.Types.ObjectId, ref: 'Campaign', default: null },
    reviews: [
      {
        text: { type: String, required: true, maxlength: 1000 },
        rating: { type: Number, required: true, min: 1, max: 5 },
        author: { type: Schema.Types.ObjectId, ref: 'User' },
        authorName: { type: String, default: '' },
        authorAvatar: { type: String, default: '' },
        status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'approved' },
        ip: { type: String, default: '' },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    descriptionOverride: { type: String, default: '' },
    imageOverride: { type: String, default: '' },
    tryNowUrlOverride: { type: String, default: '' },
    customGallery: { type: [String], default: [] },
    hiddenGalleryUrls: { type: [String], default: [] },
    galleryManaged: { type: Boolean, default: false },
    coverManaged: { type: Boolean, default: false },
    previewVideoUrl: { type: String, default: '' },
    clickCount: { type: Number, default: 0 },
    lastClickedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

export const AINsfwToolStats = models.AINsfwToolStats || model('AINsfwToolStats', ainsfwToolStatsSchema);
if (!AINsfwToolStats.schema.path('tryNowUrlOverride')) {
  AINsfwToolStats.schema.add({ tryNowUrlOverride: { type: String, default: '' } });
}
if (!AINsfwToolStats.schema.path('previewVideoUrl')) {
  AINsfwToolStats.schema.add({ previewVideoUrl: { type: String, default: '' } });
}
if (!AINsfwToolStats.schema.path('ctaText')) {
  AINsfwToolStats.schema.add({ ctaText: { type: String, default: '' } });
}
if (!AINsfwToolStats.schema.path('categoriesOverride')) {
  AINsfwToolStats.schema.add({ categoriesOverride: { type: [String], default: [] } });
}
if (!AINsfwToolStats.schema.path('featuredDuration')) {
  AINsfwToolStats.schema.add({ featuredDuration: { type: String, default: '' } });
}
if (!AINsfwToolStats.schema.path('featuredExpiresAt')) {
  AINsfwToolStats.schema.add({ featuredExpiresAt: { type: Date, default: null } });
}
if (!AINsfwToolStats.schema.path('editorialReview')) {
  AINsfwToolStats.schema.add({
    editorialReview: {
      shortDescription: { type: String, default: '' },
      featureHighlights: [{ title: { type: String, default: '' }, body: { type: String, default: '' } }],
    },
  });
}
if (!AINsfwToolStats.schema.path('verified')) {
  AINsfwToolStats.schema.add({ verified: { type: Boolean } });
}

// AI NSFW Submission — user-submitted AI tools for listing
const ainsfwSubmissionSchema = new Schema(
  {
    name: { type: String, required: true },
    slug: { type: String, required: true, unique: true },
    category: { type: String, required: true },
    categories: { type: [String], default: [] },
    vendor: { type: String, default: '' },
    /** Publisher choice per client deal: keep outbound links dofollow. */
    dofollow: { type: Boolean, default: false },
    /** Who saved it (publisher username), for the review page. */
    createdByName: { type: String, default: '' },
    /** Optional SEO overrides from the publisher form (blank = auto). */
    metaTitle: { type: String, default: '' },
    metaDescription: { type: String, default: '' },
    description: { type: String, required: true },
    image: { type: String, default: '/assets/image.jpg' },
    websiteUrl: { type: String, required: true },
    tags: { type: [String], default: [] },
    subscription: { type: String, default: '' },
    payment: { type: [String], default: [] },
    tryNowUrl: { type: String, default: '' },
    reviewCtaUrl: { type: String, default: '' },
    contactEmail: { type: String, default: '' },
    contactTelegram: { type: String, default: '' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    createdByUsername: { type: String, default: '' },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    submissionTier: { type: String, enum: ['basic', 'boost', 'startup', 'free', 'instant', 'platinum'], default: 'basic' },
    paymentStatus: { type: String, enum: ['pending', 'paid', 'none'], default: 'none' },
    paymentId: { type: String, default: null },
    boosted: { type: Boolean, default: false },
    boostExpiresAt: { type: Date, default: null },
    featured: { type: Boolean, default: false },
    featuredExpiresAt: { type: Date, default: null },
    views: { type: Number, default: 0 },
    clickCount: { type: Number, default: 0 },
    unlisted: { type: Boolean, default: false },
    paidAt: { type: Date, default: null },
    awaitingAdminReview: { type: Boolean, default: false },
    screenshots: { type: [String], default: [] },
    videoUrl: { type: String, default: '' },
  },
  { timestamps: true },
);

ainsfwSubmissionSchema.index({ status: 1 });
ainsfwSubmissionSchema.index({ featured: 1 });
ainsfwSubmissionSchema.index({ boosted: 1, boostExpiresAt: 1 });
ainsfwSubmissionSchema.index({ createdBy: 1 });

export const AINsfwSubmission = models.AINsfwSubmission || model('AINsfwSubmission', ainsfwSubmissionSchema);
if (!AINsfwSubmission.schema.path('screenshots')) {
  AINsfwSubmission.schema.add({ screenshots: { type: [String], default: [] } });
}
if (!AINsfwSubmission.schema.path('videoUrl')) {
  AINsfwSubmission.schema.add({ videoUrl: { type: String, default: '' } });
}
if (!AINsfwSubmission.schema.path('paidAt')) {
  AINsfwSubmission.schema.add({ paidAt: { type: Date, default: null } });
}
if (!AINsfwSubmission.schema.path('awaitingAdminReview')) {
  AINsfwSubmission.schema.add({ awaitingAdminReview: { type: Boolean, default: false } });
}
if (!AINsfwSubmission.schema.path('featuredDuration')) {
  AINsfwSubmission.schema.add({ featuredDuration: { type: String, default: '' } });
}
if (!AINsfwSubmission.schema.path('reviewCtaUrl')) {
  AINsfwSubmission.schema.add({ reviewCtaUrl: { type: String, default: '' } });
}
if (!AINsfwSubmission.schema.path('dofollow')) {
  AINsfwSubmission.schema.add({ dofollow: { type: Boolean, default: false } });
}

// Bot Stats — votes (per-bot aggregate, mirrors AINsfwToolStats)
const botStatsSchema = new Schema(
  {
    slug: { type: String, required: true, unique: true, index: true },
    upvotes: { type: Number, default: 0 },
    downvotes: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export const BotStats = models.BotStats || model('BotStats', botStatsSchema);

// FeatureSuggestion — user-submitted feature ideas + upvotes
const featureSuggestionSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  username: { type: String, required: true },
  title: { type: String, required: true, maxlength: 120 },
  description: { type: String, default: '', maxlength: 500 },
  status: { type: String, enum: ['new', 'reviewed', 'planned', 'done', 'rejected'], default: 'new' },
  upvotes: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  upvoteCount: { type: Number, default: 0 },
}, { timestamps: true });

featureSuggestionSchema.index({ upvoteCount: -1, createdAt: -1 });

export const FeatureSuggestion = models.FeatureSuggestion || model('FeatureSuggestion', featureSuggestionSchema);

// Coupon — global discount system for all Erogram paid services
const couponSchema = new Schema({
  code: { type: String, required: true, unique: true, uppercase: true, trim: true },
  discountType: { type: String, enum: ['percent', 'fixed_stars'], required: true },
  discountValue: { type: Number, required: true },
  appliesTo: [{ type: String, enum: ['groups', 'bots', 'premium', 'ainsfw', 'of_advertising'] }],
  maxUses: { type: Number, default: -1 },
  usedCount: { type: Number, default: 0 },
  expiresAt: { type: Date, default: null },
  active: { type: Boolean, default: true },
  createdBy: { type: String, default: 'admin' },
}, { timestamps: true });

couponSchema.index({ active: 1, expiresAt: 1 });

export const Coupon = models.Coupon || model('Coupon', couponSchema);

// CouponUsage — tracks each use of a coupon
const couponUsageSchema = new Schema({
  couponId: { type: Schema.Types.ObjectId, ref: 'Coupon', required: true },
  couponCode: { type: String, required: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User' },
  service: { type: String, required: true },
  entityId: { type: String },
  originalStars: { type: Number, required: true },
  discountedStars: { type: Number, required: true },
  savedStars: { type: Number, required: true },
}, { timestamps: true });

couponUsageSchema.index({ couponId: 1 });
couponUsageSchema.index({ userId: 1 });

export const CouponUsage = models.CouponUsage || model('CouponUsage', couponUsageSchema);

// EmailTemplate — admin-editable subject/body for automatic emails (approvals, renewals)
const emailTemplateSchema = new Schema({
  templateId: { type: String, required: true, unique: true },
  subject: { type: String, default: '' },
  body: { type: String, default: '' },
}, { timestamps: true });

export const EmailTemplate = models.EmailTemplate || model('EmailTemplate', emailTemplateSchema);

// AI tool generations — image-to-video / image edit archive
const aiToolGenerationSchema = new Schema(
  {
    clientId: { type: String, required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    mode: { type: String, enum: ['image', 'video'], required: true },
    videoModel: { type: String, enum: ['cheap', 'current'], default: null },
    sourceImageUrl: { type: String, required: true },
    outputUrl: { type: String, required: true },
    prompt: { type: String, default: '' },
    quality: { type: String, default: '' },
    duration: { type: Number, default: null },
  },
  { timestamps: true },
);
aiToolGenerationSchema.index({ createdAt: -1 });
aiToolGenerationSchema.index({ clientId: 1, createdAt: -1 });
aiToolGenerationSchema.index({ userId: 1, createdAt: -1 });

export const AiToolGeneration =
  models.AiToolGeneration || model('AiToolGeneration', aiToolGenerationSchema);

const exploreSiteOverrideSchema = new Schema(
  {
    categorySlug: { type: String, required: true, index: true },
    siteKey: { type: String, required: true, index: true },
    name: { type: String, default: '' },
    externalUrl: { type: String, default: '' },
    description: { type: String, default: '' },
    image: { type: String, default: '' },
    hidden: { type: Boolean, default: false },
    isCustom: { type: Boolean, default: false },
    /** Publisher choice per client deal: keep the Visit link dofollow. */
    dofollow: { type: Boolean, default: false },
    createdByName: { type: String, default: '' },
  },
  { timestamps: true },
);
exploreSiteOverrideSchema.index({ categorySlug: 1, siteKey: 1 }, { unique: true });
exploreSiteOverrideSchema.index({ siteKey: 1, isCustom: 1 });

export const ExploreSiteOverride =
  models.ExploreSiteOverride || model('ExploreSiteOverride', exploreSiteOverrideSchema);

const exploreCategoryOrderSchema = new Schema(
  {
    categorySlug: { type: String, required: true, unique: true },
    siteKeys: [{ type: String }],
    listed: { type: Boolean },
  },
  { timestamps: true },
);

export const ExploreCategoryOrder =
  models.ExploreCategoryOrder || model('ExploreCategoryOrder', exploreCategoryOrderSchema);

/** Homepage card #1 placement chosen by admin. kind matches the card's directory kind. */
const homeFeaturedSlotSchema = new Schema(
  {
    cardSlug: { type: String, required: true, unique: true },
    kind: { type: String, enum: ['ainsfw', 'bots', 'explore'] },
    listingKey: { type: String, default: '' },
    listingName: { type: String, default: '' },
    imageUrl: { type: String, default: '' },
    badgeText: { type: String, default: '' },
  },
  { timestamps: true },
);

export const HomeFeaturedSlot =
  models.HomeFeaturedSlot || model('HomeFeaturedSlot', homeFeaturedSlotSchema);

const linkExchangePartnerSchema = new Schema(
  {
    name: { type: String, required: true },
    href: { type: String, required: true },
    logo: { type: String, required: true },
    description: { type: String, required: true },
    sortOrder: { type: Number, default: 0 },
    hidden: { type: Boolean, default: false },
    /** When set, outbound links for this explore listing stay dofollow (e.g. ikisoda). */
    exploreListingSlug: { type: String, default: '' },
    /** Partner link on /partners is dofollow unless an admin turns it off. */
    dofollow: { type: Boolean, default: true },
    /** Saved by a drafts-only publisher: hidden until approved in Admin > Pending Actions > Drafts. */
    draft: { type: Boolean, default: false },
    createdByName: { type: String, default: '' },
  },
  { timestamps: true },
);
linkExchangePartnerSchema.index({ href: 1 });
linkExchangePartnerSchema.index({ hidden: 1, sortOrder: 1 });

export const LinkExchangePartner =
  models.LinkExchangePartner || model('LinkExchangePartner', linkExchangePartnerSchema);

/** AI NSFW homepage “Trending Tools” row. One document. Admin edits the list from the page. */
const ainsfwTrendingSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    items: [{
      slug: { type: String, default: '' },
      name: { type: String, default: '' },
      href: { type: String, default: '' },
      logo: { type: String, default: '' },
    }],
  },
  { timestamps: true },
);

export const AinsfwTrending = freshModel('AinsfwTrending', ainsfwTrendingSchema);