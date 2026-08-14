import type { Comment, Post } from "./types.js";

const base = "https://www.reddit.com";
const oauthBase = "https://oauth.reddit.com";
const agent = process.env.REDDIT_USER_AGENT ?? "web:subreddit-consensus-detector:v0.1.0 (by /u/unknown)";
type Listing = { data?: { children?: Array<{ data: Record<string, unknown> }> } };
let token: { value: string; expiresAt: number } | undefined;

async function accessToken() {
  if (token && token.expiresAt > Date.now() + 30_000) return token.value;
  const clientId = process.env.REDDIT_CLIENT_ID;
  const clientSecret = process.env.REDDIT_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("Live Reddit collection requires REDDIT_CLIENT_ID and REDDIT_CLIENT_SECRET in .env. Create a personal script app at https://www.reddit.com/prefs/apps, then restart the server.");
  const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const response = await fetch(`${base}/api/v1/access_token`, { method: "POST", headers: { Authorization: `Basic ${credentials}`, "User-Agent": agent, "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" }, body: "grant_type=client_credentials" });
  if (!response.ok) throw new Error(`Reddit OAuth token request failed (${response.status}). Verify the app ID, secret, and User-Agent in .env.`);
  const body = await response.json() as { access_token?: string; expires_in?: number };
  if (!body.access_token) throw new Error("Reddit OAuth did not return an access token. Verify the app configuration.");
  token = { value: body.access_token, expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000 };
  return token.value;
}

async function getJson(path: string) {
  const response = await fetch(`${oauthBase}${path}`, { headers: { "User-Agent": agent, Authorization: `Bearer ${await accessToken()}`, Accept: "application/json" } });
  if (!response.ok) throw new Error(`Reddit API returned ${response.status} for ${path}`);
  return response.json() as Promise<Listing | Listing[]>;
}

function postFrom(data: Record<string, unknown>): Post {
  const id = String(data.name ?? `t3_${data.id}`);
  const permalink = `${base}${String(data.permalink)}`;
  return { id, subreddit: String(data.subreddit), author: String(data.author ?? "[deleted]"), title: String(data.title ?? ""), body: String(data.selftext ?? ""), createdAt: new Date(Number(data.created_utc ?? 0) * 1000).toISOString(), score: Number(data.score ?? 0), upvoteRatio: typeof data.upvote_ratio === "number" ? data.upvote_ratio : null, numComments: Number(data.num_comments ?? 0), permalink, url: String(data.url ?? permalink), comments: [] };
}

async function commentsFor(post: Post): Promise<Comment[]> {
  try {
    const pathname = new URL(post.permalink).pathname;
    const listing = await getJson(`${pathname}.json?limit=40&depth=1`);
    const children = Array.isArray(listing) ? listing[1]?.data?.children ?? [] : [];
    return children.filter((item) => item.data.kind === "t1").map((item) => {
      const data = item.data;
      return { id: String(data.name ?? `t1_${data.id}`), postId: post.id, subreddit: post.subreddit, author: String(data.author ?? "[deleted]"), body: String(data.body ?? ""), createdAt: new Date(Number(data.created_utc ?? 0) * 1000).toISOString(), score: Number(data.score ?? 0), parentId: data.parent_id ? String(data.parent_id) : null, permalink: `${base}${String(data.permalink ?? "")}` };
    });
  } catch { return []; }
}

export async function collect(subreddits: string[], limit = 20): Promise<Post[]> {
  const output: Post[] = [];
  for (const subreddit of subreddits) {
    const listing = await getJson(`/r/${encodeURIComponent(subreddit)}/top.json?t=week&limit=${limit}`) as Listing;
    const posts = (listing.data?.children ?? []).map((item) => postFrom(item.data));
    for (const post of posts) post.comments = await commentsFor(post);
    output.push(...posts);
  }
  return output;
}
