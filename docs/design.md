# Design

One look, defined once, used on every screen. Slate neutrals, a blue accent, Inter and JetBrains Mono, 2px corners, 1px borders and no
shadows, dense enough for study and large enough for a phone. The tokens are in `web/src/styles/tokens.css`; read that file for values.

Rules marked **[checked]** fail `pnpm test` (`web/src/design.test.ts`). The rest are judged
in review by the design reviewer (`.claude/agents/design-reviewer.md`).

## Tokens

- Every colour, text size, weight, radius and named size is a CSS variable in `tokens.css`,
  in one light set (`:root`) and one dark set (`.dark`). `web/src/index.css` gives each its
  Tailwind class and removes Tailwind's own colours, text sizes, weights, radii, shadows and
  screen breakpoints, so an off-system class (`bg-red-500`, `text-xl`, `md:`) does not exist.
- No colour written in a `.ts` or `.tsx` file, no inline `style`, no arbitrary value
  (`w-[13px]`), no `dark:` and no `!`. **[checked]** Light and dark are two value sets for the
  same names; a component never branches on the theme.
- A look shared by several components is a component class in `index.css` (`panel-surface`,
  `button-shape`, `text-field`, `link`, `group-label`, `panel-footer`, `cell-label`,
  `split-columns`, `scroll-fade`), never copied between files.
- Adding a token is a design change: say so in the commit, and add it here.

| Role | Tokens | Use |
|---|---|---|
| Surfaces | `background`, `panel`, `panel-raised` | page, panels, hover and pressed: three levels |
| Lines | `border` | every divider and outline, 1px |
| Text | `foreground`, `muted-foreground` | two levels |
| Accent | `accent` | selection, focus, links, and the one primary action of a view |
| Danger | `danger`, `danger-fill` | something that failed, and the button that destroys something |
| Grade | `tone-good`, `tone-ok`, `tone-ok-fill`, `tone-bad`, `tone-bad-fill` | how an answer was judged; always a mark and a word, in a `Badge` |
| Actions | `act-fold`, `act-passive`, `act-bet-1…4` | a poker action, in charts and beside its name; nothing else |
| Ramp | `ramp-1…5`, `ramp-ink-low`, `ramp-ink-high` | the range grid's EV and equity views only: five steps of one hue, and the text on them |
| Suits | `suit-s/h/d/c` | a playing card only |

- The colour sets are separate. No action colour for a grade, no accent on a chart series, no
  `danger` for a bad answer's text.
- Colour is never the only signal. An action colour sits beside the action's name; a grade is
  a mark of its own shape (circle, diamond, square) and a word; a wide gap carries its mark.
- The action colours pass the dataviz palette validator for colour-blind separation on
  `panel` in both themes. Re-run it before changing one.

## Layout

- One shell (`web/src/shell`): a top bar that switches area, and the page under it. A page
  draws no chrome of its own. Each page has one `h1`, which the shell writes.
- One fluid layout from 320px wide. There are no screen breakpoints; the page reflows by its
  own width at two sizes, `@compact:` (640px) and `@roomy:` (896px), written only in the
  shell, a page's own layout and the charts. **[checked]** Nothing scrolls sideways except a
  row marked `scroll-fade`.
- A page is a column of panels, 8px apart. A panel is `Panel`: header (title, note, actions),
  body, and a footer that says where its figures came from or where they are kept.
- Headline figures go in a `KpiRow`, four at most.
- The control a thumb uses most (an answer, Next hand, Sign in) is `touch` height, 44px.
  Everything else is `row` height, 32px. The one exception is a cell of the range grid,
  which is as large as 13 across the screen allows.

## Type

- Sizes: 11 (labels, table headers), 13 (base), 16 (text you type into, and the Trainer's
  answers), 20 (headline figures and large cards). Weights 400, 500, 600. No others.
- Every number is mono with tabular figures, right-aligned in a column, with its unit beside
  it in muted text or in the column's header. A number without a unit is a defect.
- No uppercase. **[checked]** Sentence case everywhere.
- A number becomes text in `web/src/lib/format.ts` or `pct` in `lib/poker.ts`: a real minus
  sign, never `-0.00`, and a missing value is `–`, never zero.

## Components

- Primitives live in `web/src/components/ui`, one file each. Add one there; never restyle one
  where it is used. A `className` on a primitive is for placement only.
- One primary button per view. `danger` is only the confirming button of an action that
  destroys something, which asks once in place (no browser dialog).
- Icons come only from `components/ui/icon.tsx` (Lucide, 16px, 1.5 stroke). **[checked]**
- A data view has its states from the shared components: `Skeleton` while loading,
  `EmptyState` with what to do next, `ErrorState` with "Try again". No bare spinner.
- Focus is always visible: a 2px accent ring, inside the element, outside a filled button.
  The range grid is one Tab stop and the arrow keys move in it.
- Motion: 150ms on hover and press only, and none under reduced motion.

## Charts

- Drawing happens only in `components/charts`, as SVG. **[checked]** A strategy is a
  `StrategyBar`; the 13 by 13 range is a `RangeGrid`. Nothing chart-like is built from `div`s.
- Action colours are assigned by the action, not its position: fold, check or call, then bets
  from smallest to largest (`slotsOf` in `components/charts/actions.ts`). A lone bet is always
  the second bet colour.
- Every chart with two or more actions has an `ActionLegend`. Above the range grid the legend
  is also the readout: the whole range, or the hand under the pointer. No floating tooltip.
- The EV and equity views use five steps of one hue, listed under the grid with their values.

## Words

- Say what a thing is in plain words. A button says what happens: "Next hand", "Save
  reading", "Clear all progress".
- An empty or failed state says what is the case and what to do.
- Never copy another product's wording, branding or look.
