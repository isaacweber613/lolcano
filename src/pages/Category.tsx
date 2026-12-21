import { useMemo } from 'react';
import { formatCount, type Category, type Meta } from '../api';
import { JokeStageFeed } from '../components/JokeStageFeed';
import { Link } from '../router';

type Props = {
  slug: string;
  categories: Category[];
  meta: Meta | null;
  refreshMeta: () => void;
};

export function CategoryPage({ slug, categories, meta, refreshMeta }: Props) {
  const category = categories.find((item) => item.slug === slug);

  const related = useMemo(() => {
    if (!category) return [];
    return categories
      .filter((item) => item.topic === category.topic && item.slug !== category.slug && item.kind !== 'lab')
      .sort((a, b) => {
        if (a.count > 0 !== b.count > 0) return a.count > 0 ? -1 : 1;
        if (a.kind !== b.kind) return a.kind === 'topic' ? -1 : 1;
        return b.count - a.count || a.name.localeCompare(b.name);
      })
      .slice(0, 11);
  }, [categories, category]);

  if (categories.length === 0) {
    return (
      <main id="main" className="page">
        <div className="section-inner">
          <div className="cat-hero-skeleton">
            <div className="skeleton s-line s-long" />
            <div className="skeleton s-line s-mid" />
            <div className="joke-card skeleton-card">
              <div className="skeleton s-line s-long" />
              <div className="skeleton s-line s-mid" />
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (!category) {
    return (
      <main id="main" className="page">
        <div className="section-inner">
          <div className="notfound-card">
            <div className="notfound-emoji" aria-hidden="true">
              🕳️
            </div>
            <h1>This vent isn’t on the map.</h1>
            <p>The category might have been renamed, or the volcano ate it. There are plenty more to fall into.</p>
            <div className="notfound-actions">
              <Link to="/explore" className="btn btn-next">
                Explore every vent <span aria-hidden="true">→</span>
              </Link>
              <Link to="/" className="btn btn-ghost">
                Back to the jokes
              </Link>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const isEmpty = category.count <= 0;
  const isVibe = category.kind === 'vibe';
  const parentTopic = isVibe ? categories.find((item) => item.kind === 'topic' && item.slug === category.topic) : null;
  const countLabel = category.count === 1 ? '1 joke' : `${formatCount(category.count)} jokes`;

  return (
    <main id="main" className="page category-page">
      <section className="page-hero cat-hero">
        <div className="page-hero-inner">
          <div className="cat-hero-copy">
            <nav className="breadcrumb" aria-label="Breadcrumb">
              <Link to="/explore">Explore</Link>
              <span aria-hidden="true">/</span>
              <span>{category.universe}</span>
              {isVibe && parentTopic && (
                <>
                  <span aria-hidden="true">/</span>
                  <Link to={`/c/${parentTopic.slug}`}>{parentTopic.name}</Link>
                </>
              )}
            </nav>
            <div className="cat-title-row">
              <span className="cat-hero-emoji" aria-hidden="true">
                {category.emoji}
              </span>
              <h1>{category.name}</h1>
            </div>
            <p className="cat-hero-desc">{category.description}</p>
            <div className="cat-hero-meta">
              <span className="cat-count-badge">
                <span aria-hidden="true">🔥</span> {countLabel}
              </span>
              {isVibe && parentTopic && (
                <Link to={`/c/${parentTopic.slug}`} className="cat-parent-link">
                  More {parentTopic.name.toLowerCase()} jokes <span aria-hidden="true">→</span>
                </Link>
              )}
            </div>
          </div>
          <div className="cat-hero-art" aria-hidden="true">
            <div className="cat-art-sticker">
              <span>{category.emoji}</span>
              <small>{isVibe ? 'a very specific mood' : 'pick your poison'}</small>
            </div>
          </div>
        </div>
      </section>

      <section className="section cat-feed-section">
        <div className="section-inner">
          {isEmpty ? (
            <div className="empty-vent">
              <div className="empty-vent-art" aria-hidden="true">
                <span className="empty-vent-emoji">{category.emoji}</span>
                <span className="empty-vent-spark s-one">✦</span>
                <span className="empty-vent-spark s-two">✧</span>
              </div>
              <span className="section-sticker sticker-orange">still warming up</span>
              <h2>This vent hasn’t erupted yet.</h2>
              <p>
                There are no {category.name.toLowerCase()} in the live feed at the moment. Try another vent while this
                one fills up.
              </p>
              <div className="empty-vent-actions">
                <Link to="/explore" className="btn btn-next">
                  Browse other vents <span aria-hidden="true">→</span>
                </Link>
                <Link to="/" className="btn btn-ghost">
                  Back to the stage
                </Link>
              </div>
            </div>
          ) : (
            <>
              <JokeStageFeed
                key={category.slug}
                feedParams={{ category: category.slug, sort: 'hot' }}
                totalLabel="in this vent"
                emptyTitle={`No ${category.name.toLowerCase()} yet.`}
                emptyBody="This vent is empty for now. Try another one."
                emptyAction={
                  <Link to="/explore" className="btn btn-next">
                    Explore other vents <span aria-hidden="true">→</span>
                  </Link>
                }
              />
              <div className="cat-stage-under">
                <Link to="/" className="text-link">
                  <span aria-hidden="true">←</span> Back to the main stage
                </Link>
              </div>
            </>
          )}

          {related.length > 0 && (
            <div className="related-vents">
              <div className="related-head">
                <h2>More from this corner of the volcano</h2>
                <span>Same topic, different flavor</span>
              </div>
              <div className="related-list">
                {related.map((item) => (
                  <Link
                    key={item.slug}
                    to={`/c/${item.slug}`}
                    className={`related-chip ${item.count === 0 ? 'is-empty' : ''} ${item.kind === 'topic' ? 'is-topic' : ''}`}
                  >
                    <span aria-hidden="true">{item.emoji}</span>
                    <span>{item.name}</span>
                    <small>{item.count > 0 ? item.count : 'new'}</small>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
