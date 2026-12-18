import { useEffect, useRef, useState, type FormEvent } from 'react';
import { apiGet, feedUrl, formatCount, type Joke, type Meta } from '../api';
import { useLaugh } from '../laugh';
import { Link, navigate, type Route } from '../router';

type Props = {
  meta: Meta | null;
  route: Route;
};

export function TopBar({ meta, route }: Props) {
  const { streak, total } = useLaugh();
  const [query, setQuery] = useState(route.name === 'search' ? route.q : '');
  const [suggestions, setSuggestions] = useState<Joke[]>([]);
  const [searching, setSearching] = useState(false);
  const [focused, setFocused] = useState(false);
  const shellRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (route.name === 'search') setQuery(route.q);
  }, [route]);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setSearching(false);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const data = await apiGet<{ jokes: Joke[] }>(feedUrl({ q: trimmed, limit: 5, sort: 'top' }), controller.signal);
        setSuggestions(data.jokes);
      } catch (error: any) {
        if (error?.name !== 'AbortError') setSuggestions([]);
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 180);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (shellRef.current && !shellRef.current.contains(event.target as Node)) {
        setFocused(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey) {
        const target = event.target as HTMLElement | null;
        const tag = target?.tagName?.toLowerCase();
        if (tag !== 'input' && tag !== 'textarea' && !target?.isContentEditable) {
          event.preventDefault();
          inputRef.current?.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      navigate('/explore');
      return;
    }
    setFocused(false);
    inputRef.current?.blur();
    navigate(`/search?q=${encodeURIComponent(trimmed)}`);
  };

  const openSuggestion = (joke: Joke) => {
    setFocused(false);
    inputRef.current?.blur();
    navigate(`/j/${joke.id}`);
  };

  const showDropdown = focused && query.trim().length >= 2;
  const activeClass = (name: Route['name']) => (route.name === name ? 'nav-link is-active' : 'nav-link');

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Link to="/" className="brand" aria-label="LOLCANO home">
          <span className="brand-word">LOLCANO</span>
          <span className="brand-sticker" aria-hidden="true">
            ha!
          </span>
        </Link>

        <div className="search-shell" ref={shellRef}>
          <form className="search-form" onSubmit={submitSearch} role="search">
            <svg className="search-icon" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.4" />
              <path d="M15.5 15.5 L21 21" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
            </svg>
            <label htmlFor="site-search" className="sr-only">
              Search jokes and categories
            </label>
            <input
              ref={inputRef}
              id="site-search"
              className="search-input"
              type="search"
              autoComplete="off"
              spellCheck={false}
              placeholder={`Search ${meta ? formatCount(meta.jokes) : 'hundreds of'} one-liners, or try “pizza”…`}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onFocus={() => setFocused(true)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  setFocused(false);
                  inputRef.current?.blur();
                }
              }}
            />
            <kbd className="search-kbd" aria-hidden="true">
              /
            </kbd>
          </form>

          {showDropdown && (
            <div className="search-drop" onMouseDown={(event) => event.preventDefault()}>
              {searching && suggestions.length === 0 ? (
                <div className="search-drop-note">Sniffing around the volcano…</div>
              ) : suggestions.length > 0 ? (
                <>
                  <div className="search-drop-head">
                    <span>Top matches</span>
                    <span className="search-drop-hint">Enter for all results</span>
                  </div>
                  {suggestions.map((joke) => (
                    <button
                      key={joke.id}
                      type="button"
                      className="search-suggestion"
                      onClick={() => openSuggestion(joke)}
                    >
                      <span className="search-suggestion-text">{joke.text}</span>
                      <span className="search-suggestion-score">{joke.score ? `${joke.score.toFixed(1)}/10` : 'new'}</span>
                    </button>
                  ))}
                </>
              ) : (
                <div className="search-drop-note">No exact matches yet. Hit Enter to search everything.</div>
              )}
            </div>
          )}
        </div>

        <nav className="topnav" aria-label="Main navigation">
          <Link to="/explore" className={activeClass('explore')}>
            Explore
          </Link>
          <Link to="/lab" className={activeClass('lab')}>
            Joke Lab
            <span className="nav-spark" aria-hidden="true">
              ✦
            </span>
          </Link>
          <Link to="/judge" className={activeClass('judge')}>
            Blind Judge
          </Link>
          <span
            className={streak > 0 ? 'streak-chip is-hot' : 'streak-chip'}
            title={
              streak > 0
                ? `${streak} joke${streak === 1 ? '' : 's'} in a row with a reaction. Keep it alive!`
                : 'React to a joke to start a laugh streak.'
            }
          >
            <span aria-hidden="true">🔥</span>
            <span className="streak-number">{streak}</span>
            <span className="streak-label">{streak > 0 ? 'streak' : 'start a streak'}</span>
            {total > 0 && <span className="streak-total">{total} today</span>}
          </span>
        </nav>
      </div>
    </header>
  );
}
