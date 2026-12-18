import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  REACTION_META,
  apiGet,
  apiPost,
  feedUrl,
  formatCount,
  type FeedParams,
  type FeedResponse,
  type Joke,
  type ReactionType,
} from '../api';
import { useLaugh } from '../laugh';
import { Link } from '../router';

export type JokeStageFeedHandle = {
  playJoke: (joke: Joke) => void;
  playId: (id: number) => Promise<void>;
  next: () => Promise<void>;
};

type Props = {
  feedParams: FeedParams;
  initialJokeId?: number | null;
  emptyTitle?: string;
  emptyBody?: string;
  emptyAction?: ReactNode;
  compact?: boolean;
  totalLabel?: string;
  onCurrentChange?: (joke: Joke | null) => void;
};

const INITIAL_LIMIT = 24;
const REACTED_KEY = 'lolcano-reacted-v1';

function loadReacted(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(REACTED_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function hasAnyReaction(jokeId: number, reacted: Record<string, boolean>): boolean {
  return REACTION_META.some((meta) => Boolean(reacted[`${jokeId}:${meta.type}`]));
}

export const JokeStageFeed = forwardRef<JokeStageFeedHandle, Props>(function JokeStageFeed(
  { feedParams, initialJokeId, emptyTitle, emptyBody, emptyAction, compact = false, totalLabel = 'in the live feed', onCurrentChange },
  ref
) {
  const { addReaction, breakStreak } = useLaugh();
  const feedKey = [feedParams.category || '', feedParams.q || '', feedParams.sort || 'hot', feedParams.source || ''].join('|');
  const [pool, setPool] = useState<Joke[]>([]);
  const [cursor, setCursor] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reactionError, setReactionError] = useState<string | null>(null);
  const [reacted, setReacted] = useState<Record<string, boolean>>(() => loadReacted());
  const [reactedThisJoke, setReactedThisJoke] = useState(false);
  const [bursts, setBursts] = useState<{ id: number; emoji: string; idx: number }[]>([]);
  const [copied, setCopied] = useState<'copy' | 'share' | null>(null);

  const poolRef = useRef<Joke[]>([]);
  const cursorRef = useRef(0);
  const hasMoreRef = useRef(true);
  const loadedBaseRef = useRef(0);
  const morePromiseRef = useRef<Promise<boolean> | null>(null);
  const advancingRef = useRef(false);
  const burstIdRef = useRef(0);
  const onCurrentChangeRef = useRef(onCurrentChange);
  onCurrentChangeRef.current = onCurrentChange;

  const current = pool[cursor] || null;
  const currentId = current?.id ?? null;

  useEffect(() => {
    try {
      localStorage.setItem(REACTED_KEY, JSON.stringify(reacted));
    } catch {
      // Ignore storage failures; reactions still work for this visit.
    }
  }, [reacted]);

  useEffect(() => {
    onCurrentChangeRef.current?.(current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentId]);

  function commitPool(nextPool: Joke[], nextCursor?: number) {
    poolRef.current = nextPool;
    setPool(nextPool);
    if (typeof nextCursor === 'number') {
      cursorRef.current = nextCursor;
      setCursor(nextCursor);
    }
  }

  // Load the initial deck whenever the feed (category, search, sort) or permalink changes.
  useEffect(() => {
    const controller = new AbortController();
    let alive = true;
    setLoading(true);
    setError(null);
    setLoadError(null);
    setReactionError(null);
    hasMoreRef.current = true;
    loadedBaseRef.current = 0;
    morePromiseRef.current = null;

    const baseParams: FeedParams = {
      category: feedParams.category,
      q: feedParams.q,
      sort: feedParams.sort || 'hot',
      source: feedParams.source,
      limit: INITIAL_LIMIT,
      offset: 0,
    };

    (async () => {
      try {
        const [feed, linked] = await Promise.all([
          apiGet<FeedResponse>(feedUrl(baseParams), controller.signal),
          initialJokeId
            ? apiGet<{ joke: Joke }>(`/api/joke/${initialJokeId}`, controller.signal).catch(() => null)
            : Promise.resolve(null),
        ]);
        if (!alive) return;
        let nextPool = feed.jokes;
        if (linked?.joke) {
          nextPool = [linked.joke, ...feed.jokes.filter((joke) => joke.id !== linked.joke.id)];
        }
        loadedBaseRef.current = feed.jokes.length;
        hasMoreRef.current = feed.hasMore;
        commitPool(nextPool, 0);
        setTotal(feed.total);
        setReactedThisJoke(false);
      } catch (err: any) {
        if (err?.name === 'AbortError' || !alive) return;
        setError(err?.message || 'The volcano is quiet right now. Try again in a moment.');
        commitPool([], 0);
        setTotal(0);
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
      controller.abort();
    };
    // The primitives in feedKey are the actual dependencies; feedParams is rebuilt each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feedKey, initialJokeId]);

  async function loadMore(): Promise<boolean> {
    if (morePromiseRef.current) return morePromiseRef.current;
    const p = (async () => {
      setLoadingMore(true);
      setLoadError(null);
      try {
        let incoming: Joke[] = [];
        let nextHasMore = false;
        if (hasMoreRef.current) {
          const data = await apiGet<FeedResponse>(
            feedUrl({
              category: feedParams.category,
              q: feedParams.q,
              sort: feedParams.sort || 'hot',
              source: feedParams.source,
              limit: INITIAL_LIMIT,
              offset: loadedBaseRef.current,
            })
          );
          loadedBaseRef.current += data.jokes.length;
          incoming = data.jokes;
          nextHasMore = data.hasMore;
          setTotal(data.total);
        } else {
          const data = await apiGet<FeedResponse>(
            feedUrl({
              category: feedParams.category,
              q: feedParams.q,
              sort: 'random',
              source: feedParams.source,
              limit: INITIAL_LIMIT,
              offset: 0,
            })
          );
          incoming = data.jokes;
        }
        hasMoreRef.current = nextHasMore;
        const existing = new Set(poolRef.current.map((joke) => joke.id));
        const unique = incoming.filter((joke) => !existing.has(joke.id));
        if (unique.length > 0) {
          commitPool([...poolRef.current, ...unique]);
          return true;
        }
        return false;
      } catch (err: any) {
        setLoadError(err?.message || 'Could not load more jokes.');
        return false;
      } finally {
        setLoadingMore(false);
      }
    })();
    morePromiseRef.current = p;
    try {
      return await p;
    } finally {
      morePromiseRef.current = null;
    }
  }

  // Prefetch the next batch while the reader is still laughing at the current one.
  useEffect(() => {
    if (!loading && hasMoreRef.current && pool.length > 0 && cursor >= pool.length - 5 && !morePromiseRef.current) {
      void loadMore();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cursor, pool.length, loading]);

  async function goNext() {
    if (advancingRef.current || poolRef.current.length === 0) return;
    advancingRef.current = true;
    try {
      const currentJoke = poolRef.current[cursorRef.current];
      if (currentJoke && !hasAnyReaction(currentJoke.id, reacted) && !reactedThisJoke) {
        breakStreak();
      }
      setReactedThisJoke(false);
      setReactionError(null);
      if (cursorRef.current + 1 < poolRef.current.length) {
        const nextCursor = cursorRef.current + 1;
        cursorRef.current = nextCursor;
        setCursor(nextCursor);
        return;
      }
      const grew = await loadMore();
      if (grew) {
        const nextCursor = cursorRef.current + 1;
        cursorRef.current = nextCursor;
        setCursor(nextCursor);
      } else {
        cursorRef.current = 0;
        setCursor(0);
      }
    } finally {
      advancingRef.current = false;
    }
  }

  function playJoke(joke: Joke) {
    const rest = poolRef.current.filter((item) => item.id !== joke.id);
    commitPool([joke, ...rest], 0);
    setReactedThisJoke(false);
    setReactionError(null);
    setError(null);
  }

  async function playId(id: number) {
    try {
      const data = await apiGet<{ joke: Joke }>(`/api/joke/${id}`);
      playJoke(data.joke);
    } catch (err: any) {
      setLoadError(err?.message || 'That joke is not here anymore.');
    }
  }

  useImperativeHandle(ref, () => ({ playJoke, playId, next: goNext }));

  async function handleReact(type: ReactionType) {
    const joke = poolRef.current[cursorRef.current];
    if (!joke) return;
    const key = `${joke.id}:${type}`;
    if (reacted[key]) return;
    setReacted((prev) => ({ ...prev, [key]: true }));
    setReactionError(null);
    commitPool(
      poolRef.current.map((item) =>
        item.id === joke.id
          ? { ...item, reactions: { ...item.reactions, [type]: item.reactions[type] + 1 } }
          : item
      )
    );
    const emoji = REACTION_META.find((meta) => meta.type === type)?.emoji || '😂';
    const base = burstIdRef.current++;
    const freshBursts = [0, 1, 2].map((idx) => ({ id: base * 3 + idx, emoji, idx }));
    setBursts((prev) => [...prev, ...freshBursts]);
    window.setTimeout(() => {
      setBursts((prev) => prev.filter((burst) => !freshBursts.some((fresh) => fresh.id === burst.id)));
    }, 900);
    if (!reactedThisJoke && !hasAnyReaction(joke.id, reacted)) {
      addReaction();
      setReactedThisJoke(true);
    }
    try {
      const response = await apiPost<{
        reactions: Joke['reactions'];
        hot: number;
        shares: number;
      }>('/api/react', { id: joke.id, type });
      commitPool(
        poolRef.current.map((item) =>
          item.id === joke.id
            ? { ...item, reactions: response.reactions, hot: response.hot, shares: response.shares ?? item.shares }
            : item
        )
      );
    } catch {
      setReactionError('Could not save that reaction. The laugh still counts.');
    }
  }

  async function copyText(text: string): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      try {
        const area = document.createElement('textarea');
        area.value = text;
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(area);
        return ok;
      } catch {
        return false;
      }
    }
  }

  async function handleCopy() {
    if (!current) return;
    const url = `${window.location.origin}/j/${current.id}`;
    const ok = await copyText(`${current.text}\n${url}`);
    if (ok) {
      setCopied('copy');
      window.setTimeout(() => setCopied(null), 1800);
    } else {
      setReactionError('Your browser would not let us copy. Try sharing instead.');
    }
  }

  async function handleShare() {
    if (!current) return;
    const url = `${window.location.origin}/j/${current.id}`;
    let shared = false;
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: 'LOLCANO', text: current.text, url });
        shared = true;
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
    }
    if (!shared) {
      const ok = await copyText(`${current.text}\n${url}`);
      if (ok) shared = true;
    }
    if (shared) {
      setCopied('share');
      window.setTimeout(() => setCopied(null), 1800);
      try {
        const response = await apiPost<{ shares: number; hot: number }>('/api/react', { id: current.id, type: 'share' });
        commitPool(
          poolRef.current.map((item) =>
            item.id === current.id ? { ...item, shares: response.shares ?? item.shares + 1, hot: response.hot ?? item.hot } : item
          )
        );
      } catch {
        // Sharing worked even if the counter didn't update; not worth interrupting the moment.
      }
    }
  }

  // Space / right-arrow skips to the next joke, unless the reader is typing or focused on a control.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase() || '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) return;
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        void goNext();
        return;
      }
      if (event.code === 'Space' && tag !== 'button' && tag !== 'a') {
        event.preventDefault();
        void goNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!current) {
    if (loading) {
      return (
        <div className={`stage-wrap ${compact ? 'is-compact' : ''}`} aria-busy="true" aria-label="Loading a fresh joke">
          <div className="joke-card skeleton-card">
            <div className="skeleton s-top" />
            <div className="skeleton s-line s-long" />
            <div className="skeleton s-line" />
            <div className="skeleton s-line s-mid" />
            <div className="skeleton-row">
              <div className="skeleton s-chip" />
              <div className="skeleton s-chip" />
              <div className="skeleton s-chip" />
            </div>
          </div>
        </div>
      );
    }
    if (error) {
      return (
        <div className={`stage-wrap ${compact ? 'is-compact' : ''}`}>
          <div className="joke-card stage-empty">
            <div className="empty-emoji" aria-hidden="true">
              🌋
            </div>
            <h3>The volcano hiccuped.</h3>
            <p>{error}</p>
            <button type="button" className="btn btn-next" onClick={() => window.location.reload()}>
              Try again
            </button>
          </div>
        </div>
      );
    }
    return (
      <div className={`stage-wrap ${compact ? 'is-compact' : ''}`}>
        <div className="joke-card stage-empty">
          <div className="empty-emoji" aria-hidden="true">
            🫥
          </div>
          <h3>{emptyTitle || 'No jokes in this vent yet.'}</h3>
          <p>{emptyBody || 'The lab can forge the first one. It only takes a second.'}</p>
          {emptyAction || (
            <Link to="/lab" className="btn btn-next">
              Forge a fresh one <span aria-hidden="true">→</span>
            </Link>
          )}
        </div>
      </div>
    );
  }

  const isLab = current.source === 'lab';
  const currentChips = current.categories.slice(0, 4);
  const stageTitle = isLab ? 'Fresh from the lab' : 'Now erupting';

  return (
    <div className={`stage-wrap ${compact ? 'is-compact' : ''}`}>
      <article className="joke-card" key={current.id} aria-live="polite" aria-atomic="true">
        <div className="joke-card-top">
          <div className="joke-live">
            <span className="live-dot" aria-hidden="true" />
            <span>{stageTitle}</span>
          </div>
          <div
            className="judge-sticker"
            title={current.note ? `Blind judge: ${current.note}` : 'Scored by a blind AI judge'}
          >
            <span className="judge-sticker-score">{current.score > 0 ? current.score.toFixed(1) : '—'}</span>
            <span className="judge-sticker-label">
              blind judge
              <span aria-hidden="true"> /10</span>
            </span>
          </div>
        </div>

        <blockquote className="joke-quote">
          <span className="quote-mark" aria-hidden="true">
            “
          </span>
          <p className="joke-text">{current.text}</p>
        </blockquote>

        {currentChips.length > 0 && (
          <div className="joke-chips" aria-label="Joke categories">
            {currentChips.map((chip) => (
              <Link key={chip.slug} to={`/c/${chip.slug}`} className={`chip chip-${chip.kind}`}>
                <span aria-hidden="true">{chip.emoji}</span> {chip.name}
              </Link>
            ))}
          </div>
        )}

        <div className="reaction-row" role="group" aria-label="React to this joke">
          {REACTION_META.map((meta) => {
            const key = `${current.id}:${meta.type}`;
            const active = Boolean(reacted[key]);
            return (
              <button
                key={meta.type}
                type="button"
                className={`reaction-btn reaction-${meta.type} ${active ? 'is-reacted' : ''}`}
                aria-pressed={active}
                aria-label={`${meta.label}: ${formatCount(current.reactions[meta.key])} reactions`}
                onClick={(event) => {
                  void handleReact(meta.type);
                  event.currentTarget.blur();
                }}
              >
                <span className="reaction-emoji" aria-hidden="true">
                  {meta.emoji}
                </span>
                <span className="reaction-label">{meta.label}</span>
                <span className="reaction-count">{formatCount(current.reactions[meta.key])}</span>
              </button>
            );
          })}
          <div className="burst-layer" aria-hidden="true">
            {bursts.map((burst) => (
              <span key={burst.id} className={`burst burst-${burst.idx}`}>
                {burst.emoji}
              </span>
            ))}
          </div>
        </div>
        {reactionError && (
          <p className="reaction-error" role="status">
            {reactionError}
          </p>
        )}

        <div className="joke-actions">
          <button type="button" className="btn btn-ghost" onClick={() => void handleCopy()}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="8" y="8" width="11" height="12" rx="2.5" fill="none" stroke="currentColor" strokeWidth="2" />
              <path d="M5 15V6.5A2.5 2.5 0 0 1 7.5 4H16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            {copied === 'copy' ? 'Copied!' : 'Copy'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => void handleShare()}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="18" cy="5.5" r="2.5" fill="none" stroke="currentColor" strokeWidth="2" />
              <circle cx="6" cy="12" r="2.5" fill="none" stroke="currentColor" strokeWidth="2" />
              <circle cx="18" cy="18.5" r="2.5" fill="none" stroke="currentColor" strokeWidth="2" />
              <path d="M8.2 10.8 L15.8 6.8 M8.2 13.2 L15.8 17.2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            {copied === 'share' ? 'Shared!' : 'Share'}
          </button>
          <button type="button" className="btn btn-next" onClick={() => void goNext()} disabled={loadingMore && pool.length <= 1}>
            {loadingMore && cursor + 1 >= pool.length ? 'Fetching…' : 'Next joke'}
            <span className="next-arrow" aria-hidden="true">
              →
            </span>
          </button>
        </div>

        <div className="stage-foot">
          <div className="stage-meta">
            <span>No. {formatCount(current.id)}</span>
            <span aria-hidden="true">•</span>
            <span>{total > 0 ? `${formatCount(total)} ${totalLabel}` : 'fresh one-liner'}</span>
          </div>
          <div className="stage-hint" aria-hidden="true">
            Press <kbd>Space</kbd> for the next one
          </div>
        </div>
      </article>
    </div>
  );
});
