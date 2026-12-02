// Daily NPC quest state, localStorage persistence, desk mug logic, and NPC dialogue transitions.
// Pure logic (no DOM or window references) so it runs in node --test.

import { wanderer } from "../data/forest.ts";
import { type QuestItem, type QuestNpcId, questNpcs } from "../data/quests.ts";
import { talks } from "../data/talks.ts";
import { hasFound, pickUp, type TreatState } from "./treats.ts";

export const QUESTS_STORAGE_KEY = "erta.miso.quests.v1";

export type QuestState = {
  day: string;
  openedStops: string[];
  stoodOnPodium: boolean;
  warriorAsked: boolean;
  mugPickedUp: boolean;
  hasMug: boolean;
  hasLure: boolean;
};

export type QuestTalkPhase =
  | "ask"
  | "need-ember"
  | "need-pinlet"
  | "need-podium"
  | "need-talk"
  | "forgot-mug"
  | "reward"
  | "afterward";

export type TalkResult = {
  quests: QuestState;
  treats: TreatState;
  lines: readonly string[];
  phase: QuestTalkPhase;
  rewardTreat: boolean;
  receivedItem?: QuestItem;
  tradedItem?: QuestItem;
};

/** Fresh quest state for `day`. */
export function emptyQuests(day: string): QuestState {
  return {
    day,
    openedStops: [],
    stoodOnPodium: false,
    warriorAsked: false,
    mugPickedUp: false,
    hasMug: false,
    hasLure: false,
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
      openedStops,
      stoodOnPodium: record.stoodOnPodium === true,
      warriorAsked: record.warriorAsked === true,
      mugPickedUp: record.mugPickedUp === true,
      hasMug: record.hasMug === true,
      hasLure: record.hasLure === true,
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
        openedStops: [...state.openedStops],
        stoodOnPodium: state.stoodOnPodium,
        warriorAsked: state.warriorAsked,
        mugPickedUp: state.mugPickedUp,
        hasMug: state.hasMug,
        hasLure: state.hasLure,
      }),
    );
    return true;
  } catch {
    return false;
  }
}

/** Record opening a stop once; ignores blank or duplicate IDs without mutating `state`. */
export function recordStopOpened(state: QuestState, stopId: string): { state: QuestState; changed: boolean } {
  const trimmed = stopId.trim();
  if (!trimmed || state.openedStops.includes(trimmed)) return { state, changed: false };
  return { state: { ...state, openedStops: [...state.openedStops, trimmed] }, changed: true };
}

/** Mark that the visitor has stood on the talks stage podium today. */
export function recordPodiumVisited(state: QuestState): { state: QuestState; changed: boolean } {
  if (state.stoodOnPodium) return { state, changed: false };
  return { state: { ...state, stoodOnPodium: true }, changed: true };
}

/** Whether the office coffee mug has been warmed by the 1984 computer and still sits on the desk. */
export function isMugWarm(quests: QuestState, foundTreats: ReadonlySet<string>): boolean {
  return quests.openedStops.includes("computer") && !quests.mugPickedUp && !foundTreats.has(questNpcs.warrior.treatId);
}

/** Whether the coffee mug is still sitting on the office desk (cold or warm). */
export function isMugVisibleOnDesk(quests: QuestState, foundTreats: ReadonlySet<string>): boolean {
  return !quests.mugPickedUp && !foundTreats.has(questNpcs.warrior.treatId);
}

/** Pick up the warmed coffee mug from the office desk; only succeeds once the computer has warmed it. */
export function pickUpWarmMug(quests: QuestState, treats: TreatState): { quests: QuestState; pickedUp: boolean } {
  if (!isMugWarm(quests, new Set(treats.found))) return { quests, pickedUp: false };
  return {
    quests: { ...quests, mugPickedUp: true, hasMug: true },
    pickedUp: true,
  };
}

/** Currently carried quest items in deterministic display order. */
export function heldQuestItems(quests: QuestState): QuestItem[] {
  const items: QuestItem[] = [];
  if (quests.hasMug) items.push("warm-mug");
  if (quests.hasLure) items.push("brass-lure");
  return items;
}

function talkResult(quests: QuestState, treats: TreatState, lines: readonly string[], phase: QuestTalkPhase): TalkResult {
  return { quests, treats, lines, phase, rewardTreat: false };
}

function rewardQuest(
  npcId: QuestNpcId,
  quests: QuestState,
  treats: TreatState,
  options: { nextQuests?: QuestState; receivedItem?: QuestItem; tradedItem?: QuestItem } = {},
): TalkResult {
  const npc = questNpcs[npcId];
  const { state: nextTreats, picked } = pickUp(treats, npc.treatId);
  return {
    quests: options.nextQuests ?? quests,
    treats: nextTreats,
    lines: npc.reward,
    phase: "reward",
    rewardTreat: picked,
    ...(options.receivedItem !== undefined ? { receivedItem: options.receivedItem } : {}),
    ...(options.tradedItem !== undefined ? { tradedItem: options.tradedItem } : {}),
  };
}

function talkToPig(quests: QuestState, treats: TreatState): TalkResult {
  const readPinlet = quests.openedStops.includes("pinlet");
  const readEmber = quests.openedStops.includes("ember");
  if (readPinlet && readEmber) {
    return rewardQuest("pig", quests, treats, {
      nextQuests: quests.hasLure ? quests : { ...quests, hasLure: true },
      receivedItem: "brass-lure",
    });
  }
  if (readPinlet) return talkResult(quests, treats, questNpcs.pig.needEmber, "need-ember");
  if (readEmber) return talkResult(quests, treats, questNpcs.pig.needPinlet, "need-pinlet");
  return talkResult(quests, treats, questNpcs.pig.ask, "ask");
}

function talkToFisherman(quests: QuestState, treats: TreatState): TalkResult {
  if (quests.hasLure) {
    return rewardQuest("fisherman", quests, treats, {
      nextQuests: { ...quests, hasLure: false },
      tradedItem: "brass-lure",
    });
  }
  return talkResult(quests, treats, questNpcs.fisherman.ask, "ask");
}

function talkToStagehand(quests: QuestState, treats: TreatState): TalkResult {
  const readTalk = talks.some((talk) => quests.openedStops.includes(talk.id));
  if (quests.stoodOnPodium && readTalk) {
    return rewardQuest("stagehand", quests, treats);
  }
  if (readTalk) return talkResult(quests, treats, questNpcs.stagehand.needPodium, "need-podium");
  if (quests.stoodOnPodium) return talkResult(quests, treats, questNpcs.stagehand.needTalk, "need-talk");
  return talkResult(quests, treats, questNpcs.stagehand.ask, "ask");
}

function talkToWarrior(quests: QuestState, treats: TreatState): TalkResult {
  if (quests.hasMug) {
    return rewardQuest("warrior", quests, treats, {
      nextQuests: { ...quests, warriorAsked: true, hasMug: false },
      tradedItem: "warm-mug",
    });
  }
  const nextQuests = quests.warriorAsked ? quests : { ...quests, warriorAsked: true };
  if (quests.openedStops.includes("computer")) {
    return talkResult(nextQuests, treats, questNpcs.warrior.forgotMug, "forgot-mug");
  }
  return talkResult(nextQuests, treats, questNpcs.warrior.ask, "ask");
}

/** Lines for the old warrior's automatic approach bubble, reflecting active quest progress. */
export function warriorGreetingLines(quests: QuestState, treats: TreatState): readonly string[] {
  if (hasFound(treats, questNpcs.warrior.treatId)) return questNpcs.warrior.afterward;
  if (quests.hasMug) return questNpcs.warrior.hasMug;
  if (quests.openedStops.includes("computer")) return questNpcs.warrior.forgotMug;
  if (quests.warriorAsked) return questNpcs.warrior.waiting;
  return wanderer.lines;
}

/** Advance dialogue and quest/treat state when talking to an NPC. */
export function talkToNpc(npcId: QuestNpcId, quests: QuestState, treats: TreatState): TalkResult {
  const npc = questNpcs[npcId];
  if (hasFound(treats, npc.treatId)) {
    return talkResult(quests, treats, npc.afterward, "afterward");
  }
  switch (npcId) {
    case "pig":
      return talkToPig(quests, treats);
    case "fisherman":
      return talkToFisherman(quests, treats);
    case "stagehand":
      return talkToStagehand(quests, treats);
    case "warrior":
      return talkToWarrior(quests, treats);
  }
}
