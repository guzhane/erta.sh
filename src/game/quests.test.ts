import assert from "node:assert/strict";
import test from "node:test";
import { questNpcs, RECRUITER_QUESTIONS } from "../data/quests.ts";
import { talks } from "../data/talks.ts";
import { LEVELS } from "./levels/scenes.ts";
import {
  answerRecruiterQuiz,
  emptyQuests,
  fishermanGreetingLines,
  loadQuests,
  npcGreetingLines,
  pigGreetingLines,
  QUESTS_STORAGE_KEY,
  type QuestState,
  recordMetMiso,
  recordStopOpened,
  recruiterGreetingLines,
  recruiterQuestionForDay,
  resetQuestsIfNewDay,
  saveQuests,
  stagehandGreetingLines,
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
  assert.equal(QUESTS_STORAGE_KEY, "erta.miso.quests.v2");
  assert.deepEqual(emptyQuests(DAY), {
    day: DAY,
    metMiso: false,
    openedStops: [],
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

  const second = recordStopOpened(first.state, "pergamon");
  assert.equal(second.changed, true);
  assert.deepEqual(second.state.openedStops, ["pinlet", "pergamon"]);
});

test("recordMetMiso is idempotent and immutable", () => {
  const q0 = emptyQuests(DAY);
  const first = recordMetMiso(q0);
  assert.equal(first.changed, true);
  assert.equal(first.state.metMiso, true);
  assert.equal(q0.metMiso, false);

  const second = recordMetMiso(first.state);
  assert.equal(second.changed, false);
  assert.equal(second.state, first.state);
});

test("resetQuestsIfNewDay keeps state on same day and resets on rollover", () => {
  const active: QuestState = {
    day: DAY,
    metMiso: true,
    openedStops: ["pinlet", "pergamon"],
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
    metMiso: true,
    openedStops: ["pinlet", "pergamon"],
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

  // Cleans openedStops array and coerces non-boolean metMiso safely to false.
  assert.deepEqual(
    loadQuests(
      memoryStorage({
        [QUESTS_STORAGE_KEY]: JSON.stringify({
          day: DAY,
          metMiso: "yes",
          openedStops: [" pinlet ", "", 123, null, "pinlet", "   ", "pergamon", "pergamon"],
        }),
      }),
      DAY,
    ),
    {
      day: DAY,
      metMiso: false,
      openedStops: ["pinlet", "pergamon"],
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

test("fisherman guides player to Miso first, then east after meeting Miso, then back once holding treats", () => {
  const q0 = emptyQuests(DAY);
  const t0 = emptyTreats(DAY);

  assert.deepEqual(fishermanGreetingLines(q0, t0), questNpcs.fisherman.beforeMiso);
  const beforeTalk = talkToNpc("fisherman", q0, t0);
  assert.equal(beforeTalk.phase, "before-miso");
  assert.deepEqual(beforeTalk.lines, questNpcs.fisherman.beforeMisoTalk);
  assert.equal(beforeTalk.rewardTreat, false);

  const qMet = recordMetMiso(q0).state;
  assert.deepEqual(fishermanGreetingLines(qMet, t0), questNpcs.fisherman.afterMiso);
  const afterMetTalk = talkToNpc("fisherman", qMet, t0);
  assert.equal(afterMetTalk.phase, "after-miso");
  assert.deepEqual(afterMetTalk.lines, questNpcs.fisherman.afterMiso);

  const tOne = pickUp(t0, "quest-recruiter").state;
  assert.deepEqual(fishermanGreetingLines(qMet, tOne), questNpcs.fisherman.hasTreats);
  const hasTreatsTalk = talkToNpc("fisherman", qMet, tOne);
  assert.equal(hasTreatsTalk.phase, "has-treats");
  assert.deepEqual(hasTreatsTalk.lines, questNpcs.fisherman.hasTreats);
});

test("recruiter career quiz rotates deterministically, hints on wrong choice, and rewards once on right choice", () => {
  const q0 = emptyQuests(DAY);
  const t0 = emptyTreats(DAY);
  const question = recruiterQuestionForDay(DAY);
  assert.ok(RECRUITER_QUESTIONS.includes(question));
  assert.equal(recruiterQuestionForDay(DAY), question);

  const wrongIdx = (question.correctIndex + 1) % 3;
  const wrong = answerRecruiterQuiz(q0, t0, DAY, wrongIdx);
  assert.equal(wrong.correct, false);
  assert.equal(wrong.rewardTreat, false);
  assert.deepEqual(wrong.lines, [question.wrongHint]);
  assert.deepEqual(wrong.treats.found, []);

  const right = answerRecruiterQuiz(q0, t0, DAY, question.correctIndex);
  assert.equal(right.correct, true);
  assert.equal(right.rewardTreat, true);
  assert.deepEqual(right.lines, questNpcs.recruiter.reward);
  assert.deepEqual(right.treats.found, ["quest-recruiter"]);

  // Repeat answer or talk after earning treat gives afterward without duplicate treat.
  const repeat = answerRecruiterQuiz(right.quests, right.treats, DAY, question.correctIndex);
  assert.equal(repeat.correct, true);
  assert.equal(repeat.rewardTreat, false);
  assert.deepEqual(repeat.lines, questNpcs.recruiter.afterward);

  const afterTalk = talkToNpc("recruiter", right.quests, right.treats);
  assert.equal(afterTalk.phase, "afterward");
  assert.deepEqual(afterTalk.lines, questNpcs.recruiter.afterward);
});

test("pig quest handles ask, partial nudges, reward, and repeat afterward", () => {
  const q0 = emptyQuests(DAY);
  const t0 = emptyTreats(DAY);

  const ask = talkToNpc("pig", q0, t0);
  assert.equal(ask.phase, "ask");
  assert.deepEqual(ask.lines, questNpcs.pig.ask);
  assert.equal(ask.rewardTreat, false);

  const qPinlet = recordStopOpened(q0, "pinlet").state;
  const needPergamon = talkToNpc("pig", qPinlet, t0);
  assert.equal(needPergamon.phase, "need-pergamon");
  assert.deepEqual(needPergamon.lines, questNpcs.pig.needPergamon);

  const qPergamon = recordStopOpened(q0, "pergamon").state;
  const needPinlet = talkToNpc("pig", qPergamon, t0);
  assert.equal(needPinlet.phase, "need-pinlet");
  assert.deepEqual(needPinlet.lines, questNpcs.pig.needPinlet);

  const qBoth = recordStopOpened(qPinlet, "pergamon").state;
  const reward = talkToNpc("pig", qBoth, t0);
  assert.equal(reward.phase, "reward");
  assert.deepEqual(reward.lines, questNpcs.pig.reward);
  assert.equal(reward.rewardTreat, true);
  assert.deepEqual(reward.treats.found, ["quest-pig"]);

  const after = talkToNpc("pig", reward.quests, reward.treats);
  assert.equal(after.phase, "afterward");
  assert.deepEqual(after.lines, questNpcs.pig.afterward);
  assert.equal(after.rewardTreat, false);
});

test("stagehand quest handles ask, reward after reading talk, and repeat afterward", () => {
  const talkId = talks[0].id;
  const q0 = emptyQuests(DAY);
  const t0 = emptyTreats(DAY);

  const ask = talkToNpc("stagehand", q0, t0);
  assert.equal(ask.phase, "ask");
  assert.deepEqual(ask.lines, questNpcs.stagehand.ask);
  assert.equal(ask.rewardTreat, false);

  const qTalk = recordStopOpened(q0, talkId).state;
  const reward = talkToNpc("stagehand", qTalk, t0);
  assert.equal(reward.phase, "reward");
  assert.deepEqual(reward.lines, questNpcs.stagehand.reward);
  assert.equal(reward.rewardTreat, true);
  assert.deepEqual(reward.treats.found, ["quest-stagehand"]);

  const after = talkToNpc("stagehand", reward.quests, reward.treats);
  assert.equal(after.phase, "afterward");
  assert.deepEqual(after.lines, questNpcs.stagehand.afterward);
  assert.equal(after.rewardTreat, false);
});

test("warrior is a forest easter egg whose interaction offers a shortcut straight back to the office", () => {
  const q0 = emptyQuests(DAY);
  const t0 = emptyTreats(DAY);

  assert.deepEqual(warriorGreetingLines(q0, t0), questNpcs.warrior.greeting);

  const shortcut = talkToNpc("warrior", q0, t0);
  assert.equal(shortcut.phase, "shortcut");
  assert.equal(shortcut.rewardTreat, false);
  assert.equal(shortcut.shortcutTo, "office");
  assert.deepEqual(shortcut.lines, questNpcs.warrior.greeting);
});

test("quest completion anchors on TreatState and resets in lockstep on a new day", () => {
  const qFresh = emptyQuests(DAY);
  const tAlready = pickUp(emptyTreats(DAY), "quest-pig").state;
  const repeat = talkToNpc("pig", qFresh, tAlready);
  assert.equal(repeat.phase, "afterward");
  assert.equal(repeat.rewardTreat, false);

  const nextDay = "2026-12-03";
  const qNext = resetQuestsIfNewDay(recordMetMiso(qFresh).state, nextDay);
  const tNext = resetIfNewDay(tAlready, nextDay);
  assert.equal(qNext.reset, true);
  assert.deepEqual(tNext, emptyTreats(nextDay));
  assert.equal(talkToNpc("pig", qNext.state, tNext).phase, "ask");
});

test("collecting both rooftop treats and completing all four storyline treats yields all 6 daily treats", () => {
  let treats = emptyTreats(DAY);
  let quests = emptyQuests(DAY);

  for (const spot of [...LEVELS.outside.treats, ...LEVELS.sky.treats]) {
    treats = pickUp(treats, spot.id).state;
  }

  // Recruiter quiz
  const question = recruiterQuestionForDay(DAY);
  const quiz = answerRecruiterQuiz(quests, treats, DAY, question.correctIndex);
  assert.equal(quiz.rewardTreat, true);
  quests = quiz.quests;
  treats = quiz.treats;

  // Pig, Stagehand, Warrior
  quests = recordStopOpened(quests, "pinlet").state;
  quests = recordStopOpened(quests, "pergamon").state;
  quests = recordStopOpened(quests, talks[0].id).state;

  for (const npcId of ["pig", "stagehand"] as const) {
    const result = talkToNpc(npcId, quests, treats);
    assert.equal(result.phase, "reward");
    assert.equal(result.rewardTreat, true);
    quests = result.quests;
    treats = result.treats;
  }

  assert.equal(treats.found.length, TREAT_COUNT);
  assert.equal(available(treats), TREAT_COUNT);
});

test("all street NPCs holler progress-aware hints automatically on approach", () => {
  const q0 = emptyQuests(DAY);
  const t0 = emptyTreats(DAY);

  // Recruiter hollers screening prompt, then points to pig afterward.
  assert.deepEqual(recruiterGreetingLines(q0, t0), questNpcs.recruiter.greeting);
  assert.deepEqual(npcGreetingLines("recruiter", q0, pickUp(t0, "quest-recruiter").state), questNpcs.recruiter.afterward);

  // Pig hollers from above Pinlet across all 4 progress states.
  assert.deepEqual(pigGreetingLines(q0, t0), questNpcs.pig.greeting);
  assert.deepEqual(pigGreetingLines(recordStopOpened(q0, "pinlet").state, t0), questNpcs.pig.needPergamon);
  assert.deepEqual(pigGreetingLines(recordStopOpened(q0, "pergamon").state, t0), questNpcs.pig.needPinlet);
  const qBothProjects = recordStopOpened(recordStopOpened(q0, "pinlet").state, "pergamon").state;
  assert.deepEqual(pigGreetingLines(qBothProjects, t0), questNpcs.pig.greetingReady);
  assert.deepEqual(npcGreetingLines("pig", qBothProjects, pickUp(t0, "quest-pig").state), questNpcs.pig.afterward);

  // Stagehand hollers before talk, ready after talk, then points to warrior afterward.
  assert.deepEqual(stagehandGreetingLines(q0, t0), questNpcs.stagehand.greeting);
  const qTalk = recordStopOpened(q0, talks[0].id).state;
  assert.deepEqual(stagehandGreetingLines(qTalk, t0), questNpcs.stagehand.greetingReady);
  assert.deepEqual(npcGreetingLines("stagehand", qTalk, pickUp(t0, "quest-stagehand").state), questNpcs.stagehand.afterward);
});
