// Lightweight public challenge metadata, safe to import from save validation.
export const CHALLENGE_KINDS = ["flashmob", "blackout", "celebrity"] as const;
export type ChallengeKind = (typeof CHALLENGE_KINDS)[number];

export const CHALLENGES = {
  flashmob: {
    title: "Flash mob challenge",
    destination: "Downtown Plaza dancers",
    radius: 12,
    steps: 4,
    maximumScore: 8,
    reward: 15,
  },
  blackout: {
    title: "Grid restoration challenge",
    destination: "Downtown Plaza substation",
    radius: 8,
    steps: 3,
    maximumScore: 3,
    reward: 20,
  },
  celebrity: {
    title: "Star sighting challenge",
    destination: "Downtown Plaza celebrity",
    radius: 30,
    steps: 2,
    maximumScore: 2,
    reward: 15,
  },
} as const;

/** Only these three public events have active rounds. */
export function isChallengeKind(kind: unknown): kind is ChallengeKind {
  return CHALLENGE_KINDS.some((candidate) => candidate === kind);
}
