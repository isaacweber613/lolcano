import { useMemo } from 'react';
import { type Category } from '../api';
import { JokeStageFeed } from '../components/JokeStageFeed';
import { Link } from '../router';

type Props = {
  q: string;
  categories: Category[];
  refreshMeta: () => void;
};

const SUGGESTED_SEARCHES = ['work', 'pizza', 'dogs', 'short', 'weird', 'money', 'sleep', 'dating'];

export function SearchPage({ q, categories, refreshMeta }: Props) {
  const query = q.trim();

  const matchingCategories = useMemo(() => {
    if (!query) return [];
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    return categories
      .filter((category) => {
        const haystack = `${category.name} ${category.universe} ${category.slug} ${category.description}`.toLowerCase();
        return terms.every((term) => haystack.includes(term));
      })
      .sort((a, b) => {
        if (a.count > 0 !== b.count > 0) return a.count > 0 ? -1 : 1;
        const kindOrder: Record<string, number> = { lab: 0, topic: 1, vibe: 2 };
        if (a.kind !== b.kind) return (kindOrder[a.kind] ?? 9) - (kindOrder[b.kind] ?? 9);
        return b.count - a.count || a.name.localeCompare(b.name);
      })
      .slice(0, 10);
  }, [categories, query]);

  return (
    <main id="main" className="page search-page">
      <section className="page-hero search-hero">
        <div className="page-hero-inner">
          <div className="page-hero-copy">
            <span className="section-sticker sticker-yellow">search results</span>
            {query ? (
              <>
                <h1>
                  Searching for <span className="scribble-word">“{query}”</span>
                </h1>
                <p>
                  Digging through every one-liner and all {categories.length || 1101} vents. If the exact joke isn’t here
                  yet, the lab can forge a fresh one on the spot.
                </p>
              </>
            ) : (
              <>
                <h1>What are you looking for?</h1>
                <p>Type a word, a vibe, or a topic in the search bar at the top. Or start with one of these.</p>
              </>
            )}
          </div>
          {query && (
            <div className="search-hero-arrow" aria-hidden="true">
              <span>🔎</span>
              <small>no stone unturned</small>
            </div>
          )}
        </div>
      </section>

      <section className="section search-section">
        <div className="section-inner">
          {!query ? (
            <div className="search-empty">
              <div className="search-suggestions">
                {SUGGESTED_SEARCHES.map((term, index) => (
                  <Link
                    key={term}
                    to={`/search?q=${encodeURIComponent(term)}`}
                    className={`search-suggestion-chip suggestion-color-${index % 4}`}
                  >
                    {term}
                  </Link>
                ))}
              </div>
              <Link to="/explore" className="btn btn-next">
                Or browse all 1,101 vents <span aria-hidden="true">→</span>
              </Link>
            </div>
          ) : (
            <>
              {matchingCategories.length > 0 && (
                <div className="search-cat-row">
                  <span className="search-cat-label">Vents that match</span>
                  <div className="related-list">
                    {matchingCategories.map((category) => (
                      <Link
                        key={category.slug}
                        to={`/c/${category.slug}`}
                        className={`related-chip ${category.count === 0 ? 'is-empty' : ''} ${category.kind === 'topic' ? 'is-topic' : ''}`}
                      >
                        <span aria-hidden="true">{category.emoji}</span>
                        <span>{category.name}</span>
                        <small>{category.count > 0 ? category.count : 'new'}</small>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              <JokeStageFeed
                key={query}
                feedParams={{ q: query, sort: 'top' }}
                totalLabel="matching this search"
                emptyTitle={`No jokes matched “${query}”.`}
                emptyBody="The exact one-liner might not exist yet. Send the joke lab after this topic and it will try to forge something brand new."
                emptyAction={
                  <div className="empty-actions-row">
                    <Link to={`/lab?topic=${encodeURIComponent(query)}`} className="btn btn-next">
                      Forge one in the lab <span aria-hidden="true">→</span>
                    </Link>
                    <Link to="/search" className="btn btn-ghost">
                      New search
                    </Link>
                  </div>
                }
              />
            </>
          )}
        </div>
      </section>
    </main>
  );
}
