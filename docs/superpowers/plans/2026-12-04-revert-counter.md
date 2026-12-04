# "Revert that" counter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Count the prompts in which the person told an agent to undo its work, and show the count on a default "Revert that" slide after "Manners".

**Architecture:** `buildVoice` gains a `reverts` count (prompts, sessions, peak day in the report zone). `recapView` cleans it into `D.voice.reverts`. A new required card id `reverts` is drawn by all three styles.

**Tech Stack:** TypeScript (strict, ESM), Vitest, plain JS card styles.

**Spec:** `docs/superpowers/specs/2026-12-04-revert-counter-design.md`

## Global Constraints

- Local report only: do not touch `sharelink.js` `CARD_KEYS`, `site/`, or the share payload.
- Never store or render prompt text. Only counts and a `YYYY-MM-DD` day.
- No new dependencies. `RECAP_VERSION` stays 1.
- Slide copy is fixed wording plus numbers.

## Review Focus

1. Revert words inside backticks or fenced code: must not count (`plainText` strips them). Test in Task 1.
2. A prompt with two phrases ("revert that, undo it"): counts once. Test in Task 1.
3. A report from before this change (no `voice.reverts` in the data): the view gives `null` and the card is unavailable, with no throw. Test in Task 2.
4. Late-evening prompts in a non-UTC zone: the peak day uses the report zone. Test in Task 1.
5. "reverted" / "irreversible" / "prevert": no count. Test in Task 1.

---

### Task 1: Count reverts in the recap

**Files:**
- Modify: `src/schema/types.ts` (`RecapVoice`)
- Modify: `src/analysis/recap/text.ts` (add `isRevert`)
- Modify: `src/analysis/recap/voice.ts`, `src/analysis/recap/index.ts:168`
- Test: `tests/analysis/recap/recap.test.ts` (in "recap: how you talk")

**Interfaces:**
- Produces: `RecapVoice.reverts?: { prompts: number; sessions: number; peakDay: { day: string; prompts: number } | null }`. It is absent when the count is 0.
- Produces: `isRevert(text: string): boolean` in `text.ts`, matched on `plainText(text)` case-insensitively:
  `\brevert(?:ing)?\b`, `\bundo (?:that|this|it|those|these|everything|all|the changes|your changes)\b`,
  `\broll(?:ed)? (?:(?:it|that|this|everything|all) )?back\b`, `\brollback\b`, `\bput (?:it|that|this|them|everything) back\b`.
- Produces: `buildVoice(sessions: Session[], day?: (timestamp: string) => string | null): RecapVoice`. `index.ts` passes `(t) => clock.day(t)`.

- [ ] Step 1: Failing tests: "counts prompts that ask to revert, once per prompt" covers each phrase, plus a two-phrase prompt counted once and `sessions` correct. "does not count reverts in code, slash commands, templates, agent-driven sessions or 'reverted'". "puts the worst revert day in the report's time zone" uses a fixture in a non-UTC zone near midnight. "leaves reverts out when there are none" expects `voice.reverts` to be undefined.
- [ ] Step 2: `pnpm exec vitest run tests/analysis/recap`: the new tests fail.
- [ ] Step 3: Implement. Ties for the peak day go to the earliest day.
- [ ] Step 4: The tests pass, and `pnpm typecheck` passes.
- [ ] Step 5: Commit `feat(recap): count prompts that ask an agent to revert`.

### Task 2: View, availability and card id

**Files:**
- Modify: `src/render/view.ts` (`RecapView.voice.reverts`, `recapView`, `availability`, `CARD_IDS`)
- Modify: `src/render/client/engine.js:312` (`CARD_IDS`), `src/render/client/styles/panel.js:35` (`ORDER`)
- Test: `tests/render/view.test.ts`

**Interfaces:**
- Produces: `D.voice.reverts: { prompts: number; sessions: number; peakDay: { day: string; prompts: number } | null } | null`. It is null when absent or when `prompts` is 0.
- Produces: `avail.reverts = d.voice.prompts >= 10 && d.voice.reverts !== null`.
- Produces: `"reverts"` in `CARD_IDS` right after `"manners"`, in view.ts, engine.js and panel `ORDER`.

- [ ] Step 1: Failing tests: "offers the revert card only with ten typed prompts and at least one revert", and "reads a report without reverts as no revert card" (old data gives null).
- [ ] Step 2: Run the tests and see them fail.
- [ ] Step 3: Implement.
- [ ] Step 4: `pnpm exec vitest run tests/render/view.test.ts` passes.
- [ ] Step 5: Commit `feat(render): revert card id and view data`.

### Task 3: Draw the slide in sticker, pop and panel

**Files:**
- Modify: `src/render/client/styles/{sticker,pop,panel}.js` (a `reverts` card after `manners`, id `reverts`, title "Revert that", dur 6500)
- Modify: `docs/card-styles.md` (21 → 22 ids, id list, data shape), `docs/recap-contract.md` (`voice.reverts`)
- Test: `tests/render/deck.test.ts` (already requires every id in every style)

**Interfaces:**
- Consumes: `D.voice.reverts` and `D.voice.prompts` from Task 2.

- [ ] Step 1: `pnpm exec vitest run tests/render` fails, because the styles miss `reverts`.
- [ ] Step 2: Draw the card. Headline count, "times you said “revert”" ("time" when it's 1), "1 in N prompts · in S sessions", and "worst day: P on Mon D" only when `peakDay.prompts >= 2`.
  The quip uses rate `r = prompts / voice.prompts`: count 1 gives "Just once."; `r >= 1/20` gives "Trust issues."; `r >= 1/60` gives "Second thoughts happen."; otherwise "Mostly sure of yourself."
- [ ] Step 3: `pnpm check` passes. Render a report against real local history (not committed) and screenshot the slide in all three styles.
- [ ] Step 4: Commit `feat(render): Revert that slide in every card style`.
