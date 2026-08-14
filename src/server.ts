import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildCandidates } from "./analysis.js";
import { collect } from "./reddit.js";
import { loadStore, saveStore } from "./store.js";
import type { Post, ReviewStatus } from "./types.js";

try { process.loadEnvFile(".env"); } catch { /* .env is optional for demo mode. */ }
const app = express();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = Number(process.env.PORT ?? 3000);
app.use(express.json());
app.use(express.static(path.join(root, "public")));

function demoPosts(): Post[] {
  const now = new Date().toISOString();
  const make = (id: string, subreddit: string, title: string, body: string, score: number, author: string): Post => ({
    id, subreddit, title, body, score, author, createdAt: now, upvoteRatio: .82, numComments: 80, permalink: `https://reddit.com/r/${subreddit}/comments/${id}`, url: "", comments: [{ id: `${id}-c1`, postId: id, subreddit, author: `${author}2`, body: "The cost of housing is making it hard for ordinary people to live near work.", createdAt: now, score: 34, parentId: id, permalink: "" }]
  });
  return [
    make("p1", "Conservative", "Housing costs are crushing working families", "Local rules and a shortage of new construction have made homes unaffordable. We should make it easier to build.", 945, "marketwatcher"),
    make("p2", "Conservative", "Why are apartments so expensive?", "Housing affordability needs more supply and fewer barriers to building homes.", 522, "civicvoice"),
    make("p3", "politics", "Rent is unaffordable because we did not build enough homes", "Restrictive zoning and a lack of housing supply drive up rents for workers.", 1302, "cityplanner"),
    make("p4", "politics", "We need more housing to lower prices", "Housing costs are too high. Building apartments and changing zoning can help affordability.", 781, "urbanist"),
    make("p5", "Conservative", "Energy permitting is blocking nuclear power", "Clean reliable nuclear energy needs faster approvals and practical rules.", 430, "atomfan"),
    make("p6", "politics", "Nuclear power should be part of climate action", "We need reliable clean energy, including nuclear, alongside renewable generation.", 688, "climateworker")
  ];
}

app.get("/api/state", async (_req, res) => res.json(await loadStore()));

app.post("/api/demo", async (_req, res) => {
  const posts = demoPosts(); const store = { posts, candidates: buildCandidates(posts), lastCollectedAt: new Date().toISOString() };
  await saveStore(store); res.json(store);
});

app.post("/api/collect", async (req, res) => {
  const configured = String(req.body?.subreddits ?? process.env.SUBREDDITS ?? "politics,Conservative").split(",").map((name) => name.trim().replace(/^r\//, "")).filter(Boolean);
  if (configured.length < 2 || configured.length > 4) return res.status(400).json({ error: "Choose between 2 and 4 subreddits." });
  try {
    const posts = await collect(configured, 20);
    const store = { posts, candidates: buildCandidates(posts), lastCollectedAt: new Date().toISOString() };
    await saveStore(store); res.json(store);
  } catch (error) { res.status(502).json({ error: error instanceof Error ? error.message : "Collection failed" }); }
});

app.patch("/api/candidates/:id/review", async (req, res) => {
  const status = req.body?.status as ReviewStatus;
  if (!(["unreviewed", "useful", "incorrect", "overstated"] as string[]).includes(status)) return res.status(400).json({ error: "Invalid review status" });
  const store = await loadStore(); const candidate = store.candidates.find((item) => item.id === req.params.id);
  if (!candidate) return res.status(404).json({ error: "Candidate not found" });
  candidate.reviewStatus = status; await saveStore(store); res.json(candidate);
});

app.listen(port, () => console.log(`Consensus Detector: http://localhost:${port}`));
