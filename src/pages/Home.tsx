import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  apiGet,
  feedUrl,
  formatCount,
  reactionTotal,
  type Category,
  type Joke,
  type Meta,
} from '../api';
import { JokeStageFeed, type JokeStageFeedHandle } from '../components/JokeStageFeed';
import { LabConsole } from '../components/LabConsole';
import { Volcano } from '../components/Volcano';
import { Link, type Route } from '../router';

type Props = {
  meta: Meta | null;
  categories: Category[];
  refreshMeta: () => void;
  route: Route;
};

const TICKER_EMOJIS = ['🔥', '💥', '😂', '🌋', '🤣', '✨', '💀', '🤪'];

function pickFeatured(categories: Category[], limit: number): Category[] {
  const byUniverse = new Map<string, Category[]>();
  for (const category of categories) {
    if (category.kind !== 'topic' || category.count <= 0) continue;
    const list = byUniverse.get(category.universe) || [];
    list.push(category);
    byUniverse.set(category.universe, list);
  }
  for (const list of byUniverse.values()) {
    list.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }
  const picked: Category[] = [];
  let round = 0;
  while (picked.length < limit && round < 20) {
    let added = false;
    for (const list of byUniverse.values()) {
      const item = list[round];
      if (item) {
        picked.push(item);
        added = true;
        if (picked.length >= limit) break;
      }
    }
    if (!added) break;
    round += 1;
  }
  return picked;
}

export function HomePage({ meta, categories, refreshMeta, route }: Props) {
  const stageRef = useRef<JokeStageFeedHandle>(null);
  const stageSectionRef = useRef<HTMLDivElement>(null);
  const [leaderboard, setLeaderboard] = useState<Joke[] | null>(null);

  const topics = useMemo(() => categories.filter((category) => category.kind === 'topic'), [categories]);
  const featured = useMemo(() => pickFeatured(categories, 24), [categories]);
  const tickerItems = useMemo(() => pickFeatured(categories, 22), [categories]);

  const loadLeaderboard = useCallback(async () => {
    try {
      const data = await apiGet<{ jokes: Joke[] }>(feedUrl({ sort: 'top', limit: 5, offset: 0 }));
      setLeaderboard(data.jokes);
    } catch {
      setLeaderboard((prev) => prev || []);
    }
  }, []);

  useEffect(() => {
    void loadLeaderboard();
  }, [loadLeaderboard]);

  const scrollToStage = () => {
    const node = stageSectionRef.current;
    if (!node) return;
    const top = node.getBoundingClientRect().top + window.scrollY - 96;
    window.scrollTo({ top, behavior: 'smooth' });
  };

  const playOnStage = (joke: Joke) => {
    stageRef.current?.playJoke(joke);
    scrollToStage();
  };

  const handleErupt = () => {
    scrollToStage();
    void stageRef.current?.next();
  };

  const handleLabAccepted = () => {
    void loadLeaderboard();
    // The new joke is highlighted in the lab panel; its button lets the reader send it up top.
  };

  const initialJokeId = route.name === 'home' ? route.jokeId : undefined;

  return (
    <main id="main">
      <section className="hero">
        <div className="hero-inner">
          <div className="hero-copy">
            <div className="hero-kicker">
              <span className="kicker-flame" aria-hidden="true">
                🌋
              </span>
              The internet’s laugh volcano
              <span className="kicker-tape" aria-hidden="true">
                fresh daily
              </span>
            </div>
            <h1 className="hero-title">
              Laugh till
              <br />
              you <span className="title-snort">snort.</span>
            </h1>
            <p className="hero-lede">
              A bottomless pile of one-line jokes, forged fresh and judged blind. Find your next favorite, react
              until you’re dead, then hit next. You’re not leaving. Nobody leaves.
            </p>
            <div className="hero-ctas">
              <button type="button" className="btn btn-hero" onClick={handleErupt}>
                Erupt another joke <span aria-hidden="true">⚡</span>
              </button>
              <Link to="/explore" className="btn btn-hero-ghost">
                Explore {meta ? formatCount(meta.categories) : '1,101'} vents <span aria-hidden="true">→</span>
              </Link>
            </div>
            <dl className="hero-stats" aria-label="LOLCANO live stats">
              <div>
                <dt>live one-liners</dt>
                <dd>{meta ? formatCount(meta.jokes) : '…'}</dd>
              </div>
              <div>
                <dt>vents to explore</dt>
                <dd>{meta ? formatCount(meta.categories) : '…'}</dd>
              </div>
              <div>
                <dt>avg judge score</dt>
                <dd>{meta && meta.avgScore ? meta.avgScore.toFixed(1) : '…'}</dd>
              </div>
            </dl>
          </div>
          <div className="hero-art">
            <Volcano />
          </div>
        </div>
      </section>

      <div ref={stageSectionRef} id="stage" className="stage-section">
        <JokeStageFeed ref={stageRef} feedParams={{ sort: 'hot' }} initialJokeId={initialJokeId} />
      </div>

      <div className="ticker" aria-label="Popular joke categories">
        <div className="ticker-track">
          {[0, 1].map((copy) => (
            <div className="ticker-group" key={copy} aria-hidden={copy === 1 ? 'true' : undefined}>
              {tickerItems.map((category, index) => (
                <Link key={`${copy}-${category.slug}`} to={`/c/${category.slug}`} className="ticker-item" tabIndex={copy === 1 ? -1 : undefined}>
                  <span aria-hidden="true">{category.emoji}</span>
                  {category.name}
                  <span className="ticker-star" aria-hidden="true">
                    {TICKER_EMOJIS[index % TICKER_EMOJIS.length]}
                  </span>
                </Link>
              ))}
              <Link to="/lab" className="ticker-item" tabIndex={copy === 1 ? -1 : undefined}>
                <span aria-hidden="true">🧪</span>
                Fresh from the lab
                <span className="ticker-star" aria-hidden="true">
                  ⚡
                </span>
              </Link>
            </div>
          ))}
        </div>
      </div>

      <section className="section vents-section" aria-labelledby="vents-heading">
        <div className="section-inner">
          <div className="section-head split-head">
            <div>
              <span className="section-sticker sticker-orange">pick a vent</span>
              <h2 id="vents-heading">What are you in the mood for?</h2>
            </div>
            <div className="section-head-side">
              <p>
                Every vent has its own flavor. Start with a topic, or drill into {meta ? formatCount(meta.categories) : '1,101'} hyper-specific
                categories like “Short Dog Jokes” or “Absurd Meeting Jokes.”
              </p>
              <Link to="/explore" className="text-link">
                See all {meta ? formatCount(meta.categories) : '1,101'} vents <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>

          <div className="vent-cloud">
            {featured.map((category, index) => {
              const tilts = [-2.4, 1.6, -1.2, 2.2, -1.8, 1.2];
              return (
                <Link
                  key={category.slug}
                  to={`/c/${category.slug}`}
                  className={`vent-chip vent-color-${index % 6}`}
                  style={{ ['--tilt' as string]: `${tilts[index % tilts.length]}deg` }}
                >
                  <span className="vent-emoji" aria-hidden="true">
                    {category.emoji}
                  </span>
                  <span className="vent-name">{category.name}</span>
                  <span className="vent-count">{category.count} joke{category.count === 1 ? '' : 's'}</span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <section className="section hot-section" aria-labelledby="hot-heading">
        <div className="section-inner hot-inner">
          <div className="hot-copy">
            <span className="section-sticker sticker-blue">the hot list</span>
            <h2 id="hot-heading">Currently making strangers stare at their phones.</h2>
            <p>
              The five jokes with the best blind-judge score and the most chaotic reactions right now. Tap one to
              load it into the stage and see if you survive it.
            </p>
            <div className="hot-doodle" aria-hidden="true">
              <span>😂</span>
              <span>💀</span>
              <span>🤣</span>
            </div>
          </div>

          <div className="hot-list" aria-live="polite">
            {leaderboard === null
              ? [0, 1, 2, 3, 4].map((index) => (
                  <div className="hot-row hot-row-skeleton" key={index} aria-hidden="true">
                    <div className="skeleton s-rank" />
                    <div className="skeleton s-line s-long" />
                  </div>
                ))
              : leaderboard.map((joke, index) => (
                  <button
                    key={joke.id}
                    type="button"
                    className="hot-row"
                    onClick={() => playOnStage(joke)}
                    aria-label={`Read joke number ${index + 1}: ${joke.text}`}
                  >
                    <span className={`hot-rank rank-${index + 1}`}>{index + 1}</span>
                    <span className="hot-text">{joke.text}</span>
                    <span className="hot-meta">
                      <span className="hot-score">{joke.score > 0 ? `${joke.score.toFixed(1)}/10` : 'fresh'}</span>
                      <span className="hot-reactions">
                        <span aria-hidden="true">😂</span> {formatCount(reactionTotal(joke))}
                      </span>
                    </span>
                    <span className="hot-go" aria-hidden="true">
                      ↑
                    </span>
                  </button>
                ))}
          </div>
        </div>
      </section>

      <section className="section lab-section" id="lab">
        <div className="section-inner">
          <LabConsole
            topics={topics}
            onAccepted={handleLabAccepted}
            onMetaRefresh={refreshMeta}
            onPlayJoke={playOnStage}
          />
        </div>
      </section>
    </main>
  );
}
