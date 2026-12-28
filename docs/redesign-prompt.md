# Redesign brief

A brief for a multi-agent run that redesigns the web app in `web/`. It has two phases with a
stop between them, because the look is the owner's choice. Run phase 1, show the owner the
directions, and run phase 2 only once they have picked one.

## The product

A study tool for no-limit hold'em, used by one amateur player and a few friends, on a phone
as often as a laptop. Three jobs: read a solved decision (Study: a 13 by 13 grid of hands
coloured by how often each action is taken, an action tree to step through, cards, a few
figures), drill it (Trainer: a hand is dealt, pick an action, get graded, next hand), and see
where you lose (Progress, My hands, Compare).

The owner's verdict on the current look: ugly. It is a dense slate-and-blue internal
dashboard. It should feel like something made for studying a card game: confident, calm, a
pleasure to drill on a phone for twenty minutes.

## What stays fixed

- Stack: React 19, Vite, TypeScript, Tailwind v4, TanStack Router and Query, pnpm, vitest,
  oxlint. Folder layout `shell > features/<name> > components > lib`.
- Behaviour, data, routes and URL state. This is a redesign, not a rewrite of features.
  `pnpm typecheck && pnpm lint && pnpm test && pnpm build` pass at every gate.
- Works from 320px wide, in light and dark, by keyboard and screen reader. Touch targets at
  least 44px. Inputs at least 16px on phones.
- Action colours stay distinguishable for colour-blind readers; check any new palette with
  a validator, do not judge it by eye.
- Never copy the look, layout, branding or content of any poker product.
- Colours, sizes and type come only from tokens; shared components live in
  `web/src/components/ui`; charts only in `web/src/components/charts`.

## What changes

`docs/design.md`, `web/src/styles/tokens.css`, `web/src/index.css` and
`web/src/design.test.ts` describe and enforce the current look (2px corners, no shadows, one
type size ladder). They are to be rewritten for the chosen direction, keeping the idea that
rules a machine can check are checked by `pnpm test`.

## Phase 1: directions (stop when done)

1. **Research, in parallel.** One agent each, public web only, each returning a short cited
   report:
   - How the best current interfaces for dense study and training tools are built (chess
     trainers, language apps, analysis tools, Linear, Raycast): what specifically makes each
     good.
   - Typography and colour: font pairings that suit figures and cards, OKLCH token
     generation for light and dark, contrast.
   - Motion and feedback for a quiz loop that is repeated hundreds of times: what to animate
     and what must stay instant.
   - Phone-first layout for a 13 by 13 grid and a fixed answer area.
2. **Write `PRODUCT.md`** (who it is for, the three jobs, what it must never feel like).
3. **Three directions.** Three agents, each blind to the others, each in its own worktree,
   each given a different stance (for example: quiet and editorial; tactile, like a card
   table; sharp and instrument-like). Each redesigns the Study screen and the Trainer
   question-and-feedback screen only, with its own tokens, and captures screenshots at
   375px and 1280px, light and dark.
4. **Critique.** A separate critic agent scores each direction from its screenshots on four
   criteria, the first two weighted double: design quality (one coherent identity),
   originality (no template or library defaults), craft, and function (the grid is still
   readable, the answer is still one tap). It may not see the code.
5. **Stop.** Publish one page with the twelve screenshots per direction side by side and
   the critic's scores, and ask the owner to pick or mix. Change nothing on `main`.

## Phase 2: build (only after the owner picks)

1. **Design system first, one agent.** Rewrite `docs/design.md`, the tokens (primitive,
   semantic, component layers, generated in OKLCH for both themes) and every primitive in
   `components/ui` and `components/charts`. Update `design.test.ts` to the new rules. Freeze
   it: after this step no other agent may add a colour, radius, size or font.
2. **Screens in parallel, one agent per screen, each in its own worktree:** shell and
   sign-in, Study, Trainer, Progress, My hands, Compare. They compose primitives only. If a
   primitive is missing they ask the design-system agent; they do not make their own.
3. **Review gate per screen.** A critic agent that did not write the screen looks at
   screenshots at 320, 375, 768 and 1280px in both themes, scores the four criteria, and
   lists findings with a rule, a file and line, and a fix. Loop until it passes, at most
   five rounds. A second agent tries to refute each finding before it is acted on.
4. **Whole-app pass.** One agent walks every screen in a real browser for consistency,
   keyboard order, focus, reduced motion, and overflow at 320px.
5. **Lock it in.** Add screenshot tests for each screen so later changes cannot drift.
6. **Report** what changed, what was left, and what was not verified. Do not deploy and do
   not push; the owner does that.

## Craft rules to hold the work to

- Motion: 100 to 150ms for small feedback, at most 300ms for anything; exits faster than
  entrances; ease-out; only `transform` and `opacity`; nothing animated on the answer
  buttons or grid hover, which are used hundreds of times a session; honour reduced motion.
- Figures: tabular numerals everywhere two numbers can be compared.
- Depth by lightness steps first; where shadows are used, two layers.
- One deliberate type pairing, chosen for the direction, not a default.
- Empty, loading and error states are designed, not left over.
- The grade after an answer is the emotional centre of the Trainer: it should be the
  clearest, best-made moment in the app.

## Patterns worth learning from

From a review of how the leading commercial study tool lays out the same jobs. These are
ideas to weigh, not a look to copy: its colours, layout, wording and branding stay its own.

What our current screens get wrong by comparison: many small bordered panels with headings,
small figures, and data explained in labels and sentences. In the stronger pattern, colour
carries the data and the number that matters is very large.

- **The line is one strip.** Every seat or step is a chip showing who, their stack and what
  they did. Opening a chip lists that player's options; choosing a later player's action
  fills in the folds before it. One control replaces our button row plus "Follow an action".
- **The grid is the page.** It fills its half of the screen edge to edge. Pointing at a
  square enlarges it in place with its figures; hands not in the range are dimmed text on
  the background, not empty boxes.
- **Actions are large tiles.** One tile per action in its colour, the percentage in the
  largest type on the screen, combos small, a thin proportion bar beneath.
- **A hand's combos show at once**, as coloured tiles, on pointing. No click, no table.
- **Choosing cards is a 4 by 13 grid** coloured by suit, with a random pick.
- **The trainer is a table, not a form.** Seats, stacks and chips around a table; wide
  answer buttons in the action colours. After the answer: a score, a verdict in two words,
  the other hands turned over, and "Repeat hand" beside "Next hand".
- **Progress is one score first**, a line over time, and grade buckets (five steps from best
  to blunder), then a row per kind of pot.
- **A hand list is one dense row per hand**: small cards, the board, and each street's
  actions as coloured letters.
- **People set their own action colours, card style and hotkeys.** One key switches figures
  between share of pot and big blinds.

Where to do better than it:

- Work in light as well as dark.
- Never rely on colour alone: red, green and blue fills need a second cue.
- Nothing scrolls off the edge of the line strip; on a phone it wraps or collapses.
- Say what a figure is in plain words; no unexplained abbreviations.

## Useful tools, if installed

The frontend-design and dataviz skills, a browser tool for screenshots, and the repo's
`design-reviewer` agent (to be updated with the new rules). Optional third-party skills the
owner may choose to install from their canonical repositories: Impeccable (`critique`,
`audit`, `polish`, and its anti-pattern detector) and Emil Kowalski's design-engineering
skills. Do not install anything without the owner's say.
