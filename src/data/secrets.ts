// Small secrets on the street and in the office.

// Miso on the office floor says this in a speech bubble when you walk beside her (a game joke, like the old warrior).
export const cat = {
  id: "cat",
  heading: "Miso",
  lines: ["Mrrp. I'm Miso.", "Talk to me if you want to ask anything about Oğuzhan."],
  hasTreatsLines: ["Mrrp! Fish biscuits?", "Talk to me—ask anything about Oğuzhan."],
};

export const miso = {
  title: "Ask Miso",
  noTreat: "No biscuit, no secrets. Walk Oğuzhan's street outside to earn fish biscuits—then come back and ask me anything.",
  lockedPlaceholder: "e.g. What is Oğuzhan building at Reyz?",
  lockedButton: "Needs 1 fish biscuit",
  inputLabel: "Ask Miso about Oğuzhan or this site",
  suggestionsLabel: "Suggested questions",
  suggestions: ["What is Oğuzhan building at Reyz?", "Any easter eggs on this site?", "Show me his CV"],
  askButton: "Ask (1 treat)",
  waiting: "Miso is chewing…",
  showMe: "Show me",
  maxLength: 200,
  canned: {
    napping: "Mrrp. I was just napping. Ask me again in a moment.",
    rate: "Slow down, human. Even a cat needs a breather between biscuits.",
    cap: "That's enough questions for today. I'm curling up until tomorrow.",
  },
  mockAnswer: "Mrrp. My human builds AI tools and pixel worlds in Istanbul. Try checking his work stops or office computer.",
} as const;

export const MISO_MAX_QUESTION_LENGTH = miso.maxLength;

/** Remaining daily treats shown inside the Ask Miso dialog. */
export function misoTreatsLeft(count: number): string {
  return count === 1 ? "1 treat left today" : `${count} treats left today`;
}

/** Live character count label inside the Ask Miso dialog. */
export function misoCharCount(length: number, max: number): string {
  return `${length} / ${max}`;
}
