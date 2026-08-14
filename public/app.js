const candidates = document.querySelector('#candidates');
const empty = document.querySelector('#empty');
const meta = document.querySelector('#meta');
const template = document.querySelector('#card');
const collect = document.querySelector('#collect');
const demo = document.querySelector('#demo');
const subs = document.querySelector('#subreddits');

const score = (label, value) => `<span>${label} ${value}%</span>`;
function render(state) {
  const items = state.candidates || [];
  candidates.innerHTML = '';
  empty.hidden = items.length > 0;
  meta.textContent = state.lastCollectedAt ? `LAST ANALYSED ${new Date(state.lastCollectedAt).toLocaleString()} · ${state.posts.length} POSTS · ${items.length} REVIEW CANDIDATES` : '';
  for (const candidate of items) {
    const node = template.content.cloneNode(true);
    node.querySelector('h2').textContent = candidate.topic;
    node.querySelector('.badge').textContent = 'candidate';
    node.querySelector('.status').textContent = candidate.reviewStatus;
    node.querySelector('.summary').textContent = candidate.summary;
    node.querySelector('.scores').innerHTML = [score('CONSENSUS', candidate.consensusScore), score('CONFIDENCE', candidate.confidence), score('TOPIC MATCH', candidate.topicSimilarity), `<span>${candidate.independentThreads} THREADS</span>`, `<span>${candidate.independentAuthors} AUTHORS</span>`].join('');
    node.querySelector('.claims').innerHTML = candidate.sharedClaims.map(claim => `<li>${escapeHtml(claim)}</li>`).join('');
    node.querySelector('.differences').innerHTML = Object.entries(candidate.differences).map(([community, text]) => `<p><strong>r/${escapeHtml(community)}</strong> — ${escapeHtml(text)}</p>`).join('');
    node.querySelector('.count').textContent = candidate.evidence.length;
    node.querySelector('.evidence').innerHTML = candidate.evidence.map(item => `<div><a href="${safeUrl(item.permalink)}" target="_blank" rel="noreferrer">r/${escapeHtml(item.subreddit)}: ${escapeHtml(item.title)}</a><p>Score ${item.score} · ${item.commentCount} comments<br>${escapeHtml(item.excerpt)}</p></div>`).join('');
    node.querySelectorAll('[data-status]').forEach(button => button.addEventListener('click', async () => {
      await request(`/api/candidates/${candidate.id}/review`, { method: 'PATCH', body: JSON.stringify({ status: button.dataset.status }) });
      await refresh();
    }));
    candidates.append(node);
  }
}
function escapeHtml(value) { const el = document.createElement('div'); el.textContent = value; return el.innerHTML; }
function safeUrl(value) { try { const url = new URL(value); return url.protocol === 'https:' ? url.href : '#'; } catch { return '#'; } }
async function request(url, options) { const response = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...options }); const body = await response.json(); if (!response.ok) throw new Error(body.error || 'Request failed'); return body; }
async function refresh() { try { render(await request('/api/state')); } catch (error) { meta.textContent = error.message; } }
async function run(button, url, body) { button.disabled = true; button.textContent = 'Working…'; try { render(await request(url, body)); } catch (error) { alert(error.message); } finally { button.disabled = false; button.textContent = url === '/api/demo' ? 'Load demo data' : 'Collect & analyse'; } }
collect.addEventListener('click', () => run(collect, '/api/collect', { method: 'POST', body: JSON.stringify({ subreddits: subs.value }) }));
demo.addEventListener('click', () => run(demo, '/api/demo', { method: 'POST' }));
refresh();
