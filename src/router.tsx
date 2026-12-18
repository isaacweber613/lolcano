import { useEffect, useState, type AnchorHTMLAttributes, type MouseEvent } from 'react';

export type Route =
  | { name: 'home'; jokeId?: number }
  | { name: 'explore' }
  | { name: 'category'; slug: string }
  | { name: 'search'; q: string }
  | { name: 'lab' }
  | { name: 'judge' }
  | { name: 'notfound' };

function parseRoute(pathname: string, search: string): Route {
  const path = pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search);
  if (path === '/') {
    const jokeParam = params.get('joke');
    const jokeId = jokeParam && /^\d+$/.test(jokeParam) ? Number(jokeParam) : undefined;
    return { name: 'home', jokeId };
  }
  if (path === '/explore') return { name: 'explore' };
  if (path === '/lab') return { name: 'lab' };
  if (path === '/judge') return { name: 'judge' };
  if (path === '/search') return { name: 'search', q: params.get('q') || '' };
  const categoryMatch = path.match(/^\/c\/([^/]+)$/);
  if (categoryMatch) return { name: 'category', slug: decodeURIComponent(categoryMatch[1]) };
  const jokeMatch = path.match(/^\/j\/(\d+)$/);
  if (jokeMatch) return { name: 'home', jokeId: Number(jokeMatch[1]) };
  return { name: 'notfound' };
}

function readRoute(): Route {
  return parseRoute(window.location.pathname, window.location.search);
}

export function navigate(to: string, options: { replace?: boolean; keepScroll?: boolean } = {}) {
  if (options.replace) {
    window.history.replaceState({}, '', to);
  } else {
    window.history.pushState({}, '', to);
  }
  window.dispatchEvent(new Event('lolcano:navigate'));
  if (!options.keepScroll) {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => readRoute());
  useEffect(() => {
    const sync = () => setRoute(readRoute());
    window.addEventListener('popstate', sync);
    window.addEventListener('lolcano:navigate', sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener('lolcano:navigate', sync);
    };
  }, []);
  return route;
}

type LinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & {
  to: string;
};

export function Link({ to, onClick, children, ...rest }: LinkProps) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!to.startsWith('/')) return;
    event.preventDefault();
    navigate(to);
  };
  return (
    <a href={to} onClick={handleClick} {...rest}>
      {children}
    </a>
  );
}
