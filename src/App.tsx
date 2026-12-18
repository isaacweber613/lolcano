import { useCallback, useEffect, useState } from 'react';
import { apiGet, type Category, type Meta } from './api';
import { Footer } from './components/Footer';
import { TopBar } from './components/TopBar';
import { LaughProvider } from './laugh';
import { CategoryPage } from './pages/Category';
import { ExplorePage } from './pages/Explore';
import { HomePage } from './pages/Home';
import { JudgePage } from './pages/Judge';
import { LabPage } from './pages/Lab';
import { SearchPage } from './pages/Search';
import { Link, useRoute, type Route } from './router';

function NotFoundPage() {
  return (
    <main id="main" className="page">
      <div className="section-inner">
        <div className="notfound-card">
          <div className="notfound-emoji" aria-hidden="true">
            🌋
          </div>
          <span className="section-sticker sticker-orange">404</span>
          <h1>This vent is a dead end.</h1>
          <p>
            The page you were looking for either never existed or was Too Funny and had to be removed for everyone’s
            safety. Let’s get you back to the jokes.
          </p>
          <div className="notfound-actions">
            <Link to="/" className="btn btn-next">
              Back to the stage <span aria-hidden="true">→</span>
            </Link>
            <Link to="/explore" className="btn btn-ghost">
              Explore vents
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}

function routeKey(route: Route): string {
  switch (route.name) {
    case 'home':
      return `home:${route.jokeId ?? ''}`;
    case 'category':
      return `category:${route.slug}`;
    case 'search':
      return `search:${route.q}`;
    default:
      return route.name;
  }
}

export default function App() {
  const route = useRoute();
  const [meta, setMeta] = useState<Meta | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [booting, setBooting] = useState(true);
  const [bootError, setBootError] = useState(false);

  const loadShell = useCallback(async (withSpinner: boolean) => {
    try {
      const [metaData, categoryData] = await Promise.all([
        apiGet<Meta>('/api/meta'),
        apiGet<{ categories: Category[] }>('/api/categories'),
      ]);
      setMeta(metaData);
      setCategories(categoryData.categories);
      setBootError(false);
    } catch {
      if (withSpinner) setBootError(true);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      await loadShell(true);
      if (alive) setBooting(false);
    })();
    return () => {
      alive = false;
    };
  }, [loadShell]);

  const refreshMeta = useCallback(() => {
    void loadShell(false);
  }, [loadShell]);

  const key = routeKey(route);

  useEffect(() => {
    let title = 'LOLCANO — Laugh till you snort.';
    if (route.name === 'explore') title = 'Explore 1,101 joke vents — LOLCANO';
    else if (route.name === 'lab') title = 'The Joke Lab: brand-new one-liners, judged blind — LOLCANO';
    else if (route.name === 'judge') title = 'The Blind Judge: is your joke actually funny? — LOLCANO';
    else if (route.name === 'search') title = route.q ? `Search “${route.q}” — LOLCANO` : 'Search the volcano — LOLCANO';
    else if (route.name === 'category') {
      const found = categories.find((category) => category.slug === route.slug);
      title = found ? `${found.name} — LOLCANO` : 'Vent not found — LOLCANO';
    } else if (route.name === 'notfound') title = 'Lost in the volcano — LOLCANO';
    document.title = title;
  }, [key, categories, route]);

  useEffect(() => {
    if (booting) return;
    const timer = window.setTimeout(() => {
      if (route.name === 'home' && route.jokeId) {
        const stage = document.getElementById('stage');
        if (stage) {
          stage.scrollIntoView({ block: 'start', behavior: 'auto' });
          return;
        }
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    }, 30);
    return () => window.clearTimeout(timer);
    // Only run when the route itself changes, not when meta reloads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, booting]);

  let main: React.ReactNode;
  switch (route.name) {
    case 'home':
      main = <HomePage meta={meta} categories={categories} refreshMeta={refreshMeta} route={route} />;
      break;
    case 'explore':
      main = <ExplorePage categories={categories} meta={meta} />;
      break;
    case 'category':
      main = <CategoryPage slug={route.slug} categories={categories} meta={meta} refreshMeta={refreshMeta} />;
      break;
    case 'search':
      main = <SearchPage q={route.q} categories={categories} refreshMeta={refreshMeta} />;
      break;
    case 'lab':
      main = <LabPage categories={categories} meta={meta} refreshMeta={refreshMeta} />;
      break;
    case 'judge':
      main = <JudgePage />;
      break;
    default:
      main = <NotFoundPage />;
  }

  return (
    <LaughProvider>
      <div className="app">
        <a href="#main" className="skip-link">
          Skip to the jokes
        </a>
        <TopBar meta={meta} route={route} />
        {booting && categories.length === 0 ? (
          <main id="main" className="boot-screen" aria-busy="true">
            <div className="boot-volcano" aria-hidden="true">
              🌋
            </div>
            <p className="boot-title">Warming up the volcano…</p>
            <p className="boot-sub">{bootError ? 'Taking the scenic route. Almost there.' : 'Loading jokes, vents, and judge opinions.'}</p>
          </main>
        ) : (
          main
        )}
        <Footer meta={meta} />
      </div>
    </LaughProvider>
  );
}
