// One pass of the continuous joke forge.
// The scheduler runs this file every few minutes. Each pass asks the live Joke Lab for one
// topic/tone combination, rotating through all 100 topics x 3 tones. Only jokes that pass the
// blind judge are added to the live feed (the /api/lab endpoint handles that).
import { appendFileSync, existsSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { universes } from './categories.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const STATE_PATH = join(ROOT, 'seed', 'forge-state.json');
const LOG_PATH = join(ROOT, 'seed', 'forge-log.jsonl');
const LOCK_PATH = join(tmpdir(), 'lolcano-forge.lock');
const BASE = (process.env.LOLCANO_URL || 'https://lolcano.ynbsd6242.workers.dev').replace(/\/+$/, '');
const TOPICS = universes.flatMap((universe) => universe.topics.map(([slug]) => slug));
const TONES = ['clean', 'weird', 'kids'];

function readJson(path, fallback) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJson(path, value) {
  writeFileSync(path, JSON.stringify(value, null, 2) + '\n', 'utf8');
}

function appendLog(entry) {
  try {
    appendFileSync(LOG_PATH, JSON.stringify(entry) + '\n', 'utf8');
  } catch {
    // Logging must never stop the forge.
  }
}

// Avoid overlapping runs if a lab request takes unusually long.
if (existsSync(LOCK_PATH)) {
  try {
    const age = Date.now() - statSync(LOCK_PATH).mtimeMs;
    if (age < 120000) {
      console.log(`[forge] another pass is still running (${Math.round(age / 1000)}s old); skipping.`);
      process.exit(0);
    }
    unlinkSync(LOCK_PATH);
  } catch {
    // If the lock disappeared between checks, carry on.
  }
}
writeFileSync(LOCK_PATH, String(process.pid), 'utf8');

try {
  const state = readJson(STATE_PATH, {
    attempts: 0,
    accepted: 0,
    rejected: 0,
    errors: 0,
    startedAt: new Date().toISOString(),
    lastAcceptedAt: null,
    lastAttemptAt: null,
  });

  const index = state.attempts;
  const topicSlug = TOPICS[index % TOPICS.length];
  const tone = TONES[Math.floor(index / TOPICS.length) % TONES.length];
  const now = new Date().toISOString();
  state.attempts = index + 1;
  state.lastAttemptAt = now;

  let response;
  let data = null;
  try {
    response = await fetch(`${BASE}/api/lab`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ topicSlug, tone }),
      signal: AbortSignal.timeout(90000),
    });
    data = await response.json().catch(() => null);
  } catch (error) {
    state.errors = (state.errors || 0) + 1;
    writeJson(STATE_PATH, state);
    appendLog({ at: now, index, topicSlug, tone, ok: false, error: String(error?.message || error) });
    console.error(`[forge] network error on ${topicSlug}/${tone}: ${error?.message || error}`);
    process.exitCode = 1;
  }

  if (response) {
    if (!response.ok || !data) {
      state.errors = (state.errors || 0) + 1;
      appendLog({
        at: now,
        index,
        topicSlug,
        tone,
        ok: false,
        status: response.status,
        error: data?.error || 'empty response',
      });
      console.error(`[forge] lab error ${response.status} on ${topicSlug}/${tone}`);
      process.exitCode = 1;
    } else if (data.accepted && data.joke) {
      state.accepted = (state.accepted || 0) + 1;
      state.lastAcceptedAt = now;
      appendLog({
        at: now,
        index,
        topicSlug,
        tone,
        ok: true,
        accepted: true,
        id: data.joke.id,
        score: data.judge?.score ?? data.joke.score,
        attempts: data.attempts,
        text: data.joke.text,
        note: data.judge?.note || '',
      });
      console.log(
        `[forge] accepted #${data.joke.id} ${data.judge?.score?.toFixed?.(1) ?? data.judge?.score}/10 (${topicSlug}/${tone}): ${data.joke.text}`
      );
    } else {
      state.rejected = (state.rejected || 0) + 1;
      appendLog({
        at: now,
        index,
        topicSlug,
        tone,
        ok: true,
        accepted: false,
        bestScore: data.bestScore ?? 0,
        tried: data.tried || [],
      });
      console.log(
        `[forge] rejected ${topicSlug}/${tone} (best ${Number(data.bestScore || 0).toFixed(1)}/10); next pass will try a new topic.`
      );
    }
    writeJson(STATE_PATH, state);
    const totalLive = state.accepted + state.rejected + state.errors;
    console.log(
      `[forge] pass ${index + 1}/${TOPICS.length * TONES.length} done. accepted=${state.accepted || 0} rejected=${state.rejected || 0} errors=${state.errors || 0} (${totalLive} passes logged).`
    );
  }
} finally {
  try {
    unlinkSync(LOCK_PATH);
  } catch {
    // Another process or the OS already cleaned it up.
  }
}
