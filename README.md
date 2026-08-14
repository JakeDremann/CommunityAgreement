# Cross-Community Consensus Detector

An evidence-first local MVP for finding topics that draw attention in politically different Reddit communities. It does **not** publish to Reddit.

## Run

```bash
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:3000`. Click **Collect & analyse** to load the configured communities, or **Load demo data** to explore the dashboard without a network request.

### Connect Reddit for live data

Reddit requires OAuth for API access. At [Reddit app preferences](https://www.reddit.com/prefs/apps), create a personal **script** app, then copy its client ID (the short value under the app name) and secret into `.env` as `REDDIT_CLIENT_ID` and `REDDIT_CLIENT_SECRET`. Also replace the username in `REDDIT_USER_AGENT`.

Restart `npm run dev` after changing `.env`. Collection then uses a short-lived application OAuth token and the official OAuth API; credentials never leave the local server or appear in the dashboard.

## What it does

- stores raw posts and top-level comments locally in `data/store.json`
- obtains posts and comments from Reddit's OAuth API
- uses deterministic local embeddings and cosine similarity to group cross-community discussion
- ranks candidates by topical similarity, engagement, independent threads, authors, and counterargument signals
- makes every report link back to its source posts
- lets a reviewer mark candidates useful, incorrect, or overstated

The heuristic embedding and claim extraction are intentionally replaceable. `src/analysis.ts` is the seam for an embeddings/LLM provider once API credentials and evaluation data are available.

## Limits

This is a research aid, not a measure of public opinion. Scores are ranking signals only; review the evidence before treating a candidate as agreement. Reddit may rate-limit the API; the collector surfaces those failures and does not silently substitute stale data.
