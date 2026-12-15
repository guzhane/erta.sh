// Single-storyline quest state, localStorage persistence, career quiz logic, and NPC dialogue transitions.
// Pure logic (no DOM or window references) so it runs in node --test.

import { type QuestNpcId, questNpcs, RECRUITER_QUESTIONS, type RecruiterQuestion } from "../data/quests.ts";
import { talks } from "../data/talks.ts";
import { available, hasFound, pickUp, type TreatState } from "./treats.ts";

export const QUESTS_STORAGE_KEY = "erta.miso.quests.v2";

export type QuestState = {
  day: string;
  metMiso: boolean;
  openedStops: string[];
};

export type QuestTalkPhase =
  | "before-miso"
  | "after-miso"
  | "has-treats"
  | "ask"
  | "need-pergamon"
  | "need-pinlet"
  | "reward"
  | "shortcut"
  | "afterward";

export type TalkResult = {
  quests: QuestState;
  treats: TreatState;
  lines: readonly string[];
  phase: QuestTalkPhase;
  rewardTreat: boolean;
  shortcutTo?: "office";
};

export type RecruiterAnswerResult = {
  quests: QuestState;
  treats: TreatState;
  correct: boolean;
  rewardTreat: boolean;
  lines: readonly string[];
};

/** Fresh quest state for `day`. */
export function emptyQuests(day: string): QuestState {
  return {
    day,
    metMiso: false,
    openedStops: [],
  };
}

/** Reset quest progress when the local calendar day rolls over. */
export function resetQuestsIfNewDay(state: QuestState, day: string): { state: QuestState; reset: boolean } {
  if (state.day !== day) return { state: emptyQuests(day), reset: true };
  return { state, reset: false };
}

/** Load and validate today's quest state from storage, falling back cleanly on stale or corrupt data. */
export function loadQuests(storage: Pick<Storage, "getItem"> | null | undefined, day: string): QuestState {
  if (!storage) return emptyQuests(day);
  try {
    const raw = storage.getItem(QUESTS_STORAGE_KEY);
    if (!raw) return emptyQuests(day);
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return emptyQuests(day);

    const record = parsed as Record<string, unknown>;
    if (record.day !== day || !Array.isArray(record.openedStops)) return emptyQuests(day);

    const openedStops: string[] = [];
    const seen = new Set<string>();
    for (const item of record.openedStops) {
      if (typeof item !== "string") continue;
      const trimmed = item.trim();
      if (!trimmed || seen.has(trimmed)) continue;
      seen.add(trimmed);
      openedStops.push(trimmed);
    }

    return {
      day,
      metMiso: record.metMiso === true,
      openedStops,
    };
  } catch {
    return emptyQuests(day);
  }
}

/** Persist quest state to storage; returns false if storage is unavailable or throws. */
export function saveQuests(storage: Pick<Storage, "setItem"> | null | undefined, state: QuestState): boolean {
  if (!storage) return false;
  try {
    storage.setItem(
      QUESTS_STORAGE_KEY,
      JSON.stringify({
        day: state.day,
        metMiso: state.metMiso,
        openedStops: [...state.openedStops],
      }),
    );
    return true;
  } catch {
    return false;
  }
}

/** Record that the visitor has met Miso in the office (e.g. opened her dialog or talked to her). */
export function recordMetMiso(state: QuestState): { state: QuestState; changed: boolean } {
  if (state.metMiso) return { state, changed: false };
  return { state: { ...state, metMiso: true }, changed: true };
}

/** Record opening a stop once; ignores blank or duplicate IDs without mutating `state`. */
export function recordStopOpened(state: QuestState, stopId: string): { state: QuestState; changed: boolean } {
  const trimmed = stopId.trim();
  if (!trimmed || state.openedStops.includes(trimmed)) return { state, changed: false };
  return { state: { ...state, openedStops: [...state.openedStops, trimmed] }, changed: true };
}

/** Deterministically pick today's career screening question from `RECRUITER_QUESTIONS`. */
export function recruiterQuestionForDay(day: string): RecruiterQuestion {
  let hash = 0;
  for (let i = 0; i < day.length; i++) {
    hash = (hash * 31 + day.charCodeAt(i)) >>> 0;
  }
  return RECRUITER_QUESTIONS[hash % RECRUITER_QUESTIONS.length];
}

/** Evaluate a choice for today's recruiter quiz; awards the recruiter treat on a correct answer. */
export function answerRecruiterQuiz(
  quests: QuestState,
  treats: TreatState,
  day: string,
  choiceIndex: number,
): RecruiterAnswerResult {
  if (hasFound(treats, questNpcs.recruiter.treatId)) {
    return {
      quests,
      treats,
      correct: true,
      rewardTreat: false,
      lines: questNpcs.recruiter.afterward,
    };
  }
  const question = recruiterQuestionForDay(day);
  if (choiceIndex !== question.correctIndex) {
    return {
      quests,
      treats,
      correct: false,
      rewardTreat: false,
      lines: [question.wrongHint],
    };
  }
  const { state: nextTreats, picked } = pickUp(treats, questNpcs.recruiter.treatId);
  return {
    quests,
    treats: nextTreats,
    correct: true,
    rewardTreat: picked,
    lines: questNpcs.recruiter.reward,
  };
}

/** Lines for the fisherman's automatic callout bubble (visible on load and when passing him). */
export function fishermanGreetingLines(quests: QuestState, treats: TreatState): readonly string[] {
  if (available(treats) > 0) return questNpcs.fisherman.hasTreats;
  if (quests.metMiso) return questNpcs.fisherman.afterMiso;
  return questNpcs.fisherman.beforeMiso;
}

/** Lines for the recruiter's automatic holler bubble when walking past after the Work buildings. */
export function recruiterGreetingLines(_quests: QuestState, treats: TreatState): readonly string[] {
  if (hasFound(treats, questNpcs.recruiter.treatId)) return questNpcs.recruiter.afterward;
  return questNpcs.recruiter.greeting;
}

/** Lines for the flying pig's automatic holler bubble from above Pinlet (visible even from the ground). */
export function pigGreetingLines(quests: QuestState, treats: TreatState): readonly string[] {
  if (hasFound(treats, questNpcs.pig.treatId)) return questNpcs.pig.afterward;
  const readPinlet = quests.openedStops.includes("pinlet");
  const readPergamon = quests.openedStops.includes("pergamon");
  if (readPinlet && readPergamon) return questNpcs.pig.greetingReady;
  if (readPinlet) return questNpcs.pig.needPergamon;
  if (readPergamon) return questNpcs.pig.needPinlet;
  return questNpcs.pig.greeting;
}

/** Lines for the stagehand's automatic holler bubble beside the Talks Stage. */
export function stagehandGreetingLines(quests: QuestState, treats: TreatState): readonly string[] {
  if (hasFound(treats, questNpcs.stagehand.treatId)) return questNpcs.stagehand.afterward;
  const readTalk = talks.some((talk) => quests.openedStops.includes(talk.id));
  if (readTalk) return questNpcs.stagehand.greetingReady;
  return questNpcs.stagehand.greeting;
}

/** Lines for the old warrior's automatic approach bubble. */
export function warriorGreetingLines(_quests: QuestState, _treats: TreatState): readonly string[] {
  return questNpcs.warrior.greeting;
}

/** Automatic holler lines for any street NPC. */
export function npcGreetingLines(npcId: QuestNpcId, quests: QuestState, treats: TreatState): readonly string[] {
  switch (npcId) {
    case "fisherman":
      return fishermanGreetingLines(quests, treats);
    case "recruiter":
      return recruiterGreetingLines(quests, treats);
    case "pig":
      return pigGreetingLines(quests, treats);
    case "stagehand":
      return stagehandGreetingLines(quests, treats);
    case "warrior":
      return warriorGreetingLines(quests, treats);
  }
}

function talkResult(
  quests: QuestState,
  treats: TreatState,
  lines: readonly string[],
  phase: QuestTalkPhase,
  shortcutTo?: "office",
): TalkResult {
  return {
    quests,
    treats,
    lines,
    phase,
    rewardTreat: false,
    ...(shortcutTo !== undefined ? { shortcutTo } : {}),
  };
}

function talkToFisherman(quests: QuestState, treats: TreatState): TalkResult {
  if (available(treats) > 0) {
    return talkResult(quests, treats, questNpcs.fisherman.hasTreats, "has-treats");
  }
  if (quests.metMiso) {
    return talkResult(quests, treats, questNpcs.fisherman.afterMiso, "after-miso");
  }
  return talkResult(quests, treats, questNpcs.fisherman.beforeMisoTalk, "before-miso");
}

function talkToPig(quests: QuestState, treats: TreatState): TalkResult {
  if (hasFound(treats, questNpcs.pig.treatId)) {
    return talkResult(quests, treats, questNpcs.pig.afterward, "afterward");
  }
  const readPinlet = quests.openedStops.includes("pinlet");
  const readPergamon = quests.openedStops.includes("pergamon");
  if (readPinlet && readPergamon) {
    const { state: nextTreats, picked } = pickUp(treats, questNpcs.pig.treatId);
    return { quests, treats: nextTreats, lines: questNpcs.pig.reward, phase: "reward", rewardTreat: picked };
  }
  if (readPinlet) return talkResult(quests, treats, questNpcs.pig.needPergamon, "need-pergamon");
  if (readPergamon) return talkResult(quests, treats, questNpcs.pig.needPinlet, "need-pinlet");
  return talkResult(quests, treats, questNpcs.pig.ask, "ask");
}

function talkToStagehand(quests: QuestState, treats: TreatState): TalkResult {
  if (hasFound(treats, questNpcs.stagehand.treatId)) {
    return talkResult(quests, treats, questNpcs.stagehand.afterward, "afterward");
  }
  const readTalk = talks.some((talk) => quests.openedStops.includes(talk.id));
  if (readTalk) {
    const { state: nextTreats, picked } = pickUp(treats, questNpcs.stagehand.treatId);
    return { quests, treats: nextTreats, lines: questNpcs.stagehand.reward, phase: "reward", rewardTreat: picked };
  }
  return talkResult(quests, treats, questNpcs.stagehand.ask, "ask");
}

function talkToWarrior(quests: QuestState, treats: TreatState): TalkResult {
  return talkResult(quests, treats, questNpcs.warrior.greeting, "shortcut", "office");
}

/** Advance dialogue and quest/treat state when talking to an NPC. */
export function talkToNpc(npcId: QuestNpcId, quests: QuestState, treats: TreatState): TalkResult {
  switch (npcId) {
    case "fisherman":
      return talkToFisherman(quests, treats);
    case "recruiter":
      return hasFound(treats, questNpcs.recruiter.treatId)
        ? talkResult(quests, treats, questNpcs.recruiter.afterward, "afterward")
        : talkResult(quests, treats, [questNpcs.recruiter.intro], "ask");
    case "pig":
      return talkToPig(quests, treats);
    case "stagehand":
      return talkToStagehand(quests, treats);
    case "warrior":
      return talkToWarrior(quests, treats);
  }
}
