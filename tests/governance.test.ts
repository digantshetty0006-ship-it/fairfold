import { resolveQuestion, starters } from "../app/answers";
import { askOnline, onlineReply } from "../app/mira";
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

const records = sampleRecords(1_800_000_000_000).map((s, i) => ({
  ...s,
  id: String(i),
  version: 1,
  updated: s.events[0].at,
}));
const ask = (text: string, focus?: string[]) =>
  resolveQuestion(text, records, focus);

test("all suggested questions and their first follow-ups work without a network call", () => {
  for (let screen = 0; screen < 5; screen++)
    for (const q of starters(records, screen)) {
      const result = ask(q);
      assert.ok(result, q);
      for (const follow of result.prompts ?? [])
        assert.ok(ask(follow, result.focus), follow);
    }
});
test("answers use the current system, including changed names and owners", () => {
  const item = { ...records[0], name: "Matching Pilot", owner: "Alia Singh" };
  assert.match(
    resolveQuestion("Who owns Matching Pilot?", [item])!.text,
    /Alia Singh/,
  );
  assert.match(ask("Which systems have high privacy risk?")!.text, /1 system/);
  assert.deepEqual(ask("How many high risk systems?")?.records, ["0", "4"]);
  assert.deepEqual(ask("Which high-risk systems are in production?")?.records, [
    "4",
  ]);
  assert.match(ask("Summarise my workspace")!.text, /75%/);
  assert.match(ask("Which assessments are unfinished?")!.text, /3 systems/);
  assert.match(ask("Who has the most open actions?")!.text, /Priya Sharma · 6/);
});
test("Mira distinguishes a draft from a review and uses the last topic", () => {
  const result = ask("Tell me about Invoice Extractor")!;
  assert.match(result.text, /unassessed/);
  assert.match(result.text, /4 answers/);
  assert.match(ask("Who owns it?", result.focus)!.text, /Rohan Patel/);
  assert.match(
    ask("Compare Candidate Screener and Fraud Detection")!.text,
    /4\/4 vs 3\/4/,
  );
});
test("what-if answers rerun the rubric and do not mutate saved scores", () => {
  const original = structuredClone(records);
  const answer = ask("Why is Candidate Screener high risk?")!;
  assert.match(answer.text, /Bias 4\/4/);
  assert.match(
    ask("What if we fixed the top gap?", answer.focus)!.text,
    /stay \*\*High\*\*.*, with Privacy at 3\/4/,
  );
  assert.match(
    ask("What if we fixed the top gap?", ["4"])!.text,
    /move from High to \*\*Medium/,
  );
  assert.deepEqual(records, original);
});
test("evidence changes Mira's live action total and preserves the stored rating", () => {
  const updated = {
    ...records[0],
    ...transition(
      records[0],
      {
        kind: "evidence",
        domain: "Bias",
        note: "Synthetic subgroup comparison.",
      },
      Date.now(),
    ),
  };
  assert.match(
    resolveQuestion("Which mitigations are open?", [
      updated,
      ...records.slice(1),
    ])!.text,
    /14 open/,
  );
  assert.match(
    resolveQuestion("Why is Candidate Screener high risk?", [updated])!.text,
    /Bias 4\/4/,
  );
});
test("general questions fall through instead of inventing workspace results", () => {
  for (const q of [
    "What is a model card?",
    "How to get started with C++?",
    "Why is the sky blue?",
    "Compare two sorting algorithms",
    "What is a website?",
    "What is this website built with?",
    "Can you eat raw oats?",
    "How do I use this app to write Java?",
  ])
    assert.equal(ask(q), null, q);
});
test("online calls send only the recent general exchange and handle a busy endpoint", async (t) => {
  const request = t.mock.method(
    globalThis,
    "fetch",
    async (_url: string, opts: RequestInit) => {
      const body = JSON.parse(String(opts.body));
      assert.equal(body.messages.length, 6);
      assert.equal(body.messages.at(-1).content, "A test question");
      assert.doesNotMatch(
        String(opts.body),
        /Candidate Screener|Priya|old message/,
      );
      assert.equal(opts.credentials, "omit");
      return Response.json({
        choices: [{ message: { content: "Test answer" } }],
      });
    },
  );
  const signal = new AbortController().signal;
  const messages = Array.from({ length: 6 }, (_, i) => ({
    role: "user" as const,
    content: i < 2 ? "old message" : "recent",
  }));
  assert.equal(
    await askOnline("A test question", messages, signal),
    "Test answer",
  );
  request.mock.mockImplementation(
    async () => new Response(null, { status: 429 }),
  );
  await assert.rejects(askOnline("retry", [], signal), /cooling down/);
});

test("greetings and small talk stay local even in quick succession", () => {
  const seq = [
    "hii",
    "how are you",
    "hii",
    "Heyyy Mira!",
    "hey, how r u?",
    "thanks",
    "I'm good",
    "how are you doing today?",
    "can you eat",
  ];
  for (const q of seq) assert.equal(ask(q)?.source, "Mira", q);
  assert.match(ask("how are you")!.text, /doing well/);
  assert.equal(
    ask("Hi, why is Candidate Screener high risk?")?.source,
    "Register",
  );
  assert.equal(ask("Hi, what is an LLM?"), null);
});

test("Mira explains Fairfold locally even with typing mistakes and previous context", () => {
  for (const q of [
    "what is thsi website about?",
    "Hi Mira, what's this webiste for?",
    "What is Fairflod?",
    "Can you tell me what this website is about?",
    "Explain this app",
    "What does Fairfold do?",
    "how does this platform work",
    "What can I do here?",
    "What is the purpose of this project?",
    "How do I get started with Fairfold?",
  ]) {
    const result = ask(q, ["0"]);
    assert.equal(result?.source, "Guide", q);
    assert.match(result.text, /Fairfold.*AI systems/);
    assert.match(result.text, /bias, privacy, transparency and security/);
    for (const follow of result.prompts ?? []) assert.ok(ask(follow), follow);
  }
  assert.equal(
    resolveQuestion("what is thsi website about?", [])?.view,
    "overview",
  );
});

test("specific requests still reach the matching action, record or assistant", () => {
  assert.equal(
    ask("How do I register a system on this website?")?.view,
    "register",
  );
  assert.equal(ask("How does Fairfold calculate risk scores?")?.view, "guide");
  assert.equal(ask("What is Candidate Screener used for?")?.source, "Register");
  assert.equal(ask("What can you do?")?.source, "Mira");
});

test("a free-tier 402 uses Retry-After and preserves the original request", async (t) => {
  const calls: string[] = [];
  t.mock.method(
    globalThis,
    "fetch",
    async (_url: string, opts: RequestInit) => {
      calls.push(String(opts.body));
      if (calls.length === 1)
        return Response.json(
          { error: { code: "FREE_LIMIT" } },
          { status: 402, headers: { "Retry-After": "1" } },
        );
      return Response.json({
        choices: [{ message: { content: "Recovered" } }],
      });
    },
  );
  const ticks: number[] = [];
  assert.equal(
    await onlineReply(
      "A test question",
      [],
      new AbortController().signal,
      (n) => ticks.push(n),
    ),
    "Recovered",
  );
  assert.equal(calls.length, 2);
  assert.equal(calls[0], calls[1]);
  assert.equal(ticks[0], 1);
  assert.equal(ticks.at(-1), 0);
});

test("stopping a queued response prevents another provider request", async (t) => {
  const ctrl = new AbortController();
  const req = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(null, { status: 429 }),
  );
  await assert.rejects(
    onlineReply("test", [], ctrl.signal, () => ctrl.abort()),
    { name: "AbortError" },
  );
  assert.equal(req.mock.callCount(), 1);
});

test("non-retryable payment errors are never retried", async (t) => {
  const req = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ error: { code: "PAYMENT_REQUIRED" } }, { status: 402 }),
  );
  await assert.rejects(
    onlineReply("test", [], new AbortController().signal, () => assert.fail()),
    /accept that question/,
  );
  assert.equal(req.mock.callCount(), 1);
});
