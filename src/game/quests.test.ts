import assert from "node:assert/strict";
import test from "node:test";
import { wanderer } from "../data/forest.ts";
import { questNpcs } from "../data/quests.ts";
import { talks } from "../data/talks.ts";
import { LEVELS } from "./levels/scenes.ts";
import {
  emptyQuests,
  heldQuestItems,
  isMugVisibleOnDesk,
  isMugWarm,
  loadQuests,
  pickUpWarmMug,
  QUESTS_STORAGE_KEY,
  type QuestState,
  recordPodiumVisited,
  recordStopOpened,
  resetQuestsIfNewDay,
  saveQuests,
  talkToNpc,
  warriorGreetingLines,
} from "./quests.ts";
import { available, emptyTreats, pickUp, resetIfNewDay, TREAT_COUNT } from "./treats.ts";

const DAY = "2026-12-02";

function memoryStorage(initial: Record<string, string> = {}) {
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

test("QUESTS_STORAGE_KEY and emptyQuests match specification", () => {
  assert.equal(QUESTS_STORAGE_KEY, "erta.miso.quests.v1");
  assert.deepEqual(emptyQuests(DAY), {
    day: DAY,
    openedStops: [],
    stoodOnPodium: false,
    warriorAsked: false,
    mugPickedUp: false,
    hasMug: false,
    hasLure: false,
  });
});

test("recordStopOpened deduplicates, trims, ignores blanks, and preserves immutability", () => {
  const q0 = emptyQuests(DAY);
  const blank = recordStopOpened(q0, "   ");
  assert.equal(blank.changed, false);
  assert.equal(blank.state, q0);

  const first = recordStopOpened(q0, " pinlet ");
  assert.equal(first.changed, true);
  assert.deepEqual(first.state.openedStops, ["pinlet"]);
  assert.deepEqual(q0.openedStops, []);

  const dup = recordStopOpened(first.state, "pinlet");
  assert.equal(dup.changed, false);
  assert.equal(dup.state, first.state);

  const second = recordStopOpened(first.state, "ember");
  assert.equal(second.changed, true);
  assert.deepEqual(second.state.openedStops, ["pinlet", "ember"]);
});

test("recordPodiumVisited is idempotent and immutable", () => {
  const q0 = emptyQuests(DAY);
  const first = recordPodiumVisited(q0);
  assert.equal(first.changed, true);
  assert.equal(first.state.stoodOnPodium, true);
  assert.equal(q0.stoodOnPodium, false);

  const second = recordPodiumVisited(first.state);
  assert.equal(second.changed, false);
  assert.equal(second.state, first.state);
});

test("heldQuestItems returns held items in deterministic order", () => {
  const q0 = emptyQuests(DAY);
  assert.deepEqual(heldQuestItems(q0), []);
  assert.deepEqual(heldQuestItems({ ...q0, hasMug: true }), ["warm-mug"]);
  assert.deepEqual(heldQuestItems({ ...q0, hasLure: true }), ["brass-lure"]);
  assert.deepEqual(heldQuestItems({ ...q0, hasLure: true, hasMug: true }), ["warm-mug", "brass-lure"]);
});

test("resetQuestsIfNewDay keeps state on same day and resets on rollover", () => {
  const active: QuestState = {
    day: DAY,
    openedStops: ["pinlet", "computer"],
    stoodOnPodium: true,
    warriorAsked: true,
    mugPickedUp: true,
    hasMug: true,
    hasLure: true,
  };
  const same = resetQuestsIfNewDay(active, DAY);
  assert.equal(same.reset, false);
  assert.equal(same.state, active);

  const next = resetQuestsIfNewDay(active, "2026-12-03");
  assert.equal(next.reset, true);
  assert.deepEqual(next.state, emptyQuests("2026-12-03"));
});

test("loadQuests and saveQuests handle valid round-trips, corrupt payloads, and failing storage", () => {
  const storage = memoryStorage();
  const active: QuestState = {
    day: DAY,
    openedStops: ["pinlet", "computer"],
    stoodOnPodium: true,
    warriorAsked: true,
    mugPickedUp: true,
    hasMug: false,
    hasLure: true,
  };

  assert.equal(saveQuests(storage, active), true);
  assert.deepEqual(loadQuests(storage, DAY), active);

  // Stale day resets.
  assert.deepEqual(loadQuests(storage, "2026-12-03"), emptyQuests("2026-12-03"));

  // Corrupt JSON or non-object values reset.
  for (const raw of ["{bad", "null", "[]", '"str"', "42", "false"]) {
    assert.deepEqual(loadQuests(memoryStorage({ [QUESTS_STORAGE_KEY]: raw }), DAY), emptyQuests(DAY));
  }

  // Non-array openedStops resets.
  assert.deepEqual(
    loadQuests(memoryStorage({ [QUESTS_STORAGE_KEY]: JSON.stringify({ day: DAY, openedStops: "pinlet" }) }), DAY),
    emptyQuests(DAY),
  );

  // Cleans openedStops array and coerces non-boolean flags safely to false.
  assert.deepEqual(
    loadQuests(
      memoryStorage({
        [QUESTS_STORAGE_KEY]: JSON.stringify({
          day: DAY,
          openedStops: [" pinlet ", "", 123, null, "pinlet", "   ", "ember", "ember"],
          stoodOnPodium: "yes",
          mugPickedUp: 1,
          hasMug: true,
          hasLure: null,
        }),
      }),
      DAY,
    ),
    {
      day: DAY,
      openedStops: ["pinlet", "ember"],
      stoodOnPodium: false,
      warriorAsked: false,
      mugPickedUp: false,
      hasMug: true,
      hasLure: false,
    },
  );

  // Missing or throwing storage.
  assert.deepEqual(loadQuests(null, DAY), emptyQuests(DAY));
  assert.deepEqual(loadQuests(undefined, DAY), emptyQuests(DAY));
  assert.deepEqual(
    loadQuests(
      {
        getItem() {
          throw new Error("blocked");
        },
      },
      DAY,
    ),
    emptyQuests(DAY),
  );
  assert.equal(saveQuests(null, active), false);
  assert.equal(saveQuests(undefined, active), false);
  assert.equal(
    saveQuests(
      {
        setItem() {
          throw new Error("quota");
        },
      },
      active,
    ),
    false,
  );
});

test("pig quest handles ask, partial nudges, reward with lure, and repeat afterward", () => {
  const q0 = emptyQuests(DAY);
  const t0 = emptyTreats(DAY);

  const ask = talkToNpc("pig", q0, t0);
  assert.equal(ask.phase, "ask");
  assert.deepEqual(ask.lines, questNpcs.pig.ask);
  assert.equal(ask.rewardTreat, false);
  assert.equal(ask.receivedItem, undefined);
  assert.equal(ask.quests.hasLure, false);

  // Read Pinlet only -> needEmber.
  const qPinlet = recordStopOpened(q0, "pinlet").state;
  const needEmber = talkToNpc("pig", qPinlet, t0);
  assert.equal(needEmber.phase, "need-ember");
  assert.deepEqual(needEmber.lines, questNpcs.pig.needEmber);
  assert.equal(needEmber.rewardTreat, false);

  // Read Ember only -> needPinlet.
  const qEmber = recordStopOpened(q0, "ember").state;
  const needPinlet = talkToNpc("pig", qEmber, t0);
  assert.equal(needPinlet.phase, "need-pinlet");
  assert.deepEqual(needPinlet.lines, questNpcs.pig.needPinlet);
  assert.equal(needPinlet.rewardTreat, false);

  // Read both -> reward + lure + treat.
  const qBoth = recordStopOpened(qPinlet, "ember").state;
  const reward = talkToNpc("pig", qBoth, t0);
  assert.equal(reward.phase, "reward");
  assert.deepEqual(reward.lines, questNpcs.pig.reward);
  assert.equal(reward.rewardTreat, true);
  assert.equal(reward.receivedItem, "brass-lure");
  assert.equal(reward.quests.hasLure, true);
  assert.deepEqual(reward.treats.found, ["quest-pig"]);

  // Repeat talk -> afterward, no duplicate treat or item.
  const after = talkToNpc("pig", reward.quests, reward.treats);
  assert.equal(after.phase, "afterward");
  assert.deepEqual(after.lines, questNpcs.pig.afterward);
  assert.equal(after.rewardTreat, false);
  assert.equal(after.receivedItem, undefined);
  assert.deepEqual(after.treats.found, ["quest-pig"]);
});

test("pig and fisherman trading chain works in both standard and pre-visited order", () => {
  // Standard: talk to fisherman first -> talk to pig after reading -> return lure to fisherman.
  const q0 = emptyQuests(DAY);
  const t0 = emptyTreats(DAY);

  const fishAsk = talkToNpc("fisherman", q0, t0);
  assert.equal(fishAsk.phase, "ask");
  assert.deepEqual(fishAsk.lines, questNpcs.fisherman.ask);
  assert.equal(fishAsk.rewardTreat, false);

  const qReadBoth = recordStopOpened(recordStopOpened(q0, "ember").state, "pinlet").state;
  const pigDone = talkToNpc("pig", qReadBoth, t0);
  assert.equal(pigDone.phase, "reward");
  assert.deepEqual(heldQuestItems(pigDone.quests), ["brass-lure"]);

  const fishDone = talkToNpc("fisherman", pigDone.quests, pigDone.treats);
  assert.equal(fishDone.phase, "reward");
  assert.deepEqual(fishDone.lines, questNpcs.fisherman.reward);
  assert.equal(fishDone.rewardTreat, true);
  assert.equal(fishDone.tradedItem, "brass-lure");
  assert.equal(fishDone.quests.hasLure, false);
  assert.deepEqual(heldQuestItems(fishDone.quests), []);
  assert.deepEqual(fishDone.treats.found, ["quest-pig", "quest-fisherman"]);

  // Pig still says afterward even after lure has been traded away.
  const pigAfterTrade = talkToNpc("pig", fishDone.quests, fishDone.treats);
  assert.equal(pigAfterTrade.phase, "afterward");
  assert.equal(pigAfterTrade.rewardTreat, false);

  const fishAfter = talkToNpc("fisherman", fishDone.quests, fishDone.treats);
  assert.equal(fishAfter.phase, "afterward");
  assert.deepEqual(fishAfter.lines, questNpcs.fisherman.afterward);
  assert.equal(fishAfter.rewardTreat, false);
  assert.equal(fishAfter.tradedItem, undefined);
});

test("stagehand quest handles ask, need-podium, need-talk, pre-visited completion, and repeat afterward", () => {
  const talkId = talks[0].id;
  const q0 = emptyQuests(DAY);
  const t0 = emptyTreats(DAY);

  const ask = talkToNpc("stagehand", q0, t0);
  assert.equal(ask.phase, "ask");
  assert.deepEqual(ask.lines, questNpcs.stagehand.ask);
  assert.equal(ask.rewardTreat, false);

  // Talk opened without standing on podium -> needPodium.
  const qTalkOnly = recordStopOpened(q0, talkId).state;
  const needPodium = talkToNpc("stagehand", qTalkOnly, t0);
  assert.equal(needPodium.phase, "need-podium");
  assert.deepEqual(needPodium.lines, questNpcs.stagehand.needPodium);
  assert.equal(needPodium.rewardTreat, false);

  // Podium visited without opening talk -> needTalk.
  const qPodiumOnly = recordPodiumVisited(q0).state;
  const needTalk = talkToNpc("stagehand", qPodiumOnly, t0);
  assert.equal(needTalk.phase, "need-talk");
  assert.deepEqual(needTalk.lines, questNpcs.stagehand.needTalk);
  assert.equal(needTalk.rewardTreat, false);

  // Both completed before talking -> immediate reward regardless of visit order.
  const qBoth = recordPodiumVisited(qTalkOnly).state;
  const reward = talkToNpc("stagehand", qBoth, t0);
  assert.equal(reward.phase, "reward");
  assert.deepEqual(reward.lines, questNpcs.stagehand.reward);
  assert.equal(reward.rewardTreat, true);
  assert.deepEqual(reward.treats.found, ["quest-stagehand"]);

  const after = talkToNpc("stagehand", reward.quests, reward.treats);
  assert.equal(after.phase, "afterward");
  assert.deepEqual(after.lines, questNpcs.stagehand.afterward);
  assert.equal(after.rewardTreat, false);
});

test("warrior quest and office desk mug flow handle cold, warmed, forgot-mug, pickup idempotency, and delivery", () => {
  const q0 = emptyQuests(DAY);
  const t0 = emptyTreats(DAY);

  // Initially mug sits on desk cold; pickup fails; warrior greets with intro and asks on talk.
  assert.equal(isMugVisibleOnDesk(q0, new Set(t0.found)), true);
  assert.equal(isMugWarm(q0, new Set(t0.found)), false);
  assert.equal(pickUpWarmMug(q0, t0).pickedUp, false);
  assert.deepEqual(warriorGreetingLines(q0, t0), wanderer.lines);

  const ask = talkToNpc("warrior", q0, t0);
  assert.equal(ask.phase, "ask");
  assert.deepEqual(ask.lines, questNpcs.warrior.ask);
  assert.equal(ask.rewardTreat, false);
  assert.equal(ask.quests.warriorAsked, true);
  assert.deepEqual(warriorGreetingLines(ask.quests, t0), questNpcs.warrior.waiting);

  // Boot computer -> mug warms on desk; visiting warrior without mug triggers forgotMug both on approach and talk.
  const qComputer = recordStopOpened(ask.quests, "computer").state;
  assert.equal(isMugVisibleOnDesk(qComputer, new Set(t0.found)), true);
  assert.equal(isMugWarm(qComputer, new Set(t0.found)), true);
  assert.deepEqual(warriorGreetingLines(qComputer, t0), questNpcs.warrior.forgotMug);

  const forgot = talkToNpc("warrior", qComputer, t0);
  assert.equal(forgot.phase, "forgot-mug");
  assert.deepEqual(forgot.lines, questNpcs.warrior.forgotMug);
  assert.equal(forgot.rewardTreat, false);

  // Pick up warm mug once; second pickup is idempotent; warrior spots the steaming mug on approach.
  const picked = pickUpWarmMug(qComputer, t0);
  assert.equal(picked.pickedUp, true);
  assert.equal(picked.quests.mugPickedUp, true);
  assert.equal(picked.quests.hasMug, true);
  assert.deepEqual(heldQuestItems(picked.quests), ["warm-mug"]);
  assert.equal(isMugVisibleOnDesk(picked.quests, new Set(t0.found)), false);
  assert.equal(isMugWarm(picked.quests, new Set(t0.found)), false);
  assert.equal(pickUpWarmMug(picked.quests, t0).pickedUp, false);
  assert.deepEqual(warriorGreetingLines(picked.quests, t0), questNpcs.warrior.hasMug);

  // Deliver to warrior -> treat granted, mug removed from inventory and stays off desk.
  const delivered = talkToNpc("warrior", picked.quests, t0);
  assert.equal(delivered.phase, "reward");
  assert.deepEqual(delivered.lines, questNpcs.warrior.reward);
  assert.equal(delivered.rewardTreat, true);
  assert.equal(delivered.tradedItem, "warm-mug");
  assert.equal(delivered.quests.hasMug, false);
  assert.equal(delivered.quests.mugPickedUp, true);
  assert.deepEqual(heldQuestItems(delivered.quests), []);
  assert.deepEqual(delivered.treats.found, ["quest-warrior"]);
  assert.deepEqual(warriorGreetingLines(delivered.quests, delivered.treats), questNpcs.warrior.afterward);

  const foundSet = new Set(delivered.treats.found);
  assert.equal(isMugVisibleOnDesk(delivered.quests, foundSet), false);
  assert.equal(isMugWarm(delivered.quests, foundSet), false);
  assert.equal(pickUpWarmMug(delivered.quests, delivered.treats).pickedUp, false);

  // Repeat talk -> afterward.
  const after = talkToNpc("warrior", delivered.quests, delivered.treats);
  assert.equal(after.phase, "afterward");
  assert.deepEqual(after.lines, questNpcs.warrior.afterward);
  assert.equal(after.rewardTreat, false);
  assert.equal(after.tradedItem, undefined);
});

test("quest completion anchors on TreatState and resets in lockstep on a new day", () => {
  // Even if QuestState is fresh, an already-found quest treat prevents duplicate reward.
  const qFresh = emptyQuests(DAY);
  const tAlready = pickUp(emptyTreats(DAY), "quest-pig").state;
  const repeat = talkToNpc("pig", qFresh, tAlready);
  assert.equal(repeat.phase, "afterward");
  assert.equal(repeat.rewardTreat, false);
  assert.equal(isMugVisibleOnDesk(qFresh, new Set(pickUp(tAlready, "quest-warrior").state.found)), false);

  // Day rollover resets both QuestState and TreatState so quests are repeatable next day.
  const nextDay = "2026-12-03";
  const qNext = resetQuestsIfNewDay(recordStopOpened(qFresh, "computer").state, nextDay);
  const tNext = resetIfNewDay(tAlready, nextDay);
  assert.equal(qNext.reset, true);
  assert.deepEqual(tNext, emptyTreats(nextDay));
  assert.equal(talkToNpc("pig", qNext.state, tNext).phase, "ask");
});

test("collecting both rooftop treats and completing all four NPC quests yields all 6 daily treats", () => {
  let treats = emptyTreats(DAY);
  let quests = emptyQuests(DAY);

  for (const spot of LEVELS.outside.treats) {
    treats = pickUp(treats, spot.id).state;
  }

  // Complete prerequisites in reverse/mixed order before talking to NPCs.
  quests = recordStopOpened(quests, "ember").state;
  quests = recordStopOpened(quests, "pinlet").state;
  quests = recordPodiumVisited(quests).state;
  quests = recordStopOpened(quests, talks[0].id).state;
  quests = recordStopOpened(quests, "computer").state;
  quests = pickUpWarmMug(quests, treats).quests;

  for (const npcId of ["pig", "fisherman", "stagehand", "warrior"] as const) {
    const result = talkToNpc(npcId, quests, treats);
    assert.equal(result.phase, "reward");
    assert.equal(result.rewardTreat, true);
    quests = result.quests;
    treats = result.treats;
  }

  assert.equal(treats.found.length, TREAT_COUNT);
  assert.equal(available(treats), TREAT_COUNT);
  assert.deepEqual(heldQuestItems(quests), []);
});
