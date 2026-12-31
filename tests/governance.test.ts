import test from "node:test";
import assert from "node:assert/strict";
import { domains, evaluate, level, type Answers } from "../lib/governance/risk";
import {
  fields,
  modification,
  register,
  summary,
  transition,
  ReviewError,
  type Details,
} from "../lib/governance/model";
import { sampleRecords } from "../lib/governance/samples";

const data: Details = {
  name: "Benefits Assistant",
  owner: "Maya Singh",
  type: "Assistant",
  model: "Llama 3.1",
  stage: "Pilot",
  purpose: "Help a case worker explain eligibility rules.",
};
const pending = register(data, 100);
const low: Answers = {
  Bias: [0, 0],
  Privacy: [0, 0],
  Transparency: [0, 0],
  Security: [0, 0],
};
const high: Answers = { ...low, Privacy: [2, 1], Bias: [1, 1] };
const complete = transition(
  pending,
  { kind: "submit", answers: high, note: "Pilot review" },
  200,
);

test("risk bands include both sides of each boundary", () => {
  assert.deepEqual([0, 1, 2, 3, 4].map(level), [
    "Low",
    "Low",
    "Medium",
    "High",
    "High",
  ]);
});
test("a single high area cannot be averaged away", () => {
  for (const d of domains) {
    const r = evaluate({ ...low, [d]: [1, 2] });
    assert.equal(r?.risk, "High");
    assert.deepEqual(r?.drivers, [d]);
    assert.equal(r?.actions.length, 1);
  }
});
test("every combination of eight answers gets the expected peak and number of actions", () => {
  for (let n = 0; n < 3 ** 8; n++) {
    const digits = n.toString(3).padStart(8, "0").split("").map(Number);
    const a = Object.fromEntries(
      domains.map((d, i) => [d, digits.slice(i * 2, i * 2 + 2)]),
    ) as Answers;
    const scores = [0, 2, 4, 6].map((i) => digits[i] + digits[i + 1]);
    const r = evaluate(a)!;
    assert.equal(r.peak, Math.max(...scores));
    assert.equal(r.actions.length, scores.filter((x) => x >= 2).length);
  }
});
test("draft answers never produce a rating or permit partial submission", () => {
  const answers: Answers = { ...low, Security: [0, null] };
  assert.equal(evaluate(answers), null);
  assert.equal(summary(pending).status, "Pending");
  assert.equal(
    summary(transition(pending, { kind: "draft", answers, note: "" }, 120))
      .risk,
    "Unassessed",
  );
  assert.throws(
    () => transition(pending, { kind: "submit", answers, note: "" }, 130),
    ReviewError,
  );
});
test("strict payload validation rejects forged ratings, invalid enum values and empty names", () => {
  assert.equal(fields.safeParse({ ...data, name: "   " }).success, false);
  assert.equal(fields.safeParse({ ...data, risk: "Low" }).success, false);
  const payload = { kind: "submit", answers: high, note: "" };
  assert.equal(
    modification.safeParse({ ...payload, risk: "Low" }).success,
    false,
  );
  assert.equal(
    modification.safeParse({ ...payload, answers: { ...low, Bias: [0, 3] } })
      .success,
    false,
  );
  assert.equal(
    modification.safeParse({ ...payload, answers: { ...low, Unknown: [0, 1] } })
      .success,
    false,
  );
});
test("evidence closes only its matching action and never lowers the rating", () => {
  const proof = transition(
    complete,
    { kind: "evidence", domain: "Privacy", note: "Deletion test passed" },
    300,
  );
  assert.equal(summary(complete).open.length, 2);
  assert.deepEqual(
    summary(proof).open.map((a) => a.domain),
    ["Bias"],
  );
  assert.equal(summary(proof).risk, "High");
  assert.equal(
    summary(transition(proof, { kind: "reopen", domain: "Privacy" }, 350)).open
      .length,
    2,
  );
  assert.throws(
    () =>
      transition(
        proof,
        { kind: "evidence", domain: "Security", note: "No action" },
        310,
      ),
    ReviewError,
  );
});
test("reassessment preserves prior answers and keeps the last rating while in progress", () => {
  const revising = transition(
    complete,
    { kind: "draft", answers: { Bias: [0, 0] }, note: "" },
    350,
  );
  assert.equal(summary(revising).status, "In progress");
  assert.equal(summary(revising).risk, "High");
  const revised = transition(
    revising,
    { kind: "submit", answers: low, note: "" },
    400,
  );
  assert.equal(summary(revised).risk, "Low");
  assert.deepEqual(revised.reviews[1], complete.reviews[0]);
  assert.equal(revised.draft, undefined);
});
test("a scope change opens a review and preserves the earlier model context", () => {
  const edited = transition(
    complete,
    { kind: "edit", fields: { ...data, model: "Different model" } },
    500,
  );
  assert.equal(summary(edited).status, "In progress");
  assert.equal(edited.reviews[0].context.model, data.model);
});
test("demo counts and status totals derive from stored reviews", () => {
  const records = sampleRecords(1800000000000);
  assert.equal(new Set(records.map((r) => r.name)).size, 12);
  assert.equal(
    records.filter((r) => summary(r).status === "Completed").length,
    9,
  );
  assert.equal(records.filter((r) => summary(r).risk === "High").length, 2);
  for (const s of records)
    assert.ok(
      fields.safeParse(
        Object.fromEntries(
          Object.keys(data).map((k) => [k, s[k as keyof Details]]),
        ),
      ).success,
    );
});
