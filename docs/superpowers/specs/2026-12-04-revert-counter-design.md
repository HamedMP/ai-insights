# "Revert that" counter — design

## Intent

A recap slide counting how often the person told an agent to undo its work. One honest, slightly
embarrassing number lands harder than any token total. Local report only for now.

## Goals / non-goals

- Goal: a default slide, "Revert that", right after "Manners", in all three card styles (sticker, pop, panel).
- Non-goal: the share link, `/share`, profiles, the leaderboard. No payload change, no `site/` change.
- Non-goal: a finding or a tip. This is a punchline, not advice.
- Anti-goal: counting prompts the person did not type (agent-driven sessions, slash commands, templates),
  or counting "revert" inside pasted code.

## Approaches

1. **Own slide after Manners** (picked). Gives the number room to land.
2. Badge on the Manners slide, like "sorries". Cheaper, but buried among other stickers.
3. A line in the report body or a finding. Reads as advice, not a punchline, and skips the deck.

## What counts

A voice prompt (same filter as the other voice stats: `isVoice`, not `isAgentDriven`), run through
`plainText` so code spans, fenced code, tags and links are dropped, then matched case-insensitively,
counted once per prompt, against a fixed list:

- `revert` as a word (revert, reverting; not "reverted", which usually reports history)
- `undo` + that / this / it / those / these / everything / all / the changes / your changes
- `roll` / `rolled` + optional it / that / this / everything / all + `back`, and `rollback`
- `put` + it / that / this / them / everything + `back`

"Don't revert" still counts. It's a joke stat, and a negation rule would cost more than it fixes.

## Data

`RecapVoice.reverts?: { prompts: number; sessions: number; peakDay: { day: string; prompts: number } | null }`
— optional and additive, built in `src/analysis/recap/voice.ts`. The day uses the recap clock's time zone,
so `buildVoice` gets an optional `day(timestamp)` function. No prompt text is stored.
`src/schema/types.ts` changes on purpose; the PR says why. `RECAP_VERSION` stays 1, because the field is
additive like `thinking`.

`src/render/view.ts` cleans it into `D.voice.reverts` (null when missing).

## The slide

```
[tape] revert that
  47
  times you said "revert"
  1 in 38 prompts · in 19 sessions
  worst day: 9 on Nov 3
```

- id `reverts`, title "Revert that". It goes into `CARD_IDS` after `manners` (engine.js, view.ts, panel's
  `ORDER`, docs/card-styles.md: 21 → 22 required ids). Only the three built-in styles exist, so a required
  card breaks no one.
- Shown when `voice.prompts >= 10` and `reverts.prompts >= 1`. One revert reads as "Just once." and gets
  a different quip.
- Quip by rate, fixed wording only, for example "Trust issues." when it's at least 1 in 20 prompts.
  The builder picks the final lines.
- The worst-day line appears only when the peak day has 2 or more.

## Tests (first)

- `tests/analysis/recap/`: each phrase counts; it counts once per prompt; code spans, slash commands,
  templates and agent-driven sessions don't count; "reverted" doesn't count; sessions and the peak day
  are right in a non-UTC time zone.
- `tests/render/view.test.ts`: cleaning and the availability rule.
- `tests/render/deck.test.ts` already checks that every style draws every id, so the new card is covered there.
- Share-link tests stay unchanged: the slide is not in `CARD_KEYS`.

## Left to the builder

Colours and layout per style, the quip wording, and the slide duration (about 6500 ms like its neighbours).
Run the deck audit fixtures (`docs/card-styles.md`) for overlap at scale.
