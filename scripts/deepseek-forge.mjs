// DeepSeek-only joke forge.
// Each pass picks the next topic/tone, asks DeepSeek for one brand-new one-liner, has DeepSeek
// blind-score it, and writes it into D1 only if it clears the strict quality bar.
// No Workers AI models and no other AI providers are used here.
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { universes } from './categories.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const STATE_PATH = join(ROOT, 'seed', 'deepseek-state.json');
const LOG_PATH = join(ROOT, 'seed', 'deepseek-log.jsonl');
const SQL_PATH = join(ROOT, 'seed', 'deepseek-ingest.sql');
const LOCK_PATH = join(tmpdir(), 'lolcano-deepseek-forge.lock');
const WRANGLER_JS = join(ROOT, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const BASE = (process.env.LOLCANO_URL || 'https://lolcano.ynbsd6242.workers.dev').replace(/\/+$/, '');
const API_BASE = (process.env.DEEPSEEK_BASE_URL || 'https://api.refuseless.com/v1').replace(/\/+$/, '');
const MODEL = process.env.DEEPSEEK_MODEL || 'deepseek-v4.1-flash-fast';
const MIN_SCORE = Number(process.env.FORGE_MIN_SCORE || 7);

const TOPICS = universes.flatMap((universe) => universe.topics.map(([slug, name]) => ({ slug, name })));
const TONES = [
  { id: 'clean', label: 'Clean', description: 'dry, smart, and safe for a group chat with your boss' },
  { id: 'weird', label: 'Weird', description: 'a little absurd and unexpected, but still instantly understandable' },
  { id: 'kids', label: 'For kids', description: 'silly and clean enough for a 10-year-old, with nothing rude or scary' },
];

function readApiKey() {
  if (process.env.DEEPSEEK_API_KEY) return process.env.DEEPSEEK_API_KEY;
  try {
    const auth = JSON.parse(readFileSync(join(homedir(), '.local', 'share', 'opencode', 'auth.json'), 'utf8'));
    return String(auth?.refuseless?.key || '');
  } catch {
    return '';
  }
}

function sqlString(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

function normalizeJoke(text) {
  return String(text)
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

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

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function writerPrompt(topic, tone) {
  return `You are one of the best late-night comedy writers alive. Write ONE brand-new, clean, one-sentence joke about "${topic.name}" with a ${tone.description} flavor.

It has to make an average adult actually laugh out loud. Not a polite smile, not "clever", not a pun, not a cute observation, not a boring relatable truth. It needs a specific, surprising turn so the last beat makes the reader reinterpret the setup. It must sound like a human comic wrote it, not a machine trying to be quirky. Anyone should get it with zero special knowledge. Clean enough for a group chat with your boss: no politics, religion, stereotypes, bodies, or meanness.

Do NOT use "why did", "what do you call", "I'm not saying", "I told my..." setups, puns as the whole punchline, "X is so Y that Z", "I tried X but Y", "The only thing shorter than...", "My therapist said...", fake-news headlines, or random wackiness instead of a punchline.

Keep your internal planning under 120 words. Output ONLY the final joke, no quotation marks, no explanation. Under 30 words.`;
}

function judgePrompt(joke) {
  return `You are the LOLCANO blind judge, a ruthless comedy critic. You do not know who wrote this joke. Score it from 0 to 10 for how likely an average adult is to actually laugh out loud at it, not smile or admire cleverness.
Be brutally honest:
9-10 = genuine laugh-out-loud for most people. Rare.
7-8 = solid chuckle, worth sharing.
5-6 = mild smirk or "I see what you did there". Not good enough.
0-4 = weak, confusing, forced, cliché, or an AI-sounding non-joke.
Penalize: puns alone, obvious twists you can see coming, generic absurdism, random "quirky" details, boilerplate constructions, punchlines that restate the setup, jokes that sound like a formula. If it feels like a machine trying to be wacky, score it low.
Keep your internal reasoning under 60 words. Return ONLY a JSON object: {"score": number, "verdict": "dead"|"mild"|"solid"|"killer", "note": "max 12 words"}.
Joke: ${JSON.stringify(joke)}`;
}

async function chat(messages, { maxTokens = 3000, temperature = 0.8 } = {}) {
  const key = readApiKey();
  if (!key) throw new Error('DeepSeek API key not found');
  let lastError = null;
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      const res = await fetch(`${API_BASE}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
        body: JSON.stringify({ model: MODEL, messages, max_tokens: maxTokens, temperature }),
        signal: AbortSignal.timeout(200000),
      });
      const raw = await res.text();
      let data = null;
      try {
        data = JSON.parse(raw);
      } catch {
        data = null;
      }
      if (res.status === 429 || res.status >= 500) {
        lastError = new Error(`HTTP ${res.status}: ${String(raw).slice(0, 200)}`);
        await sleep(2500 * attempt);
        continue;
      }
      if (!res.ok || !data) throw new Error(`HTTP ${res.status}: ${String(raw).slice(0, 300)}`);
      const message = data.choices?.[0]?.message;
      return {
        content: String(message?.content || '').trim(),
        reasoning: String(message?.reasoning_content || message?.reasoning || ''),
        usage: data.usage || null,
        finish: data.choices?.[0]?.finish_reason || '',
      };
    } catch (error) {
      lastError = error;
      if (attempt < 5) await sleep(2000 * attempt);
    }
  }
  throw lastError || new Error('DeepSeek request failed');
}

function extractJoke(raw) {
  let text = String(raw || '').trim();
  text = text.replace(/^```[a-z]*\s*/i, '').replace(/\s*```$/i, '').trim();
  if (text.startsWith('[') || text.startsWith('{')) {
    try {
      const parsed = JSON.parse(text);
      if (typeof parsed === 'string') text = parsed;
      else if (Array.isArray(parsed) && typeof parsed[0] === 'string') text = parsed[0];
      else if (parsed && typeof parsed.joke === 'string') text = parsed.joke;
    } catch {
      // Fall through to line cleanup.
    }
  }
  text = text.split(/\r?\n/).map((line) => line.trim()).find(Boolean) || '';
  text = text.replace(/^\d+[\).\s-]+/, '').replace(/^[-*•]\s*/, '');
  text = text.replace(/^(?:final\s+)?(?:joke|one-liner)\s*[:\-]\s*/i, '').trim();
  while (
    (text.startsWith('"') && text.endsWith('"')) ||
    (text.startsWith('“') && text.endsWith('”')) ||
    (text.startsWith("'") && text.endsWith("'"))
  ) {
    text = text.slice(1, -1).trim();
  }
  text = text.replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
  if (((text.match(/"/g) || []).length) % 2 === 1) text = text.replace(/"/g, '');
  return text.replace(/\s+([,.!?;:])/g, '$1').replace(/\s+/g, ' ').trim();
}

function isValidJoke(text) {
  if (text.length < 20 || text.length > 220) return false;
  if (/[\r\n]/.test(text)) return false;
  if (/https?:\/\/|www\./i.test(text)) return false;
  if (/\b(?:fuck|shit|bitch|cunt|nigger|faggot|retard)\b/i.test(text)) return false;
  if (/^(?:why did|what do you call|what's the difference|knock knock|i'm not saying|i told my (?:wife|husband|mom|dad|boss|doctor|therapist))/i.test(text)) {
    return false;
  }
  if (/chicken (?:cross|crossed) the road/i.test(text)) return false;
  if (/as an ai|language model|i'm sorry, but/i.test(text)) return false;
  return /[.!?]["”']?$/.test(text) || /[.!?]$/.test(text);
}

function parseJudge(content) {
  let raw = String(content || '').replace(/```json/gi, '').replace(/```/g, '').trim();
  let parsed = null;
  try {
    parsed = JSON.parse(raw);
  } catch {
    const match = raw.match(/\{[\s\S]*?\}/);
    if (match) {
      try {
        parsed = JSON.parse(match[0]);
      } catch {
        parsed = null;
      }
    }
  }
  if (!parsed) {
    const scoreMatch = raw.match(/score\D{0,12}(\d+(?:\.\d+)?)/i) || raw.match(/\b(\d+(?:\.\d+)?)\s*\/\s*10\b/);
    if (scoreMatch) parsed = { score: Number(scoreMatch[1]), note: '' };
  }
  const score = Number(parsed?.score);
  if (!Number.isFinite(score)) throw new Error('Judge did not return a numeric score');
  const rounded = Math.round(Math.max(0, Math.min(10, score)) * 10) / 10;
  const verdict = rounded >= 9 ? 'killer' : rounded >= 7 ? 'solid' : rounded >= 5 ? 'mild' : 'dead';
  const note = String(parsed?.note || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 130) || 'The judge is keeping its notes to itself.';
  return { score: rounded, verdict, note };
}

async function fetchExistingNorms() {
  const norms = new Set();
  let offset = 0;
  for (let page = 0; page < 80; page++) {
    const res = await fetch(`${BASE}/api/feed?sort=fresh&limit=60&offset=${offset}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error(`Could not read existing jokes (HTTP ${res.status})`);
    const data = await res.json();
    const jokes = Array.isArray(data.jokes) ? data.jokes : [];
    for (const joke of jokes) norms.add(normalizeJoke(joke.text));
    offset += jokes.length;
    if (!data.hasMore || jokes.length === 0 || offset >= Number(data.total || 0)) break;
  }
  return norms;
}

function insertIntoD1({ text, norm, tone, score, verdict, note, topicSlug }) {
  const vibes = ['clean'];
  if (text.length <= 78) vibes.push('short');
  if (tone === 'kids') vibes.push('kids', 'wholesome');
  if (tone === 'weird') vibes.push('weird', 'absurd');
  const mappings = ['fresh-lab', topicSlug, ...vibes.map((vibe) => `${topicSlug}-${vibe}`)];
  const lines = [
    `INSERT OR IGNORE INTO jokes (text, norm, source, tone, judge_score, judge_verdict, judge_note, hot, active) VALUES (${sqlString(
      text
    )}, ${sqlString(norm)}, 'lab', ${sqlString(tone)}, ${score.toFixed(1)}, ${sqlString(verdict)}, ${sqlString(
      note
    )}, ${score.toFixed(1)}, 1);`,
    ...mappings.map(
      (slug) =>
        `INSERT OR IGNORE INTO joke_categories (joke_id, category_slug) SELECT id, ${sqlString(
          slug
        )} FROM jokes WHERE norm = ${sqlString(norm)};`
    ),
  ];
  writeFileSync(SQL_PATH, lines.join('\n') + '\n', 'utf8');
  const output = execFileSync(process.execPath, [WRANGLER_JS, 'd1', 'execute', 'lolcano-db', '--remote', '--file', SQL_PATH], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 90000,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return output;
}

async function main() {
  if (existsSync(LOCK_PATH)) {
    try {
      const age = Date.now() - statSync(LOCK_PATH).mtimeMs;
      if (age < 300000) {
        console.log(`[deepseek-forge] another pass is still running (${Math.round(age / 1000)}s old); skipping.`);
        return 0;
      }
      unlinkSync(LOCK_PATH);
    } catch {
      // Lock vanished; carry on.
    }
  }
  writeFileSync(LOCK_PATH, String(process.pid), 'utf8');

  const state = readJson(STATE_PATH, {
    attempts: 0,
    accepted: 0,
    rejected: 0,
    errors: 0,
    startedAt: new Date().toISOString(),
    lastAttemptAt: null,
    lastAcceptedAt: null,
  });
  const index = state.attempts;
  const topic = TOPICS[index % TOPICS.length];
  const tone = TONES[Math.floor(index / TOPICS.length) % TONES.length];
  const now = new Date().toISOString();
  state.attempts = index + 1;
  state.lastAttemptAt = now;
  const started = Date.now();
  const entry = { at: now, index, topicSlug: topic.slug, topicName: topic.name, tone: tone.id, model: MODEL };

  try {
    // 1. Generate with DeepSeek.
    const generated = await chat(
      [
        { role: 'system', content: 'You are a top comedy writer. Reply with only the final joke.' },
        { role: 'user', content: writerPrompt(topic, tone) },
      ],
      { maxTokens: 3200, temperature: 0.9 }
    );
    const candidate = extractJoke(generated.content);
    entry.usage = generated.usage;
    entry.finish = generated.finish;
    if (!isValidJoke(candidate)) {
      entry.error = 'invalid_or_empty_draft';
      entry.raw = generated.content.slice(0, 220);
      state.errors = (state.errors || 0) + 1;
      appendLog({ ...entry, ok: false });
      writeJson(STATE_PATH, state);
      console.error(`[deepseek-forge] invalid draft ${topic.slug}/${tone.id}: ${JSON.stringify(generated.content.slice(0, 120))}`);
      return 1;
    }
    entry.candidate = candidate;

    // 2. Check it's new against every live joke.
    const norms = await fetchExistingNorms();
    const norm = normalizeJoke(candidate);
    if (norms.has(norm)) {
      entry.error = 'duplicate';
      state.errors = (state.errors || 0) + 1;
      appendLog({ ...entry, ok: false });
      writeJson(STATE_PATH, state);
      console.log(`[deepseek-forge] duplicate skipped (${topic.slug}/${tone.id}): ${candidate}`);
      return 0;
    }

    // 3. Blind judge it with DeepSeek, no author context.
    const judgedRaw = await chat(
      [
        { role: 'system', content: 'You are a precise, ruthless blind judge. Return only JSON.' },
        { role: 'user', content: judgePrompt(candidate) },
      ],
      { maxTokens: 2600, temperature: 0.2 }
    );
    let judged;
    try {
      judged = parseJudge(judgedRaw.content);
    } catch (error) {
      entry.error = 'judge_parse_failed';
      entry.rawJudge = judgedRaw.content.slice(0, 300);
      state.errors = (state.errors || 0) + 1;
      appendLog({ ...entry, ok: false });
      writeJson(STATE_PATH, state);
      console.error(`[deepseek-forge] judge parse failed: ${error.message}`);
      return 1;
    }
    entry.score = judged.score;
    entry.verdict = judged.verdict;
    entry.note = judged.note;
    entry.judgeUsage = judgedRaw.usage;

    if (judged.score < MIN_SCORE) {
      state.rejected = (state.rejected || 0) + 1;
      appendLog({ ...entry, ok: true, accepted: false });
      writeJson(STATE_PATH, state);
      console.log(
        `[deepseek-forge] rejected ${topic.slug}/${tone.id} (${judged.score.toFixed(1)}/10): ${candidate} | ${judged.note}`
      );
      return 0;
    }

    // 4. It passed. Store it in D1 and map it into the right vents.
    insertIntoD1({
      text: candidate,
      norm,
      tone: tone.id,
      score: judged.score,
      verdict: judged.verdict,
      note: judged.note,
      topicSlug: topic.slug,
    });
    state.accepted = (state.accepted || 0) + 1;
    state.lastAcceptedAt = now;
    appendLog({ ...entry, ok: true, accepted: true });
    writeJson(STATE_PATH, state);
    console.log(
      `[deepseek-forge] accepted ${judged.score.toFixed(1)}/10 (${topic.slug}/${tone.id}) in ${((Date.now() - started) / 1000).toFixed(
        1
      )}s: ${candidate}`
    );
    return 0;
  } catch (error) {
    state.errors = (state.errors || 0) + 1;
    entry.error = String(error?.message || error).slice(0, 400);
    appendLog({ ...entry, ok: false });
    writeJson(STATE_PATH, state);
    console.error(`[deepseek-forge] error on ${topic.slug}/${tone.id}: ${entry.error}`);
    return 1;
  } finally {
    try {
      unlinkSync(LOCK_PATH);
    } catch {
      // Already gone.
    }
    try {
      unlinkSync(SQL_PATH);
    } catch {
      // Not created on rejected/error passes.
    }
  }
}

const code = await main();
process.exit(code);
