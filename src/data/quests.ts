// Daily NPC quest copy, quest item labels, treat IDs, and screen-reader announcements.

export const QUEST_TREAT_IDS = ["quest-pig", "quest-fisherman", "quest-stagehand", "quest-warrior"] as const;

export type QuestTreatId = (typeof QUEST_TREAT_IDS)[number];
export type QuestNpcId = "pig" | "fisherman" | "stagehand" | "warrior";
export type QuestItem = "warm-mug" | "brass-lure";

export const questItemLabels: Readonly<Record<QuestItem, string>> = {
  "warm-mug": "WARM MUG",
  "brass-lure": "BRASS LURE",
};

export const questAnnouncements = {
  mugWarmed: "The 1984 computer's exhaust fan warmed up the coffee mug on the desk.",
  mugPickedUp: "Picked up the warm coffee mug.",
  lureReceived: "Got the shiny brass lure.",
  treatReward: (npcHeading: string, remaining: number): string =>
    `${npcHeading} gave you a cat treat. ${remaining} ${remaining === 1 ? "treat" : "treats"} remaining.`,
} as const;

type BaseQuestNpc = {
  readonly id: QuestNpcId;
  readonly heading: string;
  readonly treatId: QuestTreatId;
  readonly ask: readonly string[];
  readonly reward: readonly string[];
  readonly afterward: readonly string[];
};

type QuestNpcMap = {
  readonly pig: BaseQuestNpc & {
    readonly id: "pig";
    readonly treatId: "quest-pig";
    readonly needEmber: readonly string[];
    readonly needPinlet: readonly string[];
  };
  readonly fisherman: BaseQuestNpc & {
    readonly id: "fisherman";
    readonly treatId: "quest-fisherman";
  };
  readonly stagehand: BaseQuestNpc & {
    readonly id: "stagehand";
    readonly treatId: "quest-stagehand";
    readonly needPodium: readonly string[];
    readonly needTalk: readonly string[];
  };
  readonly warrior: BaseQuestNpc & {
    readonly id: "warrior";
    readonly treatId: "quest-warrior";
    readonly waiting: readonly string[];
    readonly forgotMug: readonly string[];
    readonly hasMug: readonly string[];
  };
};

export const questNpcs = {
  pig: {
    id: "pig",
    heading: "Flying Pig",
    treatId: "quest-pig",
    ask: [
      "Oink. Yes, I took the fisherman's shiny lure. Also this fish biscuit. Consider it a design review.",
      "Want them? Go inspect Pinlet below me and Ember next door. I refuse to hand out snacks to someone who skips the PR.",
    ],
    needEmber: [
      "Good, you read Pinlet—so nobody has to ask 'which button?' again.",
      "Now check the Ember TV next door. Fifty-four megabytes of Rust deserves a look.",
    ],
    needPinlet: [
      "Nice, you checked Ember. Still being rewritten in Rust, obviously.",
      "Now read the Pinlet board right under your boots.",
    ],
    reward: [
      "LGTM. Approved with one minor nit: you climbed a corkboard to talk to a pig.",
      "Here's your fish biscuit—and take this shiny lure back to the fisherman. It's not even clickable.",
    ],
    afterward: ["Oink. I'm hovering at 0.8% CPU. Don't ruin my benchmarks."],
  },
  fisherman: {
    id: "fisherman",
    heading: "Akyaka Fisherman",
    treatId: "quest-fisherman",
    ask: [
      "Quiet morning on Gökova Bay. Would be quieter if a flying pig hadn't mugged me for my lucky brass lure.",
      "It flew down the street toward that noticeboard. Bring my lure back and I'll trade you a fresh fish biscuit.",
    ],
    reward: [
      "My lucky lure! Barely even chewed. Wait—did it ask you to review a pull request?",
      "Never mind. Here's a warm fish biscuit straight from the bucket. Don't tell the cat where I sit.",
    ],
    afterward: ["Still no fish biting. Though a biscuit-obsessed cat keeps plotting something in that office."],
  },
  stagehand: {
    id: "stagehand",
    heading: "Stagehand",
    treatId: "quest-stagehand",
    ask: [
      "Two minutes to doors and the speaker is still refactoring the button component.",
      "Hop onto the stage podium and open the Talk notes up there so I know the mic and slides both work. Green-room fish biscuit in it for you.",
    ],
    needPodium: [
      "Slides look great! Still need a real human on the podium though—the mic only picks up people standing behind it.",
    ],
    needTalk: ["Great stage presence, zero slides. Press E on the stage to pull up the talk notes so I can sign off on AV."],
    reward: [
      "Loud, clear, and nobody broke backward compatibility. You're hired for the next conference.",
      "Take this fish biscuit from catering. Don't ask why catering has fish biscuits.",
    ],
    afterward: ["Wait—did someone just rename Button to ActionPrimitive? I need to sit down."],
  },
  warrior: {
    id: "warrior",
    heading: "Old warrior",
    treatId: "quest-warrior",
    ask: [
      "Twelve hundred pixels from the nearest mug of coffee, and a pinecone took out my left knee.",
      "Head back to the Office, boot Oğuzhan's 1984 computer so its exhaust fan reheats the mug on his desk, and bring it here. You can have this suspiciously fishy biscuit from my pack.",
    ],
    waiting: ["Still waiting on that coffee, friend. Boot the 1984 computer in the Office to warm the mug on the desk."],
    forgotMug: [
      "So the old beige machine still boots? Marvelous. You forgot the steaming coffee mug sitting right beside it, friend.",
    ],
    hasMug: ["Wait—is that steaming coffee I smell? Hand it over, friend!"],
    reward: [
      "By Sakar Mountain—steaming hot! Reheated by a 1984 CRT exhaust fan, no less. Exquisite.",
      "Take this fish biscuit. The forest squirrels have been eyeing my pack since noon.",
    ],
    afterward: ["Ah. Warm mug, quiet pines, zero Jira tickets. The knee was worth it."],
  },
} as const satisfies QuestNpcMap;
