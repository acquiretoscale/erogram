import { Schema, models, model, type Model } from 'mongoose';

/** One row per device per AI NSFW tool, so each device counts once (counts live on AINsfwToolStats). */
const ainsfwToolVoteSchema = new Schema(
  {
    slug: { type: String, required: true },
    deviceId: { type: String, required: true },
    ipHash: { type: String, default: '' },
    dir: { type: String, enum: ['up', 'down'], required: true },
  },
  { timestamps: true },
);
ainsfwToolVoteSchema.index({ slug: 1, deviceId: 1 }, { unique: true });
ainsfwToolVoteSchema.index({ slug: 1, ipHash: 1 });

export const AINsfwToolVote: Model<any> =
  models.AINsfwToolVote || model('AINsfwToolVote', ainsfwToolVoteSchema);
