import { useMemo, useState } from 'react';
import { formatCount, type Category, type Meta } from '../api';
import { Link } from '../router';

type Props = {
  categories: Category[];
  meta: Meta | null;
};

type TabId = 'active' | 'all' | 'topics' | 'vibes';

const TABS: { id: TabId; label: string }[] = [
  { id: 'active', label: 'With jokes' },
  { id: 'all', label: 'All vents' },
  { id: 'topics', label: 'Topics' },
  { id: 'vibes', label: 'Vibes' },
];

const UNIVERSE_ORDER = [
  'work-money',
  'school-growing-up',
  'love-people',
  'food-drink',
  'home-pets',
  'tech-internet',
  'out-about',
  'body-mind',
  'culture-fun',
  'wild-weird',
  'fresh-lab',
];

const UNIVERSE_EMOJI: Record<string, string> = {
  'work-money': '💼',
  'school-growing-up': '🎒',
  'love-people': '💘',
  'food-drink': '🍕',
  'home-pets': '🐾',
  'tech-internet': '📱',
  'out-about': '🗺️',
  'body-mind': '🧠',
  'culture-fun': '🎬',
  'wild-weird': '👽',
  'fresh-lab': '🧪',
};

export function ExplorePage({ categories, meta }: Props) {
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<TabId>('active');

  const counts = useMemo(() => {
    const topics = categories.filter((c) => c.kind === 'topic').length;
    const vibes = categories.filter((c) => c.kind === 'vibe').length;
    const active = categories.filter((c) => c.count > 0).length;
    return { topics, vibes, active, total: categories.length };
  }, [categories]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const terms = q.split(/\s+/).filter(Boolean);
    return categories.filter((category) => {
      if (tab === 'active' && category.count <= 0) return false;
      if (tab === 'topics' && category.kind !== 'topic') return false;
      if (tab === 'vibes' && category.kind !== 'vibe') return false;
      if (tab === 'all') {
        // all includes every kind, including the lab vent
      }
      if (terms.length === 0) return true;
      const haystack = `${category.name} ${category.universe} ${category.slug} ${category.description}`.toLowerCase();
      return terms.every((term) => haystack.includes(term));
    });
  }, [categories, query, tab]);

  const groups = useMemo(() => {
    const map = new Map<string, { slug: string; name: string; items: Category[] }>();
    for (const category of filtered) {
      const group = map.get(category.universeSlug) || {
        slug: category.universeSlug,
        name: category.universe,
        items: [],
      };
      group.items.push(category);
      map.set(category.universeSlug, group);
    }
    const ordered = [...map.values()].sort((a, b) => {
      const ai = UNIVERSE_ORDER.indexOf(a.slug);
      const bi = UNIVERSE_ORDER.indexOf(b.slug);
      return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
    });
    for (const group of ordered) {
      group.items.sort((a, b) => {
        if (a.count > 0 !== b.count > 0) return a.count > 0 ? -1 : 1;
        const kindOrder: Record<string, number> = { lab: 0, topic: 1, vibe: 2 };
        if (a.kind !== b.kind) return (kindOrder[a.kind] ?? 9) - (kindOrder[b.kind] ?? 9);
        return a.name.localeCompare(b.name);
      });
    }
    return ordered;
  }, [filtered]);

  const shownCount = filtered.length;

  return (
    <main id="main" className="page explore-page">
      <section className="page-hero explore-hero">
        <div className="page-hero-inner">
          <div className="page-hero-copy">
            <span className="section-sticker sticker-yellow">the vent map</span>
            <h1>
              Find your <span className="scribble-word">vent.</span>
            </h1>
            <p>
              {meta ? formatCount(meta.categories) : formatCount(counts.total)} categories, from “Work” to “Absurd Taco
              Jokes.” Every topic comes in ten flavors, so you can search by what you’re doing, what you’re feeling, or
              how weird you want to get.
            </p>
          </div>
          <div className="explore-stat-stack" aria-label="Vent map stats">
            <div className="explore-stat stat-orange">
              <strong>{formatCount(counts.total)}</strong>
              <span>total vents</span>
            </div>
            <div className="explore-stat stat-aqua">
              <strong>{formatCount(counts.active)}</strong>
              <span>with jokes right now</span>
            </div>
            <div className="explore-stat stat-pink">
              <strong>{formatCount(counts.topics)}</strong>
              <span>topics × 10 vibes</span>
            </div>
          </div>
        </div>
      </section>

      <section className="section explore-section">
        <div className="section-inner">
          <div className="explore-toolbar">
            <div className="explore-search">
              <svg className="search-icon" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.4" />
                <path d="M15.5 15.5 L21 21" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
              </svg>
              <label htmlFor="vent-search" className="sr-only">
                Search categories
              </label>
              <input
                id="vent-search"
                className="explore-search-input"
                type="search"
                placeholder="Search vents: “dog”, “short”, “work”, “kids”…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              {query && (
                <button type="button" className="explore-search-clear" onClick={() => setQuery('')} aria-label="Clear category search">
                  Clear
                </button>
              )}
            </div>

            <div className="explore-tabs" role="tablist" aria-label="Filter categories">
              {TABS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.id}
                  className={`explore-tab ${tab === item.id ? 'is-active' : ''}`}
                  onClick={() => setTab(item.id)}
                >
                  {item.id === 'all' ? `All ${formatCount(counts.total)}` : item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="explore-result-line" aria-live="polite">
            <span>
              {formatCount(shownCount)} vent{shownCount === 1 ? '' : 's'} {query.trim() ? `matching “${query.trim()}”` : 'on the map'}
            </span>
            {query.trim() && shownCount === 0 && (
              <button
                type="button"
                className="text-button"
                onClick={() => {
                  setQuery('');
                  setTab('all');
                }}
              >
                Show every vent instead
              </button>
            )}
          </div>

          {shownCount === 0 ? (
            <div className="explore-empty">
              <div className="empty-emoji" aria-hidden="true">
                🕵️
              </div>
              <h3>No vent by that name.</h3>
              <p>Try a broader word like “food”, “work”, “weird”, or switch to “All vents”.</p>
              <button
                type="button"
                className="btn btn-next"
                onClick={() => {
                  setQuery('');
                  setTab('all');
                }}
              >
                Show every vent
              </button>
            </div>
          ) : (
            <div className="cat-groups">
              {groups.map((group) => (
                <section key={group.slug} className="cat-group" aria-labelledby={`group-${group.slug}`}>
                  <div className="cat-group-head">
                    <h2 id={`group-${group.slug}`}>
                      <span aria-hidden="true">{UNIVERSE_EMOJI[group.slug] || '🌋'}</span> {group.name}
                    </h2>
                    <span className="cat-group-count">
                      {group.items.length} vent{group.items.length === 1 ? '' : 's'}
                    </span>
                  </div>
                  <div className="cat-grid">
                    {group.items.map((category, index) => (
                      <Link
                        key={category.slug}
                        to={`/c/${category.slug}`}
                        className={`cat-tile cat-tile-${category.kind} cat-color-${index % 5} ${category.count === 0 ? 'is-empty' : ''}`}
                      >
                        <span className="cat-emoji" aria-hidden="true">
                          {category.emoji}
                        </span>
                        <span className="cat-text">
                          <span className="cat-name">{category.name}</span>
                          <span className="cat-desc">{category.description}</span>
                        </span>
                        <span className={`cat-count ${category.count === 0 ? 'is-zero' : ''}`}>
                          {category.count > 0 ? `${formatCount(category.count)} joke${category.count === 1 ? '' : 's'}` : 'forge a fresh one'}
                        </span>
                      </Link>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
