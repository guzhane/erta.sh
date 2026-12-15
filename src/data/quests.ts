// Single-storyline quest copy ("Earn Miso's Trust"), career quiz questions, treat IDs, and screen-reader announcements.

export const QUEST_TREAT_IDS = ["quest-recruiter", "quest-pig", "quest-stagehand"] as const;

export type QuestTreatId = (typeof QUEST_TREAT_IDS)[number];
export type QuestNpcId = "fisherman" | "recruiter" | "pig" | "stagehand" | "warrior";

export type RecruiterQuestion = {
  readonly id: string;
  readonly prompt: string;
  readonly choices: readonly [string, string, string];
  readonly correctIndex: 0 | 1 | 2;
  readonly wrongHint: string;
};

export const RECRUITER_QUESTIONS: readonly RecruiterQuestion[] = [
  {
    id: "reyz-role",
    prompt: "What is Oğuzhan's current role at Reyz?",
    choices: ["AI Engineer", "Product Owner", "Mobile Developer"],
    correctIndex: 0,
    wrongHint: "Not quite—peek at the Reyz building right behind you and try again.",
  },
  {
    id: "atolye15-redesign",
    prompt: "How fast did Oğuzhan's team ship the 3-month UI library redesign at Atölye15?",
    choices: ["Under 2 months", "6 months", "Over a year"],
    correctIndex: 0,
    wrongHint: "Not quite—check the Atölye15 building behind you and try again.",
  },
  {
    id: "yonelis-yip",
    prompt: "What did Oğuzhan build for Yöneliş's 11,000-product catalog?",
    choices: ["YIP pricing & quote portal", "An offline Rust web library", "A Chrome extension"],
    correctIndex: 0,
    wrongHint: "Not quite—peek at the Yöneliş building back down the street and try again.",
  },
] as const;

export const questAnnouncements = {
  treatReward: (npcHeading: string, remaining: number): string =>
    `${npcHeading} gave you a fish biscuit for Miso. ${remaining} ${remaining === 1 ? "treat" : "treats"} remaining.`,
  warriorShortcut: "Taking the forest shortcut back to Miso's office.",
} as const;

export const questNpcs = {
  fisherman: {
    id: "fisherman",
    heading: "Akyaka Fisherman",
    beforeMiso: ["Psst—Oğuzhan's cat Miso runs the office just to the left. Go say hi; she knows everything about him."],
    beforeMisoTalk: ["Through that office door on the left. Miso's the grey one with the bossy stare—don't keep her waiting."],
    afterMiso: [
      "Met Miso, huh? She won't spill a single secret without fish biscuits.",
      "Walk east through Oğuzhan's work, projects, and talks—you'll earn biscuits as you learn his story.",
    ],
    hasTreats: ["Pocket's smelling fishy! Miso's waiting back in the office whenever you're ready to grill her."],
  },
  recruiter: {
    id: "recruiter",
    heading: "Tech Recruiter",
    treatId: "quest-recruiter" as QuestTreatId,
    greeting: ["Psst—earning biscuits for Miso? Stop here for a quick career screen on those three buildings."],
    intro: "Hold it—earning biscuits for Miso? Quick screening question on Oğuzhan's work history first.",
    reward: [
      "Passed the screen! Here's a fish biscuit for Miso.",
      "Keep heading east—a very opinionated flying pig above Pinlet has the next one.",
    ],
    afterward: ["Shortlisted! Keep heading east—a flying pig above Pinlet is guarding the next biscuit."],
  },
  pig: {
    id: "pig",
    heading: "Flying Pig",
    treatId: "quest-pig" as QuestTreatId,
    greeting: ["Oink! Up here! Earning biscuits for Miso? Read Pinlet below and Pergamon next door, then hop up onto the board."],
    greetingReady: ["Oink! Both projects checked—hop up onto the Pinlet board and claim your fish biscuit for Miso!"],
    ask: [
      "Oink. Miso sent you for biscuits, right? I'm holding one—and I only pay out if you check Oğuzhan's side projects.",
      "Read Pinlet below me and Pergamon next door, then come back up.",
    ],
    needPergamon: ["Good, you saw Pinlet. Now check the Pergamon archive next door, then hop back up for your biscuit."],
    needPinlet: ["Nice, you checked Pergamon. Now read the Pinlet board right below me, then hop back up."],
    reward: ["Approved! One crisp fish biscuit for Miso.", "Head east to the stage—the stagehand's got the next one."],
    afterward: ["Oink. Don't tell Miso I ate the crumbs. Stagehand's to your right."],
  },
  stagehand: {
    id: "stagehand",
    heading: "Stagehand",
    treatId: "quest-stagehand" as QuestTreatId,
    greeting: ["Biscuit hunt for Miso? Check Oğuzhan's talk notes up on stage, then talk to me."],
    greetingReady: ["Saw the talk notes? Talk to me for your green-room fish biscuit!"],
    ask: [
      "Biscuit hunt for Miso? Almost at the end of Oğuzhan's story.",
      "Check his talk notes on stage and I'll hand over a green-room fish biscuit.",
    ],
    reward: [
      "Solid. Take this fish biscuit for Miso—you've got plenty to grill her back in the office.",
      "Or wander into the pines on the right if you want to meet the old warrior and grab a shortcut back.",
    ],
    afterward: ["Miso's waiting back in the office—or head into the pines on the right for a shortcut."],
  },
  warrior: {
    id: "warrior",
    heading: "Old warrior",
    greeting: [
      "I used to walk the whole resume like you. Then I took a pinecone to the knee.",
      "Talk to me if you want a shortcut straight back to Miso's office.",
    ],
  },
} as const;
