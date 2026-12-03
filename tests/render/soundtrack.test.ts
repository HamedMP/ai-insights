import { readFileSync } from "node:fs";
import { createContext, Script } from "node:vm";
import { describe, expect, it } from "vitest";
import { clientAssets } from "../../src/render/assets.js";

interface Note { p: string; t: number; d: number; m: number; v: number }
interface Score { bpm: number; root: number; prog: string[]; notes: Note[]; total: number }
interface SoundtrackApi { score(cuts: number[], total: number, seed: number): Score; hash(s: string): number; available(): boolean }

const code = readFileSync(new URL("../../src/render/client/soundtrack.js", import.meta.url), "utf8");
function load(): SoundtrackApi {
  const context = createContext({ Math, JSON, Number, String, Array, Map, Promise, console });
  new Script(code).runInContext(context);
  return new Script("Soundtrack").runInContext(context) as SoundtrackApi;
}

describe("the recap soundtrack", () => {
  const S = load();
  const cuts = [0, 5.5, 11, 15.2, 21];
  const total = 26.5;

  it("is the same song every time for the same recap, so a re-export sounds like the preview", () => {
    expect(JSON.stringify(S.score(cuts, total, 42))).toBe(JSON.stringify(S.score(cuts, total, 42)));
  });

  it("differs between people: another seed changes the tempo, key or progression", () => {
    const seeds = [1, 2, 3, 4, 5, 6, 7, 8].map((s) => S.score(cuts, total, S.hash(`person-${s}`)));
    expect(new Set(seeds.map((s) => `${s.bpm}/${s.root}/${s.prog.join()}`)).size).toBeGreaterThan(3);
  });

  it("lands a crash on every card change, so the cuts feel cut to the music", () => {
    const crashes = S.score(cuts, total, 9).notes.filter((n) => n.p === "crash").map((n) => n.t);
    expect(crashes).toEqual([5.5, 11, 15.2, 21]);
  });

  it("stays inside the video: nothing starts before 0 or rings past the end", () => {
    for (const n of S.score(cuts, total, 123).notes) {
      expect(n.t).toBeGreaterThanOrEqual(0);
      expect(n.d).toBeGreaterThan(0);
      expect(n.t + n.d).toBeLessThanOrEqual(total + 1e-6);
    }
  });

  it("copes with a one-card, few-second video", () => {
    const sc = S.score([0], 3, 5);
    expect(sc.notes.length).toBeGreaterThan(0);
    expect(sc.notes.every((n) => n.t < 3)).toBe(true);
  });

  it("ships in the page with no audio files and no network: the music is synthesised", () => {
    const { script } = clientAssets();
    expect(script).toContain("const Soundtrack = (");
    expect(code).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|https?:\/\/|\.mp3|\.wav|\.ogg|decodeAudioData/);
    expect(S.available()).toBe(false);
  });
});
