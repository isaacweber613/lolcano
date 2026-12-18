import { useEffect, useState, type FormEvent } from 'react';
import { apiPost, type Category, type Joke, type JudgeResult, type LabResponse } from '../api';

type Props = {
  topics: Category[];
  initialTopicSlug?: string;
  initialCustomTopic?: string;
  onAccepted?: (joke: Joke, judge: JudgeResult) => void;
  onMetaRefresh?: () => void;
  onPlayJoke?: (joke: Joke) => void;
};

const TONES = [
  { id: 'clean', label: 'Clean', emoji: '✨', hint: 'Group-chat safe' },
  { id: 'weird', label: 'Weird', emoji: '👽', hint: 'Absurd & unexpected' },
  { id: 'kids', label: 'For kids', emoji: '🧒', hint: 'Silly, not scary' },
] as const;

const LOADING_LINES = [
  'Warming up the joke machine…',
  'Rejecting the obvious puns…',
  'Sharpening a twist…',
  'Checking it against every joke already on LOLCANO…',
  'Handing it to the blind judge…',
  'Waiting for the judge to stop taking notes…',
  'Polishing the punchline…',
];

const FALLBACK_TOPIC_SLUGS = ['work', 'dogs', 'coffee', 'dating', 'phones', 'kids', 'dinosaurs', 'pizza'];

export function LabConsole({
  topics,
  initialTopicSlug,
  initialCustomTopic,
  onAccepted,
  onMetaRefresh,
  onPlayJoke,
}: Props) {
  const [topicSlug, setTopicSlug] = useState(initialTopicSlug || '');
  const [customTopic, setCustomTopic] = useState(initialCustomTopic || '');
  const [tone, setTone] = useState<'clean' | 'weird' | 'kids'>('clean');
  const [status, setStatus] = useState<'idle' | 'loading' | 'accepted' | 'rejected' | 'error'>('idle');
  const [result, setResult] = useState<LabResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lineIndex, setLineIndex] = useState(0);

  const topicBySlug = new Map(topics.map((topic) => [topic.slug, topic]));
  // If the lab was opened from an empty category like "AI Jokes for Kids", make sure that
  // topic shows up as a selected chip even if it is not one of the usual quick picks.
  const quickSlugs =
    topicSlug && !FALLBACK_TOPIC_SLUGS.includes(topicSlug) ? [topicSlug, ...FALLBACK_TOPIC_SLUGS] : FALLBACK_TOPIC_SLUGS;
  const quickTopics = quickSlugs.map((slug) => topicBySlug.get(slug)).filter(
    (topic): topic is Category => Boolean(topic)
  );

  useEffect(() => {
    if (status !== 'loading') return;
    setLineIndex(0);
    const timer = window.setInterval(() => {
      setLineIndex((index) => (index + 1) % LOADING_LINES.length);
    }, 1700);
    return () => window.clearInterval(timer);
  }, [status]);

  async function forge(event: FormEvent) {
    event.preventDefault();
    if (status === 'loading') return;
    setStatus('loading');
    setResult(null);
    setErrorMessage(null);
    try {
      const data = await apiPost<LabResponse>('/api/lab', {
        topicSlug: topicSlug || undefined,
        topic: topicSlug ? undefined : customTopic.trim() || undefined,
        tone,
      });
      setResult(data);
      if (data.accepted && data.joke && data.judge) {
        setStatus('accepted');
        onMetaRefresh?.();
        onAccepted?.(data.joke, data.judge);
      } else {
        setStatus('rejected');
      }
    } catch (error: any) {
      setErrorMessage(error?.message || 'The joke lab is catching its breath. Try again in a moment.');
      setStatus('error');
    }
  }

  const acceptedJoke = status === 'accepted' ? result?.joke : undefined;
  const acceptedJudge = status === 'accepted' ? result?.judge : undefined;

  return (
    <section className="lab-console" aria-labelledby="lab-heading">
      <div className="lab-head">
        <div>
          <span className="lab-kicker">
            <span aria-hidden="true">🧪</span> Fresh from the lab
          </span>
          <h2 id="lab-heading">Brand-new jokes, judged before they reach you.</h2>
        </div>
        <p className="lab-sub">
          The lab invents a one-liner on the spot. Then a blind AI judge scores it with zero mercy. Anything under a
          7.5 never leaves the building. Accepted jokes go live on the site instantly.
        </p>
      </div>

      <div className="lab-grid">
        <form className="lab-form" onSubmit={forge}>
          <div className="lab-field">
            <label className="lab-label" htmlFor="lab-topic">
              Give it a topic <span className="lab-optional">(optional)</span>
            </label>
            <input
              id="lab-topic"
              className="lab-input"
              type="text"
              maxLength={48}
              placeholder="e.g. sock puppets, Mondays, the moon…"
              value={customTopic}
              onChange={(event) => {
                setCustomTopic(event.target.value);
                if (event.target.value.trim()) setTopicSlug('');
              }}
            />
            <div className="lab-quick-topics" aria-label="Quick topics">
              {quickTopics.map((topic) => (
                <button
                  key={topic.slug}
                  type="button"
                  className={`lab-topic-chip ${topicSlug === topic.slug ? 'is-selected' : ''}`}
                  aria-pressed={topicSlug === topic.slug}
                  onClick={() => {
                    setTopicSlug((prev) => (prev === topic.slug ? '' : topic.slug));
                    setCustomTopic('');
                  }}
                >
                  <span aria-hidden="true">{topic.emoji}</span> {topic.name}
                </button>
              ))}
            </div>
          </div>

          <fieldset className="lab-field lab-tone-field">
            <legend className="lab-label">Pick a flavor</legend>
            <div className="lab-tones">
              {TONES.map((item) => (
                <label key={item.id} className={`lab-tone ${tone === item.id ? 'is-selected' : ''}`}>
                  <input
                    type="radio"
                    name="lab-tone"
                    value={item.id}
                    checked={tone === item.id}
                    onChange={() => setTone(item.id)}
                  />
                  <span className="lab-tone-emoji" aria-hidden="true">
                    {item.emoji}
                  </span>
                  <span className="lab-tone-text">
                    <strong>{item.label}</strong>
                    <small>{item.hint}</small>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="lab-submit-row">
            <button type="submit" className="btn btn-lab" disabled={status === 'loading'}>
              {status === 'loading' ? (
                <>
                  <span className="lab-spinner" aria-hidden="true" /> Forging…
                </>
              ) : (
                <>
                  Forge a fresh joke <span aria-hidden="true">⚡</span>
                </>
              )}
            </button>
            <span className="lab-threshold">
              Pass mark: <strong>7.5 / 10</strong> from the blind judge
            </span>
          </div>
        </form>

        <div className="lab-output" aria-live="polite">
          {status === 'idle' && (
            <div className="lab-placeholder">
              <div className="lab-placeholder-badge" aria-hidden="true">
                ⚖️
              </div>
              <h3>Nothing gets in unless it earns a laugh.</h3>
              <p>
                Pick a topic or type your own, then hit the button. We write a draft, the blind judge scores it, and
                we repeat until something actually lands.
              </p>
              <div className="lab-placeholder-meter">
                <span>😐 0–4.9 rejected</span>
                <span>🙂 5–6.9 close</span>
                <span>😄 7.5+ goes live</span>
              </div>
            </div>
          )}

          {status === 'loading' && (
            <div className="lab-loading">
              <div className="lab-loading-orbs" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
              <p className="lab-loading-line">{LOADING_LINES[lineIndex]}</p>
              <small>Most drafts get rejected. That is the point.</small>
            </div>
          )}

          {status === 'accepted' && acceptedJoke && acceptedJudge && (
            <div className="lab-result lab-result-accepted">
              <div className="lab-result-top">
                <span className="lab-stamp lab-stamp-pass">
                  <span aria-hidden="true">✓</span> Passed the blind judge
                </span>
                <span className="lab-score">
                  {acceptedJudge.score.toFixed(1)}
                  <small>/10</small>
                </span>
              </div>
              <p className="lab-joke-text">“{acceptedJoke.text}”</p>
              <p className="lab-judge-note">
                <strong>Blind judge:</strong> {acceptedJudge.note}
              </p>
              <div className="lab-result-actions">
                {onPlayJoke && (
                  <button type="button" className="btn btn-next" onClick={() => onPlayJoke(acceptedJoke)}>
                    Put it on stage <span aria-hidden="true">↑</span>
                  </button>
                )}
                <span className="lab-saved">
                  Live on the site <span aria-hidden="true">•</span> No. {acceptedJoke.id}
                </span>
              </div>
            </div>
          )}

          {status === 'rejected' && result && (
            <div className="lab-result lab-result-rejected">
              <div className="lab-result-top">
                <span className="lab-stamp lab-stamp-reject">
                  <span aria-hidden="true">✕</span> Rejected by the blind judge
                </span>
                {typeof result.bestScore === 'number' && result.bestScore > 0 && (
                  <span className="lab-score lab-score-low">
                    best {result.bestScore.toFixed(1)}
                    <small>/10</small>
                  </span>
                )}
              </div>
              <p className="lab-reject-message">{result.message}</p>
              {result.tried && result.tried.length > 0 && (
                <p className="lab-tried">
                  Draft scores: {result.tried.map((attempt) => attempt.score.toFixed(1)).join(', ')}. Nothing got past
                  7.5. Not today, mediocre jokes.
                </p>
              )}
            </div>
          )}

          {status === 'error' && (
            <div className="lab-result lab-result-rejected">
              <div className="lab-result-top">
                <span className="lab-stamp lab-stamp-reject">
                  <span aria-hidden="true">!</span> Lab hiccup
                </span>
              </div>
              <p className="lab-reject-message">{errorMessage}</p>
              <p className="lab-tried">Your topic is still set. Hit the forge button again in a moment.</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
