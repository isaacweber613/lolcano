import { formatCount, type Meta } from '../api';
import { Link } from '../router';

export function Footer({ meta }: { meta: Meta | null }) {
  return (
    <footer className="site-footer">
      <div className="footer-top">
        <div className="footer-brand">
          <Link to="/" className="footer-logo">
            LOLCANO
          </Link>
          <p>One-liners forged fresh, judged blind, and served hot. No recycled jokes. No chicken-crossing-the-road nonsense.</p>
          <span className="footer-sticker">laugh responsibly</span>
        </div>
        <div className="footer-col">
          <h3>Laugh</h3>
          <Link to="/">The stage</Link>
          <Link to="/explore">Explore vents</Link>
          <Link to="/lab">The Joke Lab</Link>
          <Link to="/judge">Blind Judge</Link>
        </div>
        <div className="footer-col">
          <h3>The volcano, right now</h3>
          <p>
            {meta ? formatCount(meta.jokes) : '—'} live one-liners
            <br />
            {meta ? formatCount(meta.activeCategories) : '—'} active vents of {meta ? formatCount(meta.categories) : '1,101'}
            <br />
            {meta ? meta.avgScore.toFixed(1) : '—'} average blind-judge score
          </p>
        </div>
        <div className="footer-col">
          <h3>How it works</h3>
          <p>
            Hand-picked originals plus lab-grown drafts. Every joke is written in one line, checked for duplicates,
            and scored blind. If it’s not funny, it doesn’t make the cut.
          </p>
        </div>
      </div>
      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} LOLCANO. Made with too much coffee and a very dramatic volcano.</span>
        <a href="https://github.com/isaacweber613/lolcano" target="_blank" rel="noreferrer">
          See the code on GitHub <span aria-hidden="true">↗</span>
        </a>
      </div>
      <div className="footer-watermark" aria-hidden="true">
        LOLCANO
      </div>
    </footer>
  );
}
