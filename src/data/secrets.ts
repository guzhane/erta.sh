// Small secrets for people who climb the roofs.

// The cat on the Reyz roof says this in a speech bubble when you land beside her (a game joke, like the old warrior).
export const cat = {
  id: "cat",
  heading: "Miso",
  lines: ["Mrrp. I'm Miso.", "This roof is mine, but you may stay a while."],
};

// Placeholder copy until Oguzhan writes Miso's catchphrases.
export const miso = {
  title: "Ask Miso",
  noTreat: "No treat, no talk. Bring me a fish biscuit first.",
  inputLabel: "Ask Miso about Oguzhan or this site",
  askButton: "Ask (1 treat)",
  waiting: "Miso is chewing…",
  privacyNote:
    "Your question is sent to Google's Gemini API and saved without your name or address, so Oguzhan can read what people ask. Don't type anything private.",
  maxLength: 200,
  canned: {
    napping: "Mrrp. I was just napping. Ask me again in a moment.",
    rate: "Slow down, human. Even a cat needs a breather between biscuits.",
    cap: "That's enough questions for today. I'm curling up until tomorrow.",
  },
  mockAnswer: "Mrrp. My human builds AI tools and pixel worlds in Istanbul. Try checking his work stops or office computer.",
} as const;

/** Remaining daily treats shown inside the Ask Miso dialog. */
export function misoTreatsLeft(count: number): string {
  return count === 1 ? "1 treat left today" : `${count} treats left today`;
}

/** Live character count label inside the Ask Miso dialog. */
export function misoCharCount(length: number, max: number): string {
  return `${length} / ${max}`;
}
