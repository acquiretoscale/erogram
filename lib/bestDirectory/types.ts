export type DirectoryRankItem = {
  name: string;
  href: string;
  image: string;
  description: string;
  category: string;
  externalUrl?: string;
  views?: number;
  country?: string;
  bookmarkKind: 'bot' | 'ainsfw' | 'explore';
  bookmarkId: string;
  /** AI NSFW only: vote counts + pinned sponsor flag. */
  upvotes?: number;
  downvotes?: number;
  sponsored?: boolean;
};
