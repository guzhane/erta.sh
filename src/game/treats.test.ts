import assert from "node:assert/strict";
import test from "node:test";

import {
  available,
  emptyTreats,
  findPickedTreats,
  HERO_PICKUP_H,
  hasFound,
  loadTreats,
  localDay,
  pickUp,
  refund,
  resetIfNewDay,
  type StorageLike,
  saveTreats,
  shouldShowTreatCounter,
  spend,
  TREAT_COUNT,
  TREAT_PICKUP_H,
  TREAT_PICKUP_RX,
  TREATS_STORAGE_KEY,
  type TreatSpot,
  treatTouched,
} from "./treats.ts";

function memoryStorage(initial: Record<string, string> = {}): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    data,
    getItem(key: string) {
      return data.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
  };
}

test("constants match the treat specification", () => {
  assert.equal(TREATS_STORAGE_KEY, "erta.treats");
  assert.equal(TREAT_COUNT, 6);
  assert.equal(TREAT_PICKUP_RX, 10);
  assert.equal(TREAT_PICKUP_H, 6);
  assert.equal(HERO_PICKUP_H, 31);
});

test("localDay zero-pads single-digit month and day using the local calendar date", () => {
  // Local 00:05 on Jan 5 stays 2026-01-05 even in timezones ahead of UTC where toISOString() is still Jan 4.
  assert.equal(localDay(new Date(2026, 0, 5, 0, 5)), "2026-01-05");
  assert.equal(localDay(new Date(2026, 11, 31, 23, 59)), "2026-12-31");
  assert.equal(localDay(new Date(2026, 8, 9, 12, 0)), "2026-09-09");
});

test("pickUp adds a treat once, ignores blank or duplicate ids, and does not mutate state", () => {
  const initial = emptyTreats("2026-12-01");
  const first = pickUp(initial, "pile-a");
  assert.equal(first.picked, true);
  assert.deepEqual(first.state, { day: "2026-12-01", found: ["pile-a"], spent: 0 });
  assert.deepEqual(initial, { day: "2026-12-01", found: [], spent: 0 });
  assert.equal(hasFound(first.state, "pile-a"), true);
  assert.equal(hasFound(first.state, "gable"), false);

  const duplicate = pickUp(first.state, "pile-a");
  assert.equal(duplicate.picked, false);
  assert.equal(duplicate.state, first.state);

  const blank = pickUp(first.state, "   ");
  assert.equal(blank.picked, false);
  assert.equal(blank.state, first.state);

  const empty = pickUp(first.state, "");
  assert.equal(empty.picked, false);
  assert.equal(empty.state, first.state);

  const trimmed = pickUp(first.state, " gable ");
  assert.equal(trimmed.picked, true);
  assert.deepEqual(trimmed.state.found, ["pile-a", "gable"]);
  assert.equal(pickUp(trimmed.state, "gable").picked, false);
});

test("spend and refund update spent count immutably and clamp at boundaries", () => {
  const s0 = emptyTreats("2026-12-01");
  const spendEmpty = spend(s0);
  assert.equal(spendEmpty.spent, false);
  assert.equal(spendEmpty.state, s0);
  assert.equal(available(spendEmpty.state), 0);

  const s1 = pickUp(pickUp(s0, "pile-a").state, "gable").state;
  assert.equal(available(s1), 2);

  const afterFirstSpend = spend(s1);
  assert.equal(afterFirstSpend.spent, true);
  assert.equal(afterFirstSpend.state.spent, 1);
  assert.equal(available(afterFirstSpend.state), 1);
  assert.equal(s1.spent, 0);

  const afterSecondSpend = spend(afterFirstSpend.state);
  assert.equal(afterSecondSpend.spent, true);
  assert.equal(afterSecondSpend.state.spent, 2);
  assert.equal(available(afterSecondSpend.state), 0);

  const spendAtZero = spend(afterSecondSpend.state);
  assert.equal(spendAtZero.spent, false);
  assert.equal(spendAtZero.state, afterSecondSpend.state);
  assert.equal(spendAtZero.state.spent, 2);

  const refunded = refund(afterSecondSpend.state);
  assert.equal(refunded.spent, 1);
  assert.equal(available(refunded), 1);
  assert.equal(afterSecondSpend.state.spent, 2);

  const refundedZero = refund(refund(refunded));
  assert.equal(refundedZero.spent, 0);
  assert.equal(available(refundedZero), 2);
  assert.equal(refund(refundedZero), refundedZero);
  assert.deepEqual(refund({ day: "2026-12-01", found: ["a"], spent: -2 }), {
    day: "2026-12-01",
    found: ["a"],
    spent: 0,
  });
});

test("shouldShowTreatCounter hides at zero found and stays visible after spending", () => {
  const s0 = emptyTreats("2026-12-01");
  assert.equal(shouldShowTreatCounter(s0), false);
  assert.equal(available(s0), 0);

  const s1 = pickUp(s0, "pile-a").state;
  assert.equal(shouldShowTreatCounter(s1), true);
  assert.equal(available(s1), 1);

  const spentAll = spend(s1).state;
  assert.equal(shouldShowTreatCounter(spentAll), true);
  assert.equal(available(spentAll), 0);
  assert.equal(available({ day: "2026-12-01", found: ["pile-a"], spent: 5 }), 0);
});

test("resetIfNewDay keeps the same day and resets found and spent on a new day", () => {
  const s = spend(pickUp(emptyTreats("2026-12-01"), "pile-a").state).state;
  assert.equal(resetIfNewDay(s, "2026-12-01"), s);
  assert.deepEqual(resetIfNewDay(s, "2026-12-02"), { day: "2026-12-02", found: [], spent: 0 });
});

test("loadTreats loads valid state and resets on stale day, bad JSON, or invalid shapes", () => {
  const today = "2026-12-01";

  assert.deepEqual(
    loadTreats(memoryStorage({ [TREATS_STORAGE_KEY]: JSON.stringify({ day: today, found: ["a", "b"], spent: 1 }) }), today),
    { day: today, found: ["a", "b"], spent: 1 },
  );

  // Stale day resets.
  assert.deepEqual(
    loadTreats(memoryStorage({ [TREATS_STORAGE_KEY]: JSON.stringify({ day: "2026-11-30", found: ["a"], spent: 1 }) }), today),
    emptyTreats(today),
  );

  // Corrupt JSON or non-object JSON resets.
  for (const raw of ["{broken", "null", "[]", '"str"', "123", "true"]) {
    assert.deepEqual(loadTreats(memoryStorage({ [TREATS_STORAGE_KEY]: raw }), today), emptyTreats(today));
  }

  // Non-array found resets.
  assert.deepEqual(
    loadTreats(memoryStorage({ [TREATS_STORAGE_KEY]: JSON.stringify({ day: today, found: "pile-a", spent: 1 }) }), today),
    emptyTreats(today),
  );

  // Deduplicates and cleans found entries.
  assert.deepEqual(
    loadTreats(
      memoryStorage({
        [TREATS_STORAGE_KEY]: JSON.stringify({
          day: today,
          found: [" pile-a ", 42, null, "", "   ", "pile-a", "gable", "gable"],
          spent: 1,
        }),
      }),
      today,
    ),
    { day: today, found: ["pile-a", "gable"], spent: 1 },
  );

  // Invalid spent values fall back to 0; excessive spent clamps to found.length.
  for (const badSpent of [-1, 1.5, null, "1"]) {
    assert.deepEqual(
      loadTreats(
        memoryStorage({ [TREATS_STORAGE_KEY]: JSON.stringify({ day: today, found: ["pile-a"], spent: badSpent }) }),
        today,
      ),
      { day: today, found: ["pile-a"], spent: 0 },
    );
  }
  // Raw -0 JSON normalizes to positive +0.
  const negZero = loadTreats(memoryStorage({ [TREATS_STORAGE_KEY]: `{"day":"${today}","found":["pile-a"],"spent":-0}` }), today);
  assert.equal(Object.is(negZero.spent, 0), true);
  assert.deepEqual(negZero, { day: today, found: ["pile-a"], spent: 0 });
  assert.deepEqual(
    loadTreats(
      memoryStorage({ [TREATS_STORAGE_KEY]: JSON.stringify({ day: today, found: ["pile-a", "gable"], spent: 99 }) }),
      today,
    ),
    { day: today, found: ["pile-a", "gable"], spent: 2 },
  );

  // Missing or throwing storage returns empty state.
  assert.deepEqual(loadTreats(null, today), emptyTreats(today));
  assert.deepEqual(loadTreats(undefined, today), emptyTreats(today));
  assert.deepEqual(loadTreats(memoryStorage(), today), emptyTreats(today));
  assert.deepEqual(
    loadTreats(
      {
        getItem() {
          throw new Error("blocked");
        },
        setItem() {},
      },
      today,
    ),
    emptyTreats(today),
  );
});

test("saveTreats round-trips with loadTreats and handles missing or throwing storage", () => {
  const storage = memoryStorage();
  const state = spend(pickUp(pickUp(emptyTreats("2026-12-01"), "pile-a").state, "desk").state).state;

  assert.equal(saveTreats(storage, state), true);
  assert.deepEqual(loadTreats(storage, "2026-12-01"), state);

  assert.equal(saveTreats(null, state), false);
  assert.equal(saveTreats(undefined, state), false);
  assert.equal(
    saveTreats(
      {
        getItem() {
          return null;
        },
        setItem() {
          throw new Error("quota");
        },
      },
      state,
    ),
    false,
  );
});

test("treatTouched checks horizontal reach and vertical box overlap", () => {
  const treat = { x: 100, y: 150 };

  // Same height, center and exact horizontal edges.
  assert.equal(treatTouched({ x: 100, y: 150 }, treat), true);
  assert.equal(treatTouched({ x: 100 + TREAT_PICKUP_RX, y: 150 }, treat), true);
  assert.equal(treatTouched({ x: 100 - TREAT_PICKUP_RX, y: 150 }, treat), true);

  // Horizontal misses just outside reach.
  assert.equal(treatTouched({ x: 100 + TREAT_PICKUP_RX + 1, y: 150 }, treat), false);
  assert.equal(treatTouched({ x: 100 - TREAT_PICKUP_RX - 1, y: 150 }, treat), false);

  // Vertical overlap edges: feet at treat top, and hero head at treat bottom.
  assert.equal(treatTouched({ x: 100, y: treat.y - TREAT_PICKUP_H }, treat), true);
  assert.equal(treatTouched({ x: 100, y: treat.y - TREAT_PICKUP_H - 1 }, treat), false);
  assert.equal(treatTouched({ x: 100, y: treat.y + HERO_PICKUP_H }, treat), true);
  assert.equal(treatTouched({ x: 100, y: treat.y + HERO_PICKUP_H + 1 }, treat), false);

  // Standing on the ground below a roof treat does not touch it.
  assert.equal(treatTouched({ x: 100, y: 214 }, treat), false);
});

test("findPickedTreats returns only unfound spots touched by the player", () => {
  const spots: TreatSpot[] = [
    { id: "pile-a", x: 100, y: 180, platformId: "pile-a" },
    { id: "gable", x: 105, y: 180 },
    { id: "desk", x: 500, y: 214 },
  ];
  const state = pickUp(emptyTreats("2026-12-01"), "pile-a").state;

  const picked = findPickedTreats({ x: 102, y: 180 }, spots, state);
  assert.deepEqual(
    picked.map((s) => s.id),
    ["gable"],
  );
  assert.deepEqual(findPickedTreats({ x: 300, y: 214 }, spots, state), []);
});
