import { JudgeConsole } from '../components/JudgeConsole';
import { Link } from '../router';

export function JudgePage() {
  return (
    <main id="main" className="page judge-page">
      <section className="page-hero judge-hero">
        <div className="page-hero-inner">
          <div className="page-hero-copy">
            <span className="section-sticker sticker-yellow">the blind judge</span>
            <h1>
              Your joke. <span className="scribble-word">No mercy.</span>
            </h1>
            <p>
              Every joke on LOLCANO gets scored by a blind AI judge before it reaches the stage. Now it’s your turn.
              The judge doesn’t know who wrote it, how hard you tried, or how much your mom liked it. It only knows
              whether it laughed.
            </p>
            <div className="judge-hero-points">
              <span>
                <span aria-hidden="true">🙈</span> No author context
              </span>
              <span>
                <span aria-hidden="true">⏱️</span> One brutally quick verdict
              </span>
              <span>
                <span aria-hidden="true">📝</span> One-line note, maximum honesty
              </span>
            </div>
          </div>
          <div className="judge-hero-art" aria-hidden="true">
            <span className="judge-art-emoji">⚖️</span>
            <span className="judge-art-bubble">objection!</span>
          </div>
        </div>
      </section>

      <section className="section judge-section">
        <div className="section-inner">
          <JudgeConsole />
          <div className="judge-rubric">
            <h2>How the judge decides</h2>
            <div className="rubric-grid">
              <div className="rubric-item rubric-a">
                <span className="rubric-emoji" aria-hidden="true">😐</span>
                <strong>0–4.9: Tough crowd</strong>
                <p>Confusing, familiar, or just a pun wearing a trench coat. Writers, go back to the lab.</p>
              </div>
              <div className="rubric-item rubric-b">
                <span className="rubric-emoji" aria-hidden="true">🙂</span>
                <strong>5–6.9: Mild smirk</strong>
                <p>The judge noticed the effort. It exhaled through its nose. That’s not enough to go live.</p>
              </div>
              <div className="rubric-item rubric-c">
                <span className="rubric-emoji" aria-hidden="true">😄</span>
                <strong>7–8.4: Solid snort</strong>
                <p>A real, involuntary laugh. The good stuff. This clears the 7.5 pass mark in the lab.</p>
              </div>
              <div className="rubric-item rubric-d">
                <span className="rubric-emoji" aria-hidden="true">💀</span>
                <strong>8.5–10: Certified killer</strong>
                <p>Most people laugh out loud. The judge had to put its gavel down and take a moment.</p>
              </div>
            </div>
            <p className="judge-rubric-foot">
              Want to see the judge in action on brand-new jokes?{' '}
              <Link to="/lab" className="text-link">
                Step into the Joke Lab <span aria-hidden="true">→</span>
              </Link>
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
