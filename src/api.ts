export type CategoryChip = {
  slug: string;
  name: string;
  emoji: string;
  kind: string;
};

export type Joke = {
  id: number;
  text: string;
  source: string;
  tone: string;
  score: number;
  verdict: string;
  note: string;
  reactions: {
    laugh: number;
    snort: number;
    smirk: number;
    dead: number;
  };
  shares: number;
  hot: number;
  createdAt: string;
  categories: CategoryChip[];
};

export type Category = {
  slug: string;
  name: string;
  emoji: string;
  universe: string;
  universeSlug: string;
  kind: 'topic' | 'vibe' | 'lab';
  topic: string;
  vibe: string;
  description: string;
  count: number;
};

export type FeedResponse = {
  jokes: Joke[];
  total: number;
  hasMore: boolean;
  limit: number;
  offset: number;
};

export type Meta = {
  jokes: number;
  labJokes: number;
  handcraftedJokes: number;
  avgScore: number;
  reactions: number;
  laughs: number;
  snorts: number;
  shares: number;
  categories: number;
  activeCategories: number;
};

export type JudgeResult = {
  score: number;
  verdict: 'dead' | 'mild' | 'solid' | 'killer' | string;
  note: string;
};

export type JudgeResponse = JudgeResult & {
  joke: string;
  label?: string;
};

export type LabResponse = {
  accepted: boolean;
  attempts: number;
  joke?: Joke;
  judge?: JudgeResult;
  tried?: { score: number; verdict: string }[];
  bestScore?: number;
  message?: string;
};

export type FeedParams = {
  category?: string;
  q?: string;
  sort?: 'hot' | 'fresh' | 'random' | 'top';
  source?: 'lab' | 'handcrafted';
  limit?: number;
  offset?: number;
};

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function readError(response: Response): Promise<string> {
  try {
    const data = await response.json();
    if (data && typeof data.error === 'string') return data.error;
  } catch {
    // ignore
  }
  return 'The volcano is acting up. Try again in a moment.';
}

export async function apiGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      signal,
      headers: { Accept: 'application/json' },
    });
  } catch (error: any) {
    if (error?.name === 'AbortError') throw error;
    throw new ApiError('Could not reach LOLCANO. Check your connection and try again.', 0);
  }
  if (!response.ok) {
    throw new ApiError(await readError(response), response.status);
  }
  return (await response.json()) as T;
}

export async function apiPost<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    });
  } catch (error: any) {
    if (error?.name === 'AbortError') throw error;
    throw new ApiError('Could not reach LOLCANO. Check your connection and try again.', 0);
  }
  if (!response.ok) {
    throw new ApiError(await readError(response), response.status);
  }
  return (await response.json()) as T;
}

export function feedUrl(params: FeedParams): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value));
    }
  }
  const query = search.toString();
  return `/api/feed${query ? `?${query}` : ''}`;
}

export function formatCount(value: number): string {
  return new Intl.NumberFormat('en-US').format(value);
}

export function reactionTotal(joke: Joke): number {
  return joke.reactions.laugh + joke.reactions.snort + joke.reactions.smirk + joke.reactions.dead;
}

export const REACTION_META = [
  { type: 'laugh', emoji: '😂', label: 'LOL', key: 'laugh' },
  { type: 'snort', emoji: '🤣', label: 'Snort', key: 'snort' },
  { type: 'smirk', emoji: '😏', label: 'Smirk', key: 'smirk' },
  { type: 'dead', emoji: '💀', label: 'I’m dead', key: 'dead' },
] as const;

export type ReactionType = (typeof REACTION_META)[number]['type'];
