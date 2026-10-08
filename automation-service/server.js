import express from "express";
import axios from "axios";
import { Client, Pool } from "pg";

const DATABASE_URL = process.env.DATABASE_URL; // read-only user
const SPRING       = process.env.SPRING_URL;
const KEY          = process.env.INTERNAL_API_KEY;
const PORT = process.env.PORT || 8083

if (!KEY) {
  throw new Error("INTERNAL_API_KEY must be set for Spring internal API requests");
}

// ---------- pools ----------
const readPool = new Pool({ connectionString: DATABASE_URL, max: 4 });

const http = axios.create({
  baseURL: SPRING,
  headers: { 'X-Internal-Key': KEY },
  timeout: 10_000,
});

// ---------- cache ----------
let pendingJobs = [];
let cacheLoadedAt = 0;
const TTL_MS = 10 * 60 * 1000;

async function loadPendingJobs() {
  const { rows } = await readPool.query(
    `SELECT id, github_id, reset_at
     FROM credits_reset_jobs
     WHERE status = 'PENDING'
     ORDER BY reset_at`
  );
  pendingJobs = rows;
  cacheLoadedAt = Date.now();
  console.log(`Cache loaded: ${rows.length} pending jobs`);
}

function invalidate() {
  cacheLoadedAt = 0;
}

async function getDueJobs() {
  if (Date.now() - cacheLoadedAt > TTL_MS) {
    await loadPendingJobs();
  }
  const now = Date.now();
  return pendingJobs.filter(j => new Date(j.reset_at).getTime() <= now);
}

// ---------- NOTIFY listener ----------
// Use a dedicated Client — LISTEN requires a persistent connection.
// Pool would reuse connections and break LISTEN.
let backoff = 1000;

function startListener() {
  const client = new Client({ connectionString: DATABASE_URL });

  client.on('error', () => {}); // handled via 'end'
  client.on('end', () => {
    backoff = Math.min(backoff * 2, 30_000);
    setTimeout(startListener, backoff);
  });

  client.connect()
    .then(() => client.query('LISTEN reset_jobs'))
    .then(() => { backoff = 1000; console.log('Listening'); })
    .catch(() => {
      backoff = Math.min(backoff * 2, 30_000);
      setTimeout(startListener, backoff);
    });

  client.on('notification', () => invalidate());
}

startListener();

// ---------- worker ----------
let running = false;

async function tick() {
  if (running) return;
  running = true;
  try {
    const due = await getDueJobs();
    for (const job of due) {
      try {
        await http.post('/api/internal/credits/reset', {
          jobId: job.id,
          githubId: job.github_id,
        });
        // Drop from cache so we don't re-process
        pendingJobs = pendingJobs.filter(j => j.id !== job.id);
      } catch (e) {
        console.error(`Reset failed for job ${job.id}:`, e.message);
      }
    }
  } catch (e) {
    console.error('Tick failed:', e.message);
  } finally {
    running = false;
  }
}

setInterval(tick, 2 * 60 * 1000);
tick();

// ---------- health ----------
express()
  .get('/health', (_, res) => res.json({
    ok: true,
    pending: pendingJobs.length,
    cacheAgeMs: Date.now() - cacheLoadedAt,
  }))
  .listen(PORT, () => console.log('Express on ' + PORT));