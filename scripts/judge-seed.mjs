// Runs every handcrafted seed joke through the live blind judge and writes an SQL file
// with the scores, notes, and a starting "hot" value (equal to the judge score).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const base = process.env.LOLCANO_URL || 'https://lolcano.ynbsd6242.workers.dev';
const snapshot = JSON.parse(readFileSync(join(root, 'seed', 'snapshot.json'), 'utf8'));
const only = process.argv.includes('--missing') ? new Set() : null;

function sqlString(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function judgeOne(joke, attempts = 4) {
  let lastError = null;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const response = await fetch(`${base}/api/judge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ joke: joke.text }),
      });
      if (!response.ok) {
        const body = await response.text().catch(() => '');
        throw new Error(`HTTP ${response.status}: ${body.slice(0, 160)}`);
      }
      const data = await response.json();
      if (typeof data.score !== 'number') throw new Error('No numeric score returned');
      return data;
    } catch (error) {
      lastError = error;
      await sleep(600 * attempt);
    }
  }
  throw lastError;
}

async function mapLimit(items, limit, worker) {
  const results = new Array(items.length);
  let nextIndex = 0;
  async function run() {
    while (true) {
      const index = nextIndex++;
      if (index >= items.length) return;
      results[index] = await worker(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => run()));
  return results;
}

const rows = [];
let finished = 0;
const started = Date.now();
const batchSize = 40;
const concurrency = 5;

for (let start = 0; start < snapshot.jokes.length; start += batchSize) {
  const batch = snapshot.jokes.slice(start, start + batchSize);
  const judged = await mapLimit(batch, concurrency, async (joke) => {
    const data = await judgeOne(joke);
    finished++;
    if (finished % 10 === 0 || finished === snapshot.jokes.length) {
      console.log(`Judged ${finished}/${snapshot.jokes.length} (${((Date.now() - started) / 1000).toFixed(1)}s) last: ${data.score.toFixed(1)}`);
    }
    return { joke, data };
  });
  for (const { joke, data } of judged) {
    rows.push({
      id: joke.id,
      text: joke.text,
      score: Number(data.score),
      verdict: data.verdict,
      note: data.note || '',
      label: data.label || '',
    });
  }
}

const updates = rows
  .map((row) => {
    const score = Math.max(0, Math.min(10, Number(row.score) || 0)).toFixed(1);
    return `UPDATE jokes SET judge_score = ${score}, judge_verdict = ${sqlString(row.verdict)}, judge_note = ${sqlString(
      row.note
    )}, hot = ${score} WHERE id = ${row.id} AND source = 'handcrafted';`;
  })
  .join('\n');

writeFileSync(join(root, 'seed', 'judged.sql'), updates + '\n', 'utf8');
writeFileSync(join(root, 'seed', 'judge-results.json'), JSON.stringify(rows, null, 2), 'utf8');

const scores = rows.map((row) => row.score).sort((a, b) => a - b);
const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
const median = scores[Math.floor(scores.length / 2)];
const distribution = {
  killer: rows.filter((r) => r.score >= 9).length,
  solid: rows.filter((r) => r.score >= 7 && r.score < 9).length,
  mild: rows.filter((r) => r.score >= 5 && r.score < 7).length,
  dead: rows.filter((r) => r.score < 5).length,
};
console.log(`Done in ${((Date.now() - started) / 1000).toFixed(1)}s`);
console.log(`Average: ${avg.toFixed(2)}  Median: ${median.toFixed(1)}  Distribution:`, distribution);
console.log('Lowest 25:');
for (const row of [...rows].sort((a, b) => a.score - b.score).slice(0, 25)) {
  console.log(`  ${row.score.toFixed(1)} #${row.id}: ${row.text}`);
}
console.log('Highest 15:');
for (const row of [...rows].sort((a, b) => b.score - a.score).slice(0, 15)) {
  console.log(`  ${row.score.toFixed(1)} #${row.id}: ${row.text}`);
}
console.log('Wrote seed/judged.sql and seed/judge-results.json');
