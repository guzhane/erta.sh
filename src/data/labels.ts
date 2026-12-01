// Short words the game shows: the signpost boards, the stops' names and what a screen reader hears at a stop.
// Draft labels, to agree with Oguzhan.

export const signLabels = { right: "WORK", left: "OFFICE" } as const;

export const stopLabels = {
  office: "Office",
  intro: "Hello",
  talks: "Talks",
  exit: "Exit",
  computer: "Computer",
  wanderer: "Old warrior",
} as const;

/** What a screen reader hears when the prompt for a stop appears: its name and what E does. */
export function stopAnnouncement(label: string, door: boolean): string {
  return `${label}. Press E to ${door ? "go through" : "open"}.`;
}
