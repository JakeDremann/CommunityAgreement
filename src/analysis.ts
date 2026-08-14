import { createHash } from "node:crypto";
import type { Candidate, Evidence, Post } from "./types.js";

const STOP = new Set("a an the and or but if then than this that these those is are was were be been being to of in on for with from by at as it its we our they their you your i my not no do does did have has had will would can could should about into over under after before how why what who when where".split(" "));
const DIMENSIONS = 96;

function tokens(text: string) {
  return text.toLowerCase().replace(/https?:\/\/\S+/g, "").match(/[a-z][a-z'-]{2,}/g)?.filter((word) => !STOP.has(word)) ?? [];
}

/** Replace this local, deterministic vector with an embedding provider in production. */
function vector(text: string): number[] {
  const out = Array<number>(DIMENSIONS).fill(0);
  for (const word of tokens(text)) {
    const hash = createHash("sha256").update(word).digest();
    const slot = hash.readUInt16BE(0) % DIMENSIONS;
    out[slot] += hash[2] % 2 ? 1 : -1;
  }
  const length = Math.hypot(...out) || 1;
  return out.map((n) => n / length);
}

function cosine(a: number[], b: number[]) { return a.reduce((sum, n, i) => sum + n * b[i], 0); }
function clamp(value: number) { return Math.round(Math.max(0, Math.min(1, value)) * 100); }
function excerpt(text: string, length = 220) { return text.replace(/\s+/g, " ").trim().slice(0, length); }

function topTerms(posts: Post[]) {
  const counts = new Map<string, number>();
  for (const post of posts) for (const word of tokens(`${post.title} ${post.body}`)) counts.set(word, (counts.get(word) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([word]) => word);
}

function statement(posts: Post[]) {
  const title = posts.sort((a, b) => b.score - a.score)[0]?.title ?? "the issue";
  return excerpt(title, 150).replace(/[.?!]+$/, "");
}

function difference(posts: Post[]) {
  const terms = topTerms(posts);
  return terms.length ? `Discussion most often centers on ${terms.join(", ")}.` : "Not enough material to characterize the framing.";
}

function makeEvidence(posts: Post[]): Evidence[] {
  return posts.sort((a, b) => b.score - a.score).slice(0, 6).map((post) => ({
    postId: post.id, subreddit: post.subreddit, title: post.title, score: post.score,
    commentCount: post.numComments, permalink: post.permalink,
    excerpt: excerpt(post.body || post.title)
  }));
}

export function buildCandidates(posts: Post[]): Candidate[] {
  const vectors = new Map(posts.map((post) => [post.id, vector(`${post.title}\n${post.body}`)]));
  const seen = new Set<string>();
  const candidates: Candidate[] = [];
  for (let i = 0; i < posts.length; i++) for (let j = i + 1; j < posts.length; j++) {
    const left = posts[i], right = posts[j];
    if (left.subreddit === right.subreddit) continue;
    const similarity = cosine(vectors.get(left.id)!, vectors.get(right.id)!);
    if (similarity < 0.18) continue;
    const group = posts.filter((post) => cosine(vectors.get(post.id)!, vectors.get(left.id)!) >= 0.22 || cosine(vectors.get(post.id)!, vectors.get(right.id)!) >= 0.22);
    const communities = new Set(group.map((post) => post.subreddit));
    if (communities.size < 2) continue;
    const key = group.map((post) => post.id).sort().join("|");
    if (seen.has(key)) continue;
    seen.add(key);

    const byCommunity = group.reduce<Record<string, Post[]>>((groups, post) => {
      (groups[post.subreddit] ??= []).push(post);
      return groups;
    }, {});
    const engagement = group.reduce((sum, post) => sum + Math.log1p(Math.max(0, post.score) + post.numComments), 0);
    const authors = new Set(group.flatMap((post) => [post.author, ...post.comments.map((comment) => comment.author)]).filter((author) => author !== "[deleted]")).size;
    const controversial = group.flatMap((post) => post.comments).filter((comment) => comment.score < 0).length;
    const counterargumentSignal = controversial / Math.max(1, group.reduce((sum, post) => sum + post.comments.length, 0));
    const shared = topTerms(group);
    const consensus = clamp(similarity * 0.5 + Math.min(1, group.length / 8) * 0.17 + Math.min(1, engagement / 40) * 0.18 + Math.min(1, authors / 30) * 0.1 - counterargumentSignal * 0.12);
    const confidence = clamp(Math.min(1, group.length / 7) * 0.42 + Math.min(1, authors / 20) * 0.28 + Math.min(1, engagement / 35) * 0.3);
    const communityNames = Object.keys(byCommunity);
    const topic = shared.map((word) => word[0].toUpperCase() + word.slice(1)).join(" / ") || "Cross-community discussion";
    candidates.push({
      id: createHash("sha1").update(key).digest("hex").slice(0, 12), topic,
      summary: `Both communities are actively discussing ${shared.slice(0, 2).join(" and ") || "a shared issue"}. This is a candidate for review, not a conclusion of agreement.`,
      sharedClaims: [`Both communities are engaging with: ${shared.join(", ") || "a similar issue"}.`, `Representative high-engagement threads frame the concern as: “${statement(group)}.”`],
      differences: Object.fromEntries(communityNames.map((name) => [name, difference(byCommunity[name] ?? [])])),
      consensusScore: consensus, confidence, topicSimilarity: clamp((similarity + 1) / 2), engagement: Math.round(engagement),
      independentThreads: group.length, independentAuthors: authors, counterargumentSignal: clamp(counterargumentSignal),
      evidence: makeEvidence(group), createdAt: new Date().toISOString(), reviewStatus: "unreviewed"
    });
  }
  return candidates.sort((a, b) => (b.consensusScore * b.confidence) - (a.consensusScore * a.confidence)).slice(0, 30);
}
