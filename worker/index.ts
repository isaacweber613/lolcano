// LOLCANO — public API + AI joke lab + blind judge.
// The frontend is a Vite React app served as Workers static assets.

interface Env {
  DB: D1Database;
  AI: {
    run: (model: string, inputs: any, options?: any) => Promise<any>;
  };
  ASSETS: Fetcher;
  SITE_URL: string;
}

const MODEL_GENERATOR = '@cf/openai/gpt-oss-120b';
const MODEL_GENERATOR_FALLBACK = '@cf/openai/gpt-oss-20b';
const MODEL_JUDGE = '@cf/meta/llama-4-scout-17b-16e-instruct';
const LAB_MAX_ATTEMPTS = 3;
const LAB_PASS_SCORE = 7.5;
const DEFAULT_SITE_URL = 'https://lolcano.ynbsd6242.workers.dev';

type JokeRow = {
  id: number;
  text: string;
  norm: string;
  source: string;
  tone: string;
  judge_score: number;
  judge_verdict: string;
  judge_note: string;
  laughs: number;
  snorts: number;
  smirks: number;
  deads: number;
  shares: number;
  hot: number;
  active: number;
  created_at: string;
};

type CategoryChip = {
  slug: string;
  name: string;
  emoji: string;
  kind: string;
};

type JudgeResult = {
  score: number;
  verdict: 'dead' | 'mild' | 'solid' | 'killer';
  note: string;
};

// ── tiny helpers ───────────────────────────────────────────────

function json(data: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(data), {
    ...init,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...(init.headers || {}),
    },
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeJoke(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function cleanSingleLine(value: string): string {
  return value
    .replace(/\s+/g, ' ')
    .replace(/^[\s"'“”‘’]+|[\s"'“”‘’]+$/g, '')
    .replace(/^(?:final\s+)?(?:joke|one-liner|answer)\s*[:\-]\s*/i, '')
    .trim();
}

function extractJokeText(raw: unknown): string {
  let text = String(raw || '').trim();
  text = text.replace(/^```[a-z]*\s*/i, '').replace(/\s*```$/i, '').trim();
  const firstLine = text.split(/\r?\n/).map((line) => line.trim()).find(Boolean) || '';
  text = firstLine;
  text = text.replace(/^\d+[\).\s-]+/, '').replace(/^[-*•]\s*/, '');
  text = text.replace(
    /^(?:here(?:'s| is)|sure[,!]?\s*(?:here(?:'s| is)?)?)\s+(?:a|one|another|my)?\s*(?:brand[- ]new\s+)?(?:clean\s+)?(?:one[- ]line\s+)?(?:joke|one-liner)[^:]*:\s*/i,
    ''
  );
  text = text.replace(/^(?:final\s+)?(?:joke|one-liner)\s*[:\-]\s*/i, '');
  text = cleanSingleLine(text);
  while (
    (text.startsWith('"') && text.endsWith('"')) ||
    (text.startsWith('“') && text.endsWith('”')) ||
    (text.startsWith("'") && text.endsWith("'"))
  ) {
    text = text.slice(1, -1).trim();
  }
  text = cleanSingleLine(text);
  // Language models occasionally leave a lone curly quote or a straight quote facing the wrong way.
  // Normalize quote style so every generated joke is typographically tidy, and drop a single
  // unmatched double quote rather than publishing a half-open quotation.
  text = text.replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
  if (((text.match(/"/g) || []).length) % 2 === 1) {
    text = text.replace(/"/g, '');
  }
  text = text.replace(/\s+([,.!?;:])/g, '$1').replace(/\s+/g, ' ').trim();
  return text;
}

function sanitizeTopic(value: unknown): string {
  return String(value || '')
    .replace(/[^a-zA-Z0-9 ,'&\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48);
}

function isValidLabJoke(text: string): boolean {
  if (text.length < 18 || text.length > 240) return false;
  if (/\n|\r|https?:\/\/|www\./i.test(text)) return false;
  if (/\b(?:fuck|shit|bitch|cunt|nigger|faggot|retard)\b/i.test(text)) return false;
  if (/^(?:why did|what do you call|what's the difference|knock knock|i'm not saying|i told my (?:wife|husband|mom|dad|boss|doctor))/i.test(text)) {
    return false;
  }
  if (/chicken (?:cross|crossed) the road/i.test(text)) return false;
  return true;
}

function verdictForScore(score: number): JudgeResult['verdict'] {
  if (score >= 9) return 'killer';
  if (score >= 7) return 'solid';
  if (score >= 5) return 'mild';
  return 'dead';
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

// ── AI: generator + blind judge ────────────────────────────────

async function runModel(
  env: Env,
  model: string,
  inputs: Record<string, unknown>
): Promise<{ content: string; reasoning: string; usage: any }> {
  const res = await env.AI.run(model, inputs);
  const choice = res?.choices?.[0];
  const message = choice?.message;
  const rawContent: unknown = message?.content ?? res?.response ?? '';
  let content = '';
  if (typeof rawContent === 'string') {
    content = rawContent;
  } else if (Array.isArray(rawContent)) {
    content = rawContent
      .map((part: any) => (typeof part === 'string' ? part : part?.text || part?.content || ''))
      .join('');
  }
  let reasoning = '';
  if (typeof message?.reasoning_content === 'string') reasoning = message.reasoning_content;
  else if (typeof message?.reasoning === 'string') reasoning = message.reasoning;
  else if (typeof res?.reasoning === 'string') reasoning = res.reasoning;
  return { content: content.trim(), reasoning, usage: res?.usage || null };
}

const TONE_INSTRUCTIONS: Record<string, string> = {
  clean: 'Smart and clean enough for a group chat with your boss. No politics, religion, stereotypes, bodies, or anything mean.',
  weird: 'A little absurd and unexpected, but still instantly understandable. Strange is good; confusing is not.',
  kids: 'Silly and clean enough for a 10-year-old. Nothing rude, scary, or grown-up. It should make a kid and their parent laugh.',
};

function buildGeneratorPrompt(topicLabel: string, tone: string): string {
  const toneLine = TONE_INSTRUCTIONS[tone] || TONE_INSTRUCTIONS.clean;
  return `You are a staff writer for a top late-night comedy show. Invent ONE brand-new, clean, one-sentence joke that would make an average adult actually laugh out loud.

Rules:
- Exactly one sentence, under 34 words. Output ONLY the joke. No emojis, no quotation marks, no labels, no explanation.
- No puns. No "why did", "what do you call", "knock knock", "I'm not saying", or "I told my [relative/boss/doctor]" setups. No classic or internet-famous jokes.
- Surprise the reader with a specific detail, an absurd image, or a sharp twist. It must feel fresh.
- Anyone should get it with zero special knowledge.
- Topic: ${topicLabel || 'everyday life'}.
- Tone: ${toneLine}

Calibration examples (do NOT reuse or copy their subjects; just match the tight, fresh shape):
- My last boss said I was the most organized person he'd ever fired.
- I asked the waiter for a table by the window. He said, "Sorry, all our tables are by the floor."

Think of a fresh angle, then output only the joke.`;
}

async function generateDraft(env: Env, topicLabel: string, tone: string): Promise<string> {
  const prompt = buildGeneratorPrompt(topicLabel, tone);
  const attempts: { model: string; inputs: Record<string, unknown> }[] = [
    {
      model: MODEL_GENERATOR,
      inputs: {
        messages: [{ role: 'user', content: prompt }],
        reasoning_effort: 'low',
        max_tokens: 260,
      },
    },
    {
      model: MODEL_GENERATOR_FALLBACK,
      inputs: {
        messages: [{ role: 'user', content: prompt }],
        reasoning_effort: 'low',
        max_tokens: 260,
      },
    },
  ];
  let lastError: unknown = null;
  for (const attempt of attempts) {
    try {
      const result = await runModel(env, attempt.model, attempt.inputs);
      if (result.content) {
        const extracted = extractJokeText(result.content);
        if (extracted) return extracted;
      }
    } catch (error) {
      lastError = error;
    }
  }
  if (lastError) throw lastError;
  return '';
}

function buildJudgePrompt(joke: string, tone: string): string {
  const audience =
    tone === 'kids'
      ? 'a typical 10-year-old (and their adults)'
      : 'an average adult';
  return `You are a blind joke judge. You know nothing about who wrote the joke and you never reward effort or good intentions. Score the joke from 0 to 10 on how likely ${audience} is to actually laugh out loud at it, not just smile or appreciate the wordplay. Weigh surprise, originality, clarity, and punch. Be tough: 9-10 only for jokes that genuinely make most people laugh out loud; 7-8 for a solid chuckle; 5-6 for a mild smile; 0-4 for weak, confusing, or familiar jokes. A pun alone is not a punchline. Reply with JSON only, no markdown: {"score": number, "note": "one short sentence, max 14 words"}. Joke: "${joke.replace(/"/g, '\\"')}"`;
}

async function judgeJoke(env: Env, joke: string, tone = 'clean'): Promise<JudgeResult> {
  const prompt = buildJudgePrompt(joke, tone);
  let result: { content: string };
  try {
    result = await runModel(env, MODEL_JUDGE, {
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.2,
      max_tokens: 160,
    });
  } catch (error) {
    throw error;
  }
  let raw = result.content
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim();
  let parsed: any = null;
  try {
    parsed = JSON.parse(raw);
  } catch {
    const objectMatch = raw.match(/\{[\s\S]*?\}/);
    if (objectMatch) {
      try {
        parsed = JSON.parse(objectMatch[0]);
      } catch {
        parsed = null;
      }
    }
  }
  let score: number | null = null;
  let note = '';
  if (parsed && typeof parsed.score !== 'undefined') {
    const candidate = Number(parsed.score);
    if (Number.isFinite(candidate)) score = candidate;
    if (typeof parsed.note === 'string') note = parsed.note;
  }
  if (score === null) {
    const scoreMatch = raw.match(/score\D{0,12}(\d+(?:\.\d+)?)/i) || raw.match(/\b(\d+(?:\.\d+)?)\s*\/\s*10\b/);
    if (scoreMatch) score = Number(scoreMatch[1]);
  }
  if (score === null || !Number.isFinite(score)) {
    throw new Error('The blind judge did not return a score.');
  }
  score = Math.round(clampNumber(score, 0, 10) * 10) / 10;
  note = cleanSingleLine(note).slice(0, 130) || 'The judge is keeping its notes to itself.';
  return { score, verdict: verdictForScore(score), note };
}

// ── categories, jokes, serialization ───────────────────────────

async function getCategoriesForJokes(env: Env, ids: number[]): Promise<Map<number, CategoryChip[]>> {
  const map = new Map<number, CategoryChip[]>();
  if (!ids.length) return map;
  const placeholders = ids.map(() => '?').join(',');
  const { results } = await env.DB.prepare(
    `SELECT jc.joke_id, c.slug, c.name, c.emoji, c.kind
     FROM joke_categories jc
     JOIN categories c ON c.slug = jc.category_slug
     WHERE jc.joke_id IN (${placeholders})
     ORDER BY CASE c.kind WHEN 'lab' THEN 0 WHEN 'topic' THEN 1 ELSE 2 END, c.slug`
  )
    .bind(...ids)
    .all<any>();
  for (const row of results || []) {
    const list = map.get(row.joke_id) || [];
    list.push({ slug: row.slug, name: row.name, emoji: row.emoji, kind: row.kind });
    map.set(row.joke_id, list);
  }
  return map;
}

function serializeJoke(row: JokeRow, chips: CategoryChip[]) {
  const primary = chips.filter((chip) => chip.kind !== 'vibe').slice(0, 3);
  const vibeChips = chips.filter((chip) => chip.kind === 'vibe').slice(0, 2);
  return {
    id: row.id,
    text: row.text,
    source: row.source,
    tone: row.tone,
    score: Number(row.judge_score || 0),
    verdict: row.judge_verdict || verdictForScore(Number(row.judge_score || 0)),
    note: row.judge_note || '',
    reactions: {
      laugh: row.laughs || 0,
      snort: row.snorts || 0,
      smirk: row.smirks || 0,
      dead: row.deads || 0,
    },
    shares: row.shares || 0,
    hot: Number(row.hot || 0),
    createdAt: row.created_at || '',
    categories: [...primary, ...vibeChips],
  };
}

async function hydrateJokes(env: Env, rows: JokeRow[]) {
  const ids = rows.map((row) => row.id);
  const cats = await getCategoriesForJokes(env, ids);
  return rows.map((row) => serializeJoke(row, cats.get(row.id) || []));
}

type FeedOptions = {
  where: string;
  params: unknown[];
  sort: string;
  limit: number;
  offset: number;
};

function orderSql(sort: string): string {
  switch (sort) {
    case 'fresh':
      return 'j.id DESC';
    case 'random':
      return 'RANDOM()';
    case 'top':
      return 'j.judge_score DESC, j.id DESC';
    case 'hot':
    default:
      return 'j.hot DESC, j.judge_score DESC, j.id DESC';
  }
}

async function runFeed(env: Env, opts: FeedOptions) {
  const whereSql = opts.where ? `WHERE ${opts.where}` : '';
  const limit = clampNumber(Math.floor(opts.limit) || 24, 1, 60);
  const offset = Math.max(0, Math.floor(opts.offset) || 0);
  const countStmt = env.DB.prepare(`SELECT COUNT(*) AS total FROM jokes j ${whereSql}`).bind(...opts.params);
  const rowsStmt = env.DB.prepare(
    `SELECT j.* FROM jokes j ${whereSql} ORDER BY ${orderSql(opts.sort)} LIMIT ? OFFSET ?`
  ).bind(...opts.params, limit, offset);
  const [countResult, rowsResult] = await env.DB.batch([countStmt, rowsStmt]);
  const total = Number((countResult.results?.[0] as any)?.total || 0);
  const rows = (rowsResult.results || []) as unknown as JokeRow[];
  const jokes = await hydrateJokes(env, rows);
  return { jokes, total, hasMore: offset + jokes.length < total, limit, offset };
}

function parseFeed(env: Env, url: URL) {
  const conditions: string[] = ['j.active = 1'];
  const params: unknown[] = [];
  const category = (url.searchParams.get('category') || '').trim().slice(0, 60);
  const q = (url.searchParams.get('q') || '').trim().slice(0, 120);
  const source = (url.searchParams.get('source') || '').trim().toLowerCase();
  const sort = (url.searchParams.get('sort') || 'hot').trim().toLowerCase();
  if (category) {
    conditions.push('j.id IN (SELECT joke_id FROM joke_categories WHERE category_slug = ?)');
    params.push(category);
  }
  if (source === 'lab' || source === 'handcrafted') {
    conditions.push('j.source = ?');
    params.push(source);
  }
  if (q) {
    const terms = q
      .toLowerCase()
      .split(/\s+/)
      .map((term) => term.replace(/[^a-z0-9]/g, ''))
      .filter(Boolean)
      .slice(0, 4);
    for (const term of terms) {
      const like = `%${term}%`;
      conditions.push(
        `(LOWER(j.text) LIKE ? OR j.id IN (SELECT jc2.joke_id FROM joke_categories jc2 JOIN categories c2 ON c2.slug = jc2.category_slug WHERE LOWER(c2.name) LIKE ? OR c2.slug LIKE ?))`
      );
      params.push(like, like, `%${term}%`);
    }
  }
  const options: FeedOptions = {
    where: conditions.join(' AND '),
    params,
    sort: ['hot', 'fresh', 'random', 'top'].includes(sort) ? sort : 'hot',
    limit: Number(url.searchParams.get('limit') || 24),
    offset: Number(url.searchParams.get('offset') || 0),
  };
  return { options, q, category, source };
}

// ── lab topic recognition ─────────────────────────────────────

const TOPIC_HINTS: Record<string, string[]> = {
  work: ['work', 'job', 'office', 'employe', 'boss', 'meeting', 'coworker', 'email', 'resume', 'interview', 'promotion', 'salary', 'commute'],
  meetings: ['meeting', 'zoom', 'agenda', 'conference', 'call', 'presentation'],
  bosses: ['boss', 'manager', 'supervisor'],
  emails: ['email', 'inbox', 'reply', 'cc', 'attachment'],
  job_interviews: ['interview', 'hiring', 'resume', 'linkedin'],
  money: ['money', 'rich', 'broke', 'dollar', 'cash', 'wallet', 'bank', 'bill', 'paycheck', 'budget', 'rent'],
  taxes: ['tax', 'irs', 'receipt', 'deduction'],
  shopping: ['shopping', 'store', 'cart', 'buy', 'bought', 'purchase', 'sale', 'mall', 'checkout'],
  school: ['school', 'class', 'student', 'principal', 'teacher', 'grade', 'bell'],
  homework: ['homework', 'assignment', 'essay', 'worksheet'],
  teachers: ['teacher', 'professor', 'tutor'],
  exams: ['exam', 'test', 'quiz', 'grade', 'study'],
  college: ['college', 'dorm', 'campus', 'degree', 'major', 'graduate'],
  kids: ['kid', 'child', 'son', 'daughter', 'toddler', 'baby', 'teenager'],
  parenting: ['parent', 'mom', 'dad', 'mother', 'father', 'bedtime', 'grounded'],
  siblings: ['brother', 'sister', 'sibling'],
  childhood: ['child', 'kid', 'grew up', 'playground', 'cartoon'],
  recess: ['recess', 'playground', 'swing', 'monkey bars'],
  dating: ['date', 'dating', 'crush', 'tinder', 'romance', 'romantic', 'ex'],
  marriage: ['wife', 'husband', 'married', 'marriage', 'spouse', 'anniversary', 'divorce'],
  crushes: ['crush', 'blush', 'butterflies', 'prom'],
  breakups: ['breakup', 'broke up', 'ex ', 'dumped', 'single'],
  weddings: ['wedding', 'bride', 'groom', 'bouquet', 'reception', 'vows'],
  friendship: ['friend', 'bestie', 'friendship', 'buddy'],
  neighbors: ['neighbor', 'fence', 'next door', 'mailman', 'lawn'],
  roommates: ['roommate', 'apartment', 'rent', 'chores', 'dishes', 'sink'],
  family: ['family', 'mom', 'dad', 'mother', 'father', 'aunt', 'uncle', 'cousin', 'grandma', 'grandpa', 'brother', 'sister'],
  small_talk: ['small talk', 'how are you', 'what\'s new', 'weather', 'conversation', 'chat'],
  coffee: ['coffee', 'espresso', 'latte', 'caffeine', 'barista', 'mug', 'alarm clock'],
  tea: ['tea', 'kettle', 'teabag', 'chamomile'],
  pizza: ['pizza', 'pepperoni', 'slice', 'crust'],
  tacos: ['taco', 'salsa', 'tortilla', 'burrito'],
  snacks: ['snack', 'chip', 'chips', 'popcorn', 'cookie', 'pretzel', 'candy'],
  breakfast: ['breakfast', 'pancake', 'cereal', 'toast', 'egg', 'waffle', 'bacon'],
  cooking: ['cook', 'cooking', 'recipe', 'kitchen', 'oven', 'stove', 'pan', 'bake', 'smoke alarm'],
  groceries: ['grocery', 'groceries', 'supermarket', 'aisle', 'reusable bag'],
  diets: ['diet', 'calorie', 'salad', 'healthy', 'weight', 'carb', 'vegan', 'vegetarian'],
  desserts: ['cake', 'cookie', 'dessert', 'ice cream', 'pie', 'chocolate', 'brownie'],
  dogs: ['dog', 'puppy', 'bark', 'leash', 'labrador', 'poodle', 'vet'],
  cats: ['cat', 'kitten', 'meow', 'litter', 'purr'],
  pets: ['pet', 'fish', 'hamster', 'goldfish', 'parrot', 'vet'],
  laundry: ['laundry', 'washing machine', 'dryer', 'fold', 'detergent'],
  socks: ['sock', 'socks', 'dryer'],
  cleaning: ['clean', 'vacuum', 'mop', 'dust', 'broom', 'mess', 'chore'],
  sleep: ['sleep', 'bed', 'tired', 'insomnia', 'pillow', 'blanket', 'bedtime'],
  mornings: ['morning', 'sunrise', 'alarm', 'wake up', 'woke up', 'snooze'],
  naps: ['nap', 'snooze', 'couch', 'blanket'],
  furniture: ['sofa', 'couch', 'chair', 'table', 'shelf', 'furniture', 'assembly', 'ikea'],
  phones: ['phone', 'battery', 'charger', 'text', 'smartphone', 'screen', 'notification'],
  wifi: ['wifi', 'wi-fi', 'router', 'internet', 'password', 'signal', 'connection'],
  social_media: ['social media', 'post', 'profile', 'follower', 'selfie', 'scroll', 'like', 'instagram', 'tiktok'],
  ai: ['ai', 'chatbot', 'robot', 'algorithm', 'chatgpt', 'artificial intelligence', 'prompt'],
  robots: ['robot', 'vacuum', 'android', 'machine', 'automatic'],
  gaming: ['game', 'gaming', 'controller', 'console', 'level', 'boss fight', 'player', 'xbox'],
  streaming: ['stream', 'series', 'episode', 'show', 'movie', 'binge', 'season', 'remote'],
  passwords: ['password', 'login', 'username', 'account', 'forgot', 'security question'],
  group_chats: ['group chat', 'text thread', 'group text', 'meme', 'reply all'],
  online_shopping: ['online', 'shipping', 'package', 'delivery', 'cart', 'order', 'tracking'],
  travel: ['travel', 'trip', 'vacation', 'airport', 'hotel', 'suitcase', 'passport', 'tourist'],
  traffic: ['traffic', 'highway', 'jam', 'honk', 'commute', 'road', 'rush hour'],
  driving: ['drive', 'driving', 'car', 'gps', 'parking', 'parallel park', 'speed', 'lane'],
  flying: ['flight', 'plane', 'airline', 'airport', 'seat', 'pilot', 'luggage', 'security'],
  hotels: ['hotel', 'front desk', 'room service', 'clerk', 'checkout', 'minibar', 'towel'],
  restaurants: ['restaurant', 'waiter', 'waitress', 'menu', 'table', 'chef', 'tip', 'order'],
  waiting_rooms: ['waiting room', 'waiting', 'doctor\'s office', 'magazine', 'receptionist', 'appointment'],
  elevators: ['elevator', 'escalator', 'floor', 'doors', 'stairs'],
  weather: ['weather', 'rain', 'umbrella', 'forecast', 'sunny', 'cloudy', 'snow', 'storm'],
  public_transit: ['bus', 'subway', 'train', 'transit', 'station', 'platform', 'ticket'],
  aging: ['old', 'age', 'birthday', 'gray', 'retire', 'knee', 'back', 'grandpa', 'grandma'],
  fitness: ['fitness', 'workout', 'exercise', 'push-up', 'pushup', 'steps', 'gym', 'run'],
  gym: ['gym', 'treadmill', 'weights', 'membership', 'locker', 'trainer'],
  doctors: ['doctor', 'clinic', 'hospital', 'nurse', 'prescription', 'appointment', 'blood pressure'],
  dentists: ['dentist', 'floss', 'tooth', 'teeth', 'cavity', 'dental'],
  therapy: ['therapist', 'therapy', 'counselor', 'feelings', 'anxiety', 'session'],
  memory: ['forgot', 'forget', 'memory', 'remember', 'keys', 'where i put'],
  birthdays: ['birthday', 'candles', 'party', 'gift', 'surprise', 'wish'],
  haircuts: ['haircut', 'barber', 'salon', 'hairdresser', 'bangs', 'fringe'],
  fashion: ['fashion', 'clothes', 'shirt', 'pants', 'outfit', 'closet', 'wear', 'shoes', 'vintage'],
  movies: ['movie', 'film', 'cinema', 'trailer', 'credits', 'popcorn', 'actor'],
  music: ['song', 'music', 'sing', 'singer', 'radio', 'playlist', 'headphones', 'concert'],
  books: ['book', 'read', 'reading', 'library', 'novel', 'chapter', 'author', 'bookshelf'],
  art: ['art', 'painting', 'museum', 'canvas', 'draw', 'drawing', 'sculpture', 'artist'],
  sports: ['sport', 'soccer', 'football', 'basketball', 'baseball', 'score', 'team', 'coach', 'athlete'],
  holidays: ['holiday', 'christmas', 'thanksgiving', 'card', 'lights', 'new year', 'festive', 'gift'],
  summer: ['summer', 'beach', 'pool', 'hot', 'sunburn', 'ice cream', 'air conditioning'],
  weekends: ['weekend', 'saturday', 'sunday', 'friday', 'couch', 'sleep in'],
  board_games: ['monopoly', 'board game', 'chess', 'dice', 'card game', 'scrabble', 'puzzle'],
  podcasts: ['podcast', 'episode', 'host', 'listen', 'microphone', 'radio'],
  animals: ['animal', 'squirrel', 'duck', 'bird', 'bear', 'frog', 'snake', 'monkey', 'zoo'],
  dinosaurs: ['dinosaur', 't-rex', 'trex', 'raptor', 'fossil', 'jurassic', 'dino'],
  aliens: ['alien', 'ufo', 'spaceship', 'mars', 'galaxy', 'planet', 'extraterrestrial'],
  ghosts: ['ghost', 'haunted', 'spirit', 'poltergeist', 'seance', 'haunt'],
  superheroes: ['superhero', 'superman', 'batman', 'spider-man', 'spiderman', 'cape', 'superpower', 'hero'],
  villains: ['villain', 'evil', 'mastermind', 'lair', 'take over the world', 'nemesis'],
  time_travel: ['time machine', 'time travel', 'time traveler', 'past', 'future', 'yesterday', 'clock'],
  magic: ['magician', 'magic', 'wand', 'card trick', 'rabbit', 'hat', 'disappear', 'spell'],
  zombies: ['zombie', 'undead', 'apocalypse', 'brains', 'survivor', 'bite'],
  dragons: ['dragon', 'fire', 'scales', 'knight', 'castle', 'breathe', 'wing'],
};

const TOPIC_SLUG_ALIASES: Record<string, string> = {
  'job-interviews': 'job_interviews',
  'side-hustles': 'side_hustles',
  'small-talk': 'small_talk',
  'social-media': 'social_media',
  'group-chats': 'group_chats',
  'online-shopping': 'online_shopping',
  'public-transit': 'public_transit',
  'waiting-rooms': 'waiting_rooms',
  'board-games': 'board_games',
  'time-travel': 'time_travel',
};

function computeLabMappings(text: string, tone: string, topicSlug: string): string[] {
  const lower = ` ${text.toLowerCase()} `;
  const matchedTopics = new Set<string>();
  if (topicSlug) matchedTopics.add(topicSlug);
  for (const [slug, hints] of Object.entries(TOPIC_HINTS)) {
    const realSlug = slug.replace(/_/g, '-');
    if (matchedTopics.size >= 3) break;
    if (topicSlug && realSlug === topicSlug) continue;
    if (hints.some((hint) => lower.includes(hint))) {
      matchedTopics.add(realSlug);
    }
  }
  const vibes = new Set<string>(['clean']);
  if (text.length <= 78) vibes.add('short');
  if (tone === 'kids') {
    vibes.add('kids');
    vibes.add('wholesome');
  } else if (tone === 'weird') {
    vibes.add('weird');
    vibes.add('absurd');
  }
  const mapping = new Set<string>(['fresh-lab']);
  for (const topic of matchedTopics) {
    mapping.add(topic);
    for (const vibe of vibes) mapping.add(`${topic}-${vibe}`);
  }
  return [...mapping];
}

async function createLabJoke(
  env: Env,
  text: string,
  tone: string,
  topicSlug: string,
  judged: JudgeResult
): Promise<JokeRow> {
  const norm = normalizeJoke(text);
  const inserted = await env.DB.prepare(
    `INSERT INTO jokes (text, norm, source, tone, judge_score, judge_verdict, judge_note, hot, active)
     VALUES (?, ?, 'lab', ?, ?, ?, ?, ?, 1)`
  )
    .bind(text, norm, tone, judged.score, judged.verdict, judged.note, judged.score)
    .run();
  const id = Number(inserted.meta?.last_row_id || 0);
  if (!id) throw new Error('Could not save the fresh joke.');
  const mapping = computeLabMappings(text, tone, topicSlug);
  if (mapping.length) {
    await env.DB.batch(
      mapping.map((slug) =>
        env.DB.prepare('INSERT OR IGNORE INTO joke_categories (joke_id, category_slug) VALUES (?, ?)').bind(id, slug)
      )
    );
  }
  const row = (await env.DB.prepare('SELECT * FROM jokes WHERE id = ?').bind(id).first<JokeRow>()) as JokeRow;
  return row;
}

// ── request handlers ───────────────────────────────────────────

async function handleMeta(env: Env): Promise<Response> {
  const [jokeResult, catResult, activeCatResult] = await env.DB.batch([
    env.DB.prepare(
      `SELECT COUNT(*) AS jokes,
              COALESCE(SUM(CASE WHEN source = 'lab' THEN 1 ELSE 0 END), 0) AS labJokes,
              COALESCE(SUM(CASE WHEN source = 'handcrafted' THEN 1 ELSE 0 END), 0) AS handcraftedJokes,
              COALESCE(ROUND(AVG(CASE WHEN judge_score > 0 THEN judge_score END), 1), 0) AS avgScore,
              COALESCE(SUM(laughs + snorts + smirks + deads), 0) AS reactions,
              COALESCE(SUM(laughs), 0) AS laughs,
              COALESCE(SUM(snorts), 0) AS snorts,
              COALESCE(SUM(shares), 0) AS shares
       FROM jokes WHERE active = 1`
    ),
    env.DB.prepare('SELECT COUNT(*) AS categories FROM categories'),
    env.DB.prepare(
      'SELECT COUNT(DISTINCT jc.category_slug) AS activeCategories FROM joke_categories jc JOIN jokes j ON j.id = jc.joke_id WHERE j.active = 1'
    ),
  ]);
  const j = (jokeResult.results?.[0] as any) || {};
  const c = (catResult.results?.[0] as any) || {};
  const a = (activeCatResult.results?.[0] as any) || {};
  return json({
    jokes: Number(j.jokes || 0),
    labJokes: Number(j.labJokes || 0),
    handcraftedJokes: Number(j.handcraftedJokes || 0),
    avgScore: Number(j.avgScore || 0),
    reactions: Number(j.reactions || 0),
    laughs: Number(j.laughs || 0),
    snorts: Number(j.snorts || 0),
    shares: Number(j.shares || 0),
    categories: Number(c.categories || 0),
    activeCategories: Number(a.activeCategories || 0),
  });
}

async function handleCategories(env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(
    `SELECT c.slug, c.name, c.emoji, c.universe, c.universe_slug, c.kind, c.topic, c.vibe, c.description,
            COALESCE(cnt.n, 0) AS count
     FROM categories c
     LEFT JOIN (
       SELECT jc.category_slug, COUNT(*) AS n
       FROM joke_categories jc
       JOIN jokes j ON j.id = jc.joke_id AND j.active = 1
       GROUP BY jc.category_slug
     ) cnt ON cnt.category_slug = c.slug
     ORDER BY count DESC, CASE c.kind WHEN 'lab' THEN 0 WHEN 'topic' THEN 1 ELSE 2 END, c.name`
  ).all<any>();
  const categories = (results || []).map((row: any) => ({
    slug: row.slug,
    name: row.name,
    emoji: row.emoji,
    universe: row.universe,
    universeSlug: row.universe_slug,
    kind: row.kind,
    topic: row.topic,
    vibe: row.vibe,
    description: row.description,
    count: Number(row.count || 0),
  }));
  return json({ categories });
}

async function handleFeed(env: Env, url: URL): Promise<Response> {
  const { options } = parseFeed(env, url);
  const data = await runFeed(env, options);
  return json(data);
}

async function handleJoke(env: Env, id: number): Promise<Response> {
  const row = await env.DB.prepare('SELECT * FROM jokes WHERE id = ? AND active = 1').bind(id).first<JokeRow>();
  if (!row) return json({ error: 'That joke has left the volcano.' }, { status: 404 });
  const cats = await getCategoriesForJokes(env, [id]);
  return json({ joke: serializeJoke(row, cats.get(id) || []) });
}

async function handleReact(env: Env, request: Request): Promise<Response> {
  const body = (await request.json().catch(() => null)) as any;
  const id = Number(body?.id);
  const type = String(body?.type || '').toLowerCase();
  const map: Record<string, { col: string; weight: number; label: string }> = {
    laugh: { col: 'laughs', weight: 0.35, label: 'laugh' },
    snort: { col: 'snorts', weight: 0.55, label: 'snort' },
    smirk: { col: 'smirks', weight: 0.25, label: 'smirk' },
    dead: { col: 'deads', weight: 0.55, label: 'dead' },
    share: { col: 'shares', weight: 0.15, label: 'share' },
  };
  const target = map[type];
  if (!Number.isInteger(id) || id <= 0 || !target) {
    return json({ error: 'Unknown reaction.' }, { status: 400 });
  }
  const result = await env.DB.prepare(
    `UPDATE jokes SET ${target.col} = ${target.col} + 1, hot = hot + ? WHERE id = ? AND active = 1`
  )
    .bind(target.weight, id)
    .run();
  if (!result.meta || result.meta.changes === 0) {
    return json({ error: 'That joke has left the volcano.' }, { status: 404 });
  }
  const row = await env.DB.prepare(
    'SELECT id, laughs, snorts, smirks, deads, shares, hot FROM jokes WHERE id = ?'
  )
    .bind(id)
    .first<any>();
  return json({
    id,
    reactions: {
      laugh: row.laughs || 0,
      snort: row.snorts || 0,
      smirk: row.smirks || 0,
      dead: row.deads || 0,
    },
    shares: row.shares || 0,
    hot: Number(row.hot || 0),
  });
}

async function handleJudge(env: Env, request: Request): Promise<Response> {
  const body = (await request.json().catch(() => null)) as any;
  const raw = typeof body?.joke === 'string' ? body.joke : '';
  const text = cleanSingleLine(raw.replace(/\s+/g, ' '));
  if (text.length < 8) {
    return json({ error: 'Give the judge a full joke to work with.' }, { status: 400 });
  }
  if (text.length > 360) {
    return json({ error: 'Keep it under 360 characters. The judge has a short attention span.' }, { status: 400 });
  }
  const judged = await judgeJoke(env, text, 'clean');
  return json({
    joke: text,
    ...judged,
    label: judged.verdict === 'killer' ? 'Certified killer' : judged.verdict === 'solid' ? 'Solid snort' : judged.verdict === 'mild' ? 'Mild smirk' : 'Tough crowd',
  });
}

async function handleLab(env: Env, request: Request): Promise<Response> {
  const body = (await request.json().catch(() => ({}))) as any;
  const tone = ['clean', 'weird', 'kids'].includes(body?.tone) ? String(body.tone) : 'clean';
  let topicSlug = typeof body?.topicSlug === 'string' ? body.topicSlug.trim().toLowerCase() : '';
  let topicName = '';
  if (topicSlug) {
    const row = await env.DB.prepare("SELECT name FROM categories WHERE slug = ? AND kind = 'topic'")
      .bind(topicSlug)
      .first<any>();
    if (row?.name) topicName = row.name;
    else topicSlug = '';
  }
  const customTopic = sanitizeTopic(body?.topic);
  const topicLabel = topicName || customTopic || 'everyday life';
  const tried: { score: number; verdict: string }[] = [];
  let bestScore = 0;

  for (let attempt = 1; attempt <= LAB_MAX_ATTEMPTS; attempt++) {
    const draft = await generateDraft(env, topicLabel, tone);
    const text = extractJokeText(draft);
    if (!isValidLabJoke(text)) {
      continue;
    }
    const norm = normalizeJoke(text);
    const existing = await env.DB.prepare('SELECT id FROM jokes WHERE norm = ?').bind(norm).first();
    if (existing) continue;
    const judged = await judgeJoke(env, text, tone);
    tried.push({ score: judged.score, verdict: judged.verdict });
    bestScore = Math.max(bestScore, judged.score);
    if (judged.score >= LAB_PASS_SCORE) {
      const row = await createLabJoke(env, text, tone, topicSlug, judged);
      const cats = await getCategoriesForJokes(env, [row.id]);
      return json({
        accepted: true,
        attempts: attempt,
        joke: serializeJoke(row, cats.get(row.id) || []),
        judge: judged,
        tried,
      });
    }
  }
  return json({
    accepted: false,
    attempts: tried.length,
    bestScore,
    tried,
    message: `The blind judge rejected all ${tried.length || LAB_MAX_ATTEMPTS} drafts. The volcano is sulking. Change the topic or tone and try again.`,
  });
}

async function handleApi(request: Request, env: Env, url: URL): Promise<Response> {
  const method = request.method.toUpperCase();
  if (method === 'OPTIONS') return new Response(null, { status: 204 });
  const path = url.pathname.replace(/\/+$/, '') || '/api';

  try {
    if (method === 'GET' && path === '/api/health') return json({ ok: true, name: 'LOLCANO' });
    if (method === 'GET' && path === '/api/meta') return await handleMeta(env);
    if (method === 'GET' && path === '/api/categories') return await handleCategories(env);
    if (method === 'GET' && path === '/api/feed') return await handleFeed(env, url);
    const jokeMatch = path.match(/^\/api\/joke\/(\d+)$/);
    if (method === 'GET' && jokeMatch) return await handleJoke(env, Number(jokeMatch[1]));
    if (method === 'POST' && path === '/api/react') return await handleReact(env, request);
    if (method === 'POST' && path === '/api/share') return await handleReact(env, request);
    if (method === 'POST' && path === '/api/judge') return await handleJudge(env, request);
    if (method === 'POST' && path === '/api/lab') return await handleLab(env, request);
    return json({ error: 'Not found.' }, { status: 404 });
  } catch (error: any) {
    console.error('LOLCANO API error', path, error?.stack || error);
    const isAiRoute = path === '/api/judge' || path === '/api/lab';
    return json(
      {
        error: isAiRoute
          ? 'The joke lab is catching its breath. Give it a moment and try again.'
          : 'Something went wrong in the volcano. Try again in a moment.',
      },
      { status: isAiRoute ? 503 : 500 }
    );
  }
}

// ── share previews for /j/:id ──────────────────────────────────

async function handleJokePage(request: Request, env: Env, url: URL): Promise<Response> {
  const id = Number(url.pathname.split('/').filter(Boolean)[1] || 0);
  const indexRequest = new Request(new URL('/', url).toString(), { headers: request.headers });
  const indexResponse = await env.ASSETS.fetch(indexRequest);
  const contentType = indexResponse.headers.get('content-type') || 'text/html; charset=utf-8';
  let html = await indexResponse.text();
  if (Number.isInteger(id) && id > 0) {
    try {
      const row = await env.DB.prepare('SELECT text FROM jokes WHERE id = ? AND active = 1').bind(id).first<any>();
      if (row?.text) {
        const text = String(row.text);
        const title = escapeHtml(`${text} | LOLCANO`);
        const desc = escapeHtml(`"${text}" — one of the one-line jokes on LOLCANO, the internet's laugh volcano.`);
        const permalink = escapeHtml(`${env.SITE_URL || DEFAULT_SITE_URL}/j/${id}`);
        html = html
          .replace(/<title>[\s\S]*?<\/title>/, `<title>${title}</title>`)
          .replace(/<meta name="description" content="[^"]*"\s*\/?>/, `<meta name="description" content="${desc}">`)
          .replace(/<meta property="og:title" content="[^"]*"\s*\/?>/, `<meta property="og:title" content="${title}">`)
          .replace(/<meta property="og:description" content="[^"]*"\s*\/?>/, `<meta property="og:description" content="${desc}">`)
          .replace(/<meta property="og:url" content="[^"]*"\s*\/?>/, `<meta property="og:url" content="${permalink}">`)
          .replace(/<meta name="twitter:title" content="[^"]*"\s*\/?>/, `<meta name="twitter:title" content="${title}">`)
          .replace(/<meta name="twitter:description" content="[^"]*"\s*\/?>/, `<meta name="twitter:description" content="${desc}">`);
      }
    } catch (error) {
      console.error('LOLCANO share preview error', error);
    }
  }
  return new Response(html, {
    status: indexResponse.status === 404 ? 200 : indexResponse.status,
    headers: {
      'content-type': contentType,
      'cache-control': 'public, max-age=60',
    },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      return handleApi(request, env, url);
    }
    if (url.pathname.startsWith('/j/')) {
      return handleJokePage(request, env, url);
    }
    return env.ASSETS.fetch(request);
  },
};
