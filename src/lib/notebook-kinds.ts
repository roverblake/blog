/* Shared by server and browser code: no database imports here. */

export const NOTE_KINDS = ["fleeting", "literature", "permanent"] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];
export const KIND_LABEL: Record<NoteKind, string> = {
  fleeting: "Fleeting",
  literature: "Literature",
  permanent: "Permanent",
};
export const KIND_HINT: Record<NoteKind, string> = {
  fleeting: "A quick thought to sort out later.",
  literature: "What a source says, in your own words.",
  permanent: "One idea of your own, written to stand alone.",
};
