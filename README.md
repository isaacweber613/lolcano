# LOLCANO

**The internet's laugh volcano.** Fresh one-line jokes, judged blind, served hot.

Live site: https://lolcano.ynbsd6242.workers.dev

![LOLCANO home page](docs/screenshot-home.png)

LOLCANO is a public one-liner joke platform with a loud, sticker-covered arcade-zine look, a big red "Next joke" button, emoji reactions, a search bar that finds jokes and categories, a 1,101-vent category map, a Blind Judge that scores any joke you paste in, and a Joke Lab that invents brand-new one-liners with AI before a separate blind judge decides whether they are allowed onto the site.

## What is live right now

- **Live one-liners**: 207 handcrafted originals plus lab-grown jokes (the lab count grows as new drafts pass the judge; the live count on the site is the source of truth).
- **32-second tour video**: a silent screen recording of the live site at `/tour.mp4`, showing reactions, Explore search, a real Joke Lab forge, and a Blind Judge verdict. Recorded at 215 live one-liners.
- **1,101 categories**: 100 topics across 10 universes, each crossed with 10 vibes (Clean, Relatable, Absurd, Wholesome, Weird, Dark-ish, Short, For Kids, Punny, Clever), plus the Fresh from the Lab vent.
- **1 search bar**: instant top matches from the header; full results page across joke text and category names; separate client-side search on the Explore page for the category map.
- **Emoji reactions**: 😂 LOL, 🤣 Snort, 😏 Smirk, 💀 I'm dead. Counts are stored in D1, and reacting to consecutive jokes keeps a daily laugh streak alive.
- **Blind Judge** (`/judge`): paste a joke, get a score out of 10, a verdict, and a brutally short note. The judge sees only the joke text.
- **Joke Lab** (`/lab`): choose a topic and flavor (Clean, Weird, For kids), and the lab drafts up to three original one-liners with `@cf/openai/gpt-oss-120b`. A separate blind judge (`@cf/meta/llama-4-scout-17b-16e-instruct`) scores every draft. Drafts under **7.5** are rejected. Accepted jokes are deduplicated, added to D1, and go live immediately.
- **Shareable permalinks**: `/j/:id` renders share-specific title, description, and Open Graph tags, and opens the right joke on the stage. Copy and Share buttons are built into every joke card.
- **Keyboard play**: `Space` or `→` jumps to the next joke when you are not typing or focused on a control. `/` focuses the header search.
- **Responsive and reduced-motion aware**: tested at desktop and 390px mobile widths with no horizontal overflow.

## Status vs. the 10-million-joke goal

Let's be straight: **this version does not contain 10 million jokes.** It launched with 215 live, individually judged one-liners and a working pipeline that keeps growing them; the current live count is shown in the site header and footer.

A few things are true limits rather than missing effort:

1. **10 million is a data-generation and review problem, not a UI problem.** Storing 10M rows is easy; getting all of them through a model generator and independent blind judge, then checking each for duplicates, is not something a single build session can honestly finish.
2. **There is no way to prove a joke has never been told anywhere.** The pipeline checks for exact normalized duplicates inside LOLCANO and asks the generator to avoid common setups, clichés, and famous internet jokes. It does not search every joke site or prove absolute novelty. The site's own counts are real and are not padded to pretend otherwise.
3. **A model score is not a guarantee of laughter.** The blind judge is a useful, consistent filter and has been run on every live handcrafted joke and every lab joke. It is still a noisy estimate of humor, not a universal verdict.

What is here is the full experience around a high-quality first slice: the stage, reactions, streak, categories, search, lab, judge, sharing, and a deployment that can accept more rows. Scaling the dataset is the next engineering step, not an unfinished UI.

## How the judge and lab work

### Blind judge

Prompt lives in `worker/index.ts` (`buildJudgePrompt` and `judgeJoke`). The judge is asked to score 0–10 on how likely someone is to actually laugh out loud, weighting surprise, originality, clarity, and punch. It is told to be tough: 9–10 only for genuine laugh-out-loud jokes, 7–8 for a solid chuckle, 5–6 for a mild smile, and 0–4 for weak, confusing, or familiar jokes.

Every seed joke in `seed/joke-results.json` was scored through the same live `/api/judge` endpoint by `scripts/judge-seed.mjs`. The current handcrafted set averages **7.9/10**: 12 killers, 189 solid, 6 below 7. The weakest scorers from the first pass were rewritten and rescored before the final seed.

### DeepSeek forge

`scripts/deepseek-forge.mjs` is the active forge. Each pass rotates through the 100 topics crossed with three tones (Clean, Weird, For kids), asks DeepSeek (`deepseek-v4.1-flash-fast`) for one brand-new one-liner, checks it against every live joke, and then has a separate blind DeepSeek call score it. Only a score of 7.0 or higher is written to D1. The prompt and judge are deliberately strict: two of the first six drafts scored 5.0 and were rejected, while one at 7.0 was added.

The forge uses only the DeepSeek model configured in the local OpenCode provider. It never calls Workers AI. State lives in `seed/deepseek-state.json` and the run history in `seed/deepseek-log.jsonl` (both gitignored). Run one pass with `npm run forge`.

In this workspace, a T3 Code automation named **LOLCANO DeepSeek forge** runs the script every 10 minutes. The old Workers AI forge (`scripts/forge.mjs`, `npm run forge:workers`) and its automation are paused and must remain off unless the user explicitly approves resuming them; see `AGENTS.md`.

### Joke Lab

1. Frontend posts `{ topicSlug?, topic?, tone }` to `POST /api/lab`.
2. The Worker asks `gpt-oss-120b` for one brand-new, clean, one-sentence joke under 34 words, with no puns, no classic setups, and no known internet jokes. It retries with `gpt-oss-20b` if the first model returns no text.
3. The draft is cleaned, length-checked, profanity-checked, checked against common cliché openers, and normalized for a D1 duplicate check.
4. The blind judge scores it. If it is below 7.5, the Worker generates another draft (three attempts max).
5. On 7.5+, the joke is saved to `jokes` with `source = 'lab'`, tagged into `fresh-lab` and any matching topic/vibe vents, and returned to the page. Rejected requests return the judge's draft scores and never touch the live feed.

## Stack

- **Frontend:** React 19 + Vite 8, hand-built CSS (no UI kit), self-hosted Shrikhand and DM Sans fonts.
- **Hosting/API:** Cloudflare Workers with Workers Static Assets. One Worker serves the built `dist/` and handles `/api/*` plus `/j/*` share previews.
- **Database:** Cloudflare D1 (`lolcano-db`) with `jokes`, `categories`, and `joke_categories`.
- **AI:** Cloudflare Workers AI binding (`AI`). No API keys are shipped to the browser.
- **No analytics, no trackers, no accounts.** Reactions are anonymous counters; streak and reacted state live in `localStorage`.

### Data model

- `jokes`: id, text, normalized text, source (`handcrafted` or `lab`), tone, judge score/verdict/note, four reaction counters, shares, hot score, active flag, created_at.
- `categories`: slug, name, emoji, universe, kind (`topic`, `vibe`, `lab`), parent topic, vibe, description.
- `joke_categories`: many-to-many mappings so a joke can appear in its topic vents and topic × vibe combinations.

## Project layout

```text
src/
  App.tsx                 app shell, routing, titles, boot screen
  api.ts                  types + fetch helpers
  router.tsx              History API router and Link
  laugh.tsx               daily laugh streak context
  styles.css              all site styling and responsive rules
  components/
    TopBar.tsx            brand, search with live suggestions, nav, streak
    Volcano.tsx           hand-drawn SVG mascot
    JokeStageFeed.tsx     feed buffer, reactions, share/copy, keyboard, prefetch
    LabConsole.tsx        topic/tone controls, generation states, accepted/rejected cards
    JudgeConsole.tsx      textarea, verdict ring, score rubric copy
    Footer.tsx
  pages/
    Home.tsx, Explore.tsx, Category.tsx, Search.tsx, Lab.tsx, Judge.tsx
worker/
  index.ts                Worker API, D1 helpers, blind judge, lab pipeline, /j/:id meta
seed/
  jokes.mjs               the 207 handcrafted originals (source of truth)
  snapshot.json           generated seed snapshot
  judge-results.json      live blind-judge results for the handcrafted set
scripts/
  categories.mjs          the 10 universes × 10 topics × 10 vibes map
  build-seed.mjs          validates jokes and writes seed/seed.sql
  judge-seed.mjs          scores every seed joke through /api/judge, writes seed/judged.sql
  deepseek-forge.mjs      one pass of the active DeepSeek-only forge (strict blind judge, 7.0+)
  forge.mjs               paused legacy Workers AI forge, kept for reference only
public/
  fonts/, favicon.svg, og.png, og.svg, tour.mp4, robots.txt, sitemap.xml, site.webmanifest
emails/
  launch.html, launch.txt  styled launch email + plain-text version
```

`seed/seed.sql` and `seed/judged.sql` are generated and gitignored; `seed/seed.sql` is produced by `build-seed.mjs`, and `judged.sql` by `judge-seed.mjs`.

## API

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/health` | health check |
| GET | `/api/meta` | live counts, lab count, average judge score, reactions |
| GET | `/api/categories` | all 1,101 categories with live joke counts |
| GET | `/api/feed?sort=hot\|fresh\|random\|top&limit=&offset=&category=&q=&source=` | feed, category filter, text/category search |
| GET | `/api/joke/:id` | one joke + category chips |
| POST | `/api/react` | `{ id, type: laugh\|snort\|smirk\|dead\|share }` increments a counter and updates hot score |
| POST | `/api/judge` | `{ joke }` → blind score, verdict, note |
| POST | `/api/lab` | `{ topicSlug?, topic?, tone }` → accepted live joke or rejected draft scores |

## Local development

```bash
npm install
npm run worker:dev        # Worker API on 127.0.0.1:8787 (local D1 + remote AI)
npm run dev               # Vite dev server on 127.0.0.1:5173, proxies /api to the Worker
npm run build             # type-check frontend + Worker, build dist/
npm run deploy            # build + wrangler deploy
```

### Rebuilding the seed database

```bash
node scripts/build-seed.mjs
wrangler d1 execute lolcano-db --remote --file=seed/seed.sql
node scripts/judge-seed.mjs
wrangler d1 execute lolcano-db --remote --file=seed/judged.sql
```

`judge-seed.mjs` hits the deployed Worker, so run it after `npm run deploy` or point `LOLCANO_URL` at a local dev server.

## Design notes

- Palette: paper `#FFF7E8`, ink plum `#2A1640`, hot lava `#FF4D2E`, sun `#FFD23F`, bubblegum `#FF8FB3`, aqua `#2ED3B7`, sky `#3F6BFF`.
- Type: Shrikhand for big loud type; DM Sans for everything readable.
- The volcano mascot is inline SVG, not an image asset. The ticker, sticker tape, hard offset shadows, rotated chips, and bold section bands carry the site's identity.
- Accessibility: skip link, semantic landmarks, focus-visible rings, `aria-live` on the stage and lab/judge outputs, `aria-pressed` on reactions, reduced-motion handling, no horizontal overflow at 390px.

## Fonts

Shrikhand and DM Sans are self-hosted from Google Fonts under the SIL Open Font License.

## GitHub

https://github.com/isaacweber613/lolcano
