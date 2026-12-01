// Short words the game shows: the signpost boards, the stops' names and what a screen reader hears at a stop.

export const signLabels = { right: "WORK", left: "OFFICE" } as const;

export const stopLabels = {
  office: "Office",
  radio: "Radio",
  intro: "Hello",
  talks: "Talks",
  exit: "Exit",
  computer: "Computer",
  wanderer: "Old warrior",
} as const;

export type StopAction = "open" | "go through" | "turn on" | "turn off";

/** What a screen reader hears when the prompt for a stop appears: its name and what E does. */
export function stopAnnouncement(label: string, action: StopAction | boolean): string {
  const verb = typeof action === "boolean" ? (action ? "go through" : "open") : action;
  return `${label}. Press E to ${verb}.`;
}
