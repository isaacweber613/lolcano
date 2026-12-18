import { useEffect, useState, type FormEvent } from 'react';
import { apiPost, type JudgeResponse } from '../api';
import { Link } from '../router';

const EXAMPLES = [
  "My last boss said I was the most organized person he'd ever fired.",
  "I asked the waiter for a table by the window. He said, 'Sorry, all our tables are by the floor.'",
  'My phone dies at 20 percent, which is also how much patience I have left when someone says quick question.',
  'My cat has a favorite person, and it’s whoever is allergic to cats.',
];

const LOADING_LINES = [
  'Wiping the judge’s memory…',
  'Hiding your name, your face, and your feelings…',
  'Reading the joke once for fun…',
  'Reading it again for evidence…',
  'Deciding whether to laugh or take notes…',
  'Writing a brutally short verdict…',
];

const VERDICT_COPY: Record<string, { label: string; blurb: string; color: string }> = {
  killer: { label: 'Certified killer', blurb: 'That one actually got the judge.', color: '#FF4D2E' },
  solid: { label: 'Solid snort', blurb: 'A real laugh, not just a polite nod.', color: '#2ED3B7' },
  mild: { label: 'Mild smirk', blurb: 'The judge exhaled through its nose. Barely.', color: '#FFCE2B' },
  dead: { label: 'Tough crowd', blurb: 'The judge has seen better. It has also seen worse.', color: '#8E7AA8' },
};

export function JudgeConsole() {
  const [text, setText] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [result, setResult] = useState<JudgeResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lineIndex, setLineIndex] = useState(0);

  useEffect(() => {
    if (status !== 'loading') return;
    setLineIndex(0);
    const timer = window.setInterval(() => {
      setLineIndex((index) => (index + 1) % LOADING_LINES.length);
    }, 1500);
    return () => window.clearInterval(timer);
  }, [status]);

  async function judge(event: FormEvent) {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || status === 'loading') return;
    if (trimmed.length < 8) {
      setErrorMessage('Give the judge a full joke to work with.');
      setStatus('error');
      return;
    }
    setStatus('loading');
    setResult(null);
    setErrorMessage(null);
    try {
      const data = await apiPost<JudgeResponse>('/api/judge', { joke: trimmed });
      setResult(data);
      setStatus('done');
    } catch (error: any) {
      setErrorMessage(error?.message || 'The blind judge stepped out. Try again in a moment.');
      setStatus('error');
    }
  }

  const verdict = result ? VERDICT_COPY[result.verdict] || VERDICT_COPY.mild : null;
  const degrees = result ? Math.max(0, Math.min(10, result.score)) * 36 : 0;

  return (
    <div className="judge-console">
      <div className="judge-form-card">
        <div className="judge-card-head">
          <span className="lab-kicker">
            <span aria-hidden="true">⚖️</span> Blind Judge
          </span>
          <h2>Is your joke actually funny?</h2>
          <p>
            Paste a one-liner below. The judge sees only the joke. No author, no category, no hints, no mercy. It
            scores how likely someone is to actually laugh out loud, not just smile politely.
          </p>
        </div>

        <form onSubmit={judge}>
          <label className="sr-only" htmlFor="judge-joke">
            Your joke
          </label>
          <textarea
            id="judge-joke"
            className="judge-textarea"
            rows={4}
            maxLength={360}
            placeholder="Type your one-liner here…"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <div className="judge-form-foot">
            <span className="judge-char-count">{text.length}/360</span>
            <span className="judge-rule">One line. Under 360 characters. Clean enough for the group chat.</span>
          </div>

          <div className="judge-examples">
            <span className="judge-examples-label">Need a test subject?</span>
            <div className="judge-example-list">
              {EXAMPLES.map((example, index) => (
                <button
                  key={example}
                  type="button"
                  className="judge-example"
                  onClick={() => {
                    setText(example);
                    setStatus('idle');
                    setResult(null);
                  }}
                >
                  Try one {index + 1}
                </button>
              ))}
            </div>
          </div>

          <button type="submit" className="btn btn-judge" disabled={status === 'loading'}>
            {status === 'loading' ? (
              <>
                <span className="lab-spinner" aria-hidden="true" /> The judge is deliberating…
              </>
            ) : (
              <>
                Send it to the blind judge <span aria-hidden="true">⚖️</span>
              </>
            )}
          </button>
        </form>
      </div>

      <div className="judge-result-card" aria-live="polite">
        {status === 'idle' && (
          <div className="judge-idle">
            <div className="judge-gavel" aria-hidden="true">
              🔨
            </div>
            <h3>The judge is waiting.</h3>
            <p>It has already decided your joke is guilty of something. Your job is to change its mind.</p>
            <div className="judge-scale">
              <span>0–4.9 tough crowd</span>
              <span>5–6.9 mild</span>
              <span>7–8.4 solid</span>
              <span>8.5+ killer</span>
            </div>
          </div>
        )}

        {status === 'loading' && (
          <div className="judge-idle judge-loading">
            <div className="judge-gavel is-banging" aria-hidden="true">
              🔨
            </div>
            <h3>Court is in session.</h3>
            <p className="judge-loading-line">{LOADING_LINES[lineIndex]}</p>
            <small>No context. No favors. Just the joke.</small>
          </div>
        )}

        {status === 'error' && (
          <div className="judge-idle">
            <div className="judge-gavel" aria-hidden="true">
              🫠
            </div>
            <h3>The judge dropped its gavel.</h3>
            <p>{errorMessage}</p>
            <p className="judge-small-note">Your joke is still in the box. Give it another swing.</p>
          </div>
        )}

        {status === 'done' && result && verdict && (
          <div className="judge-verdict" style={{ ['--verdict-color' as string]: verdict.color }}>
            <div className="judge-verdict-top">
              <div
                className="judge-score-ring"
                style={{
                  background: `conic-gradient(${verdict.color} ${degrees}deg, rgba(255, 247, 232, 0.16) ${degrees}deg)`,
                }}
                aria-label={`Score: ${result.score.toFixed(1)} out of 10`}
              >
                <div className="judge-score-inner">
                  <span className="judge-score-big">{result.score.toFixed(1)}</span>
                  <span className="judge-score-out">/ 10</span>
                </div>
              </div>
              <div className="judge-verdict-copy">
                <span className="judge-verdict-tag">{verdict.label}</span>
                <h3>{verdict.blurb}</h3>
                <p className="judge-note">“{result.note}”</p>
              </div>
            </div>
            <blockquote className="judge-quoted-joke">“{result.joke}”</blockquote>
            <div className="judge-verdict-actions">
              <Link to="/lab" className="btn btn-judge">
                Forge a new joke in the lab <span aria-hidden="true">→</span>
              </Link>
              <Link to="/" className="btn btn-ghost judge-browse-link">
                Back to the jokes
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
