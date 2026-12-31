import { z } from "zod";
import {
  countAnswers,
  domains,
  evaluate,
  type Answers,
  type Review,
} from "./risk";

export const types = [
  "Assistant",
  "Screening",
  "Prediction",
  "Classification",
  "Analysis",
  "Generation",
  "Detection",
  "Search",
] as const;
export const stages = ["Development", "Pilot", "Production"] as const;
export const fields = z
  .object({
    name: z.string().trim().min(2).max(70),
    owner: z.string().trim().min(2).max(55),
    model: z.string().trim().min(2).max(60),
    type: z.enum(types),
    stage: z.enum(stages),
    purpose: z.string().trim().min(10).max(500),
  })
  .strict();

const choice = z.union([z.literal(0), z.literal(1), z.literal(2)]).nullable();
const draft = z
  .object({
    answers: z.record(z.enum(domains), z.tuple([choice, choice])),
    note: z.string().trim().max(800),
  })
  .strict();
export const modification = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("edit"), fields }).strict(),
  z.object({ kind: z.literal("draft"), ...draft.shape }).strict(),
  z.object({ kind: z.literal("submit"), ...draft.shape }).strict(),
  z
    .object({
      kind: z.literal("evidence"),
      domain: z.enum(domains),
      note: z.string().trim().min(5).max(500),
    })
    .strict(),
  z.object({ kind: z.literal("reopen"), domain: z.enum(domains) }).strict(),
]);
export const update = z
  .object({ version: z.number().int().positive(), change: modification })
  .strict();
export type Details = z.infer<typeof fields>;
export type Change = z.infer<typeof modification>;
export type Draft = { answers: Answers; note: string };
export type AIRecord = Details & {
  created: number;
  draft?: Draft;
  reviews: (Review & { context: Details })[];
  events: { at: number; text: string }[];
};
export type System = AIRecord & {
  id: string;
  version: number;
  updated: number;
};
export type Status = "Completed" | "In progress" | "Pending";

export function details({
  name,
  owner,
  model,
  type,
  stage,
  purpose,
}: Details): Details {
  return { name, owner, model, type, stage, purpose };
}

export function summary(s: AIRecord) {
  const review = s.reviews[0];
  const report = review && evaluate(review.answers);
  const status: Status = s.draft
    ? "In progress"
    : review
      ? "Completed"
      : "Pending";
  const risk: "High" | "Medium" | "Low" | "Unassessed" =
    report?.risk ?? "Unassessed";
  const open = report?.actions.filter((a) => !review.evidence[a.domain]) ?? [];
  return { status, risk, review, report, open };
}

export function register(input: Details, at: number): AIRecord {
  return {
    ...input,
    created: at,
    reviews: [],
    events: [{ at, text: "Registered system" }],
  };
}

export class ReviewError extends Error {}

/** Apply one validated command to an aggregate. Earlier review snapshots stay intact. */
export function transition(
  record: AIRecord,
  change: Change,
  at: number,
): AIRecord {
  const next = structuredClone(record);
  const { review, report } = summary(next);
  let text: string;
  switch (change.kind) {
    case "edit": {
      const changedScope = (
        ["model", "purpose", "type", "stage"] as const
      ).some((key) => next[key] !== change.fields[key]);
      Object.assign(next, change.fields);
      if (changedScope && (review || next.draft)) {
        next.draft = { answers: {}, note: "" };
        text = "Changed scope and opened a fresh assessment";
      } else text = "Updated registration details";
      break;
    }
    case "draft":
      if (!countAnswers(change.answers) && !change.note)
        throw new ReviewError(
          "Answer a question or add a note to save a draft.",
        );
      next.draft = { answers: change.answers, note: change.note };
      text = "Saved assessment draft";
      break;
    case "submit": {
      const result = evaluate(change.answers);
      if (!result)
        throw new ReviewError("Answer all eight questions before submitting.");
      if (next.reviews.length >= 50)
        throw new ReviewError("This demo keeps up to 50 reviews per system.");
      next.reviews.unshift({
        answers: change.answers,
        note: change.note,
        submitted: at,
        evidence: {},
        context: details(record),
      });
      delete next.draft;
      text = "Completed assessment · " + result.risk + " risk";
      break;
    }
    case "evidence":
    case "reopen": {
      const domain = change.domain;
      if (!report?.actions.some((row) => row.domain === domain))
        throw new ReviewError("No matching mitigation in this review.");
      if (change.kind === "evidence") {
        if (review.evidence[domain])
          throw new ReviewError("This action already has evidence.");
        review.evidence[domain] = { note: change.note, at };
        text = "Recorded mitigation evidence · " + domain;
      } else {
        if (!review.evidence[domain])
          throw new ReviewError("This action is already open.");
        delete review.evidence[domain];
        text = "Reopened mitigation · " + domain;
      }
    }
  }
  next.events = [{ at, text }, ...next.events].slice(0, 150);
  return next;
}
