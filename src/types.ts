export type ReviewStatus = "unreviewed" | "useful" | "incorrect" | "overstated";

export interface Post {
  id: string;
  subreddit: string;
  author: string;
  title: string;
  body: string;
  createdAt: string;
  score: number;
  upvoteRatio: number | null;
  numComments: number;
  permalink: string;
  url: string;
  comments: Comment[];
}

export interface Comment {
  id: string;
  postId: string;
  subreddit: string;
  author: string;
  body: string;
  createdAt: string;
  score: number;
  parentId: string | null;
  permalink: string;
}

export interface Evidence {
  postId: string;
  subreddit: string;
  title: string;
  score: number;
  commentCount: number;
  permalink: string;
  excerpt: string;
}

export interface Candidate {
  id: string;
  topic: string;
  summary: string;
  sharedClaims: string[];
  differences: Record<string, string>;
  consensusScore: number;
  confidence: number;
  topicSimilarity: number;
  engagement: number;
  independentThreads: number;
  independentAuthors: number;
  counterargumentSignal: number;
  evidence: Evidence[];
  createdAt: string;
  reviewStatus: ReviewStatus;
}

export interface StoreData {
  posts: Post[];
  candidates: Candidate[];
  lastCollectedAt?: string;
}
