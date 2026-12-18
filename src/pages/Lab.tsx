import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiGet, feedUrl, formatCount, type Category, type Joke, type Meta } from '../api';
import { LabConsole } from '../components/LabConsole';
import { Link } from '../router';

type Props = {
  categories: Category[];
  meta: Meta | null;
  refreshMeta: () => void;
};

export function LabPage({ categories, meta, refreshMeta }: Props) {
  const topicParam = new URLSearchParams(window.location.search).get('topic') || '';
  const topics = useMemo(() => categories.filter((category) => category.kind === 'topic'), [categories]);
  const topicSlugSet = useMemo(() => new Set(topics.map((topic) => topic.slug)), [topics]);
  const initialTopicSlug = topicParam && topicSlugSet.has(topicParam) ? topicParam : '';
  const initialCustomTopic = topicParam && !initialTopicSlug ? topicParam : '';
  const [recent, setRecent] = useState<Joke[] | null>(null);

  const loadRecent = useCallback(async () => {
    try {
      const data = await apiGet<{ jokes: Joke[] }>(feedUrl({ source: 'lab', sort: 'fresh', limit: 9 }));
      setRecent(data.jokes);
    } catch {
      setRecent((prev) => prev || []);
    }
  }, []);

  useEffect(() => {
    void loadRecent();
  }, [loadRecent]);

  const handleAccepted = (joke: Joke) => {
    setRecent((prev) => [joke, ...(prev || []).filter((item) => item.id !== joke.id)].slice(0, 9));
  };

  return (
    <main id="main" className="page lab-page">
      <section className="page-hero lab-hero">
        <div className="page-hero-inner">
          <div className="page-hero-copy">
            <span className="section-sticker sticker-orange">the joke lab</span>
            <h1>
              Cook up something <span className="scribble-word">nobody’s heard.</span>
            </h1>
            <p>
              Pick a topic, choose a flavor, and let the lab invent a one-liner from scratch. A blind AI judge scores
              every draft before it goes anywhere. Only the ones that earn a real laugh make it onto the site.
            </p>
          </div>
          <div className="lab-hero-facts" aria-label="How the lab works">
            <div className="lab-fact fact-yellow">
              <strong>3</strong>
              <span>drafts max per idea</span>
            </div>
            <div className="lab-fact fact-aqua">
              <strong>7.5+</strong>
              <span>needed to go live</span>
            </div>
            <div className="lab-fact fact-pink">
              <strong>{meta ? formatCount(meta.labJokes) : '0'}</strong>
              <span>lab jokes already live</span>
            </div>
          </div>
        </div>
      </section>

      <section className="section lab-page-section">
        <div className="section-inner">
          <LabConsole
            key={`${initialTopicSlug}|${initialCustomTopic}`}
            topics={topics}
            initialTopicSlug={initialTopicSlug}
            initialCustomTopic={initialCustomTopic}
            onAccepted={handleAccepted}
            onMetaRefresh={refreshMeta}
          />

          <div className="recent-lab">
            <div className="recent-lab-head">
              <div>
                <span className="section-sticker sticker-blue">fresh out of the lab</span>
                <h2>The newest lab-grown one-liners</h2>
              </div>
              <p>
                Every joke here was written from scratch on this site, scored blind, and added to the live feed the
                moment it passed. No repeats. No mercy.
              </p>
            </div>

            {recent === null ? (
              <div className="recent-lab-grid">
                {[0, 1, 2].map((index) => (
                  <div className="recent-card recent-card-skeleton" key={index} aria-hidden="true">
                    <div className="skeleton s-line s-long" />
                    <div className="skeleton s-line s-mid" />
                  </div>
                ))}
              </div>
            ) : recent.length === 0 ? (
              <div className="recent-empty">
                <div className="empty-emoji" aria-hidden="true">
                  🧪
                </div>
                <h3>The lab is spotless. For now.</h3>
                <p>
                  No lab-grown jokes have passed the blind judge yet. Try your luck above. If a draft gets a 7.5 or
                  higher, it lands right here and on the main stage.
                </p>
              </div>
            ) : (
              <div className="recent-lab-grid">
                {recent.map((joke, index) => (
                  <Link
                    key={joke.id}
                    to={`/j/${joke.id}`}
                    className={`recent-card recent-color-${index % 4}`}
                  >
                    <div className="recent-card-top">
                      <span className="recent-card-tag">
                        <span aria-hidden="true">🧪</span> Lab-grown
                      </span>
                      <span className="recent-card-score">{joke.score > 0 ? joke.score.toFixed(1) : '—'}/10</span>
                    </div>
                    <p className="recent-card-text">“{joke.text}”</p>
                    <div className="recent-card-foot">
                      <span>{joke.categories[0]?.name || 'Fresh from the Lab'}</span>
                      <span className="recent-card-open">
                        Open <span aria-hidden="true">→</span>
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
