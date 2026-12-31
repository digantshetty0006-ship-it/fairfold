/** A transparent screening rubric. Ordinal levels are priorities, not probabilities. */
export const domains = ["Bias", "Privacy", "Transparency", "Security"] as const;
export type Domain = (typeof domains)[number];
export type Risk = "High" | "Medium" | "Low";
export type Choice = 0 | 1 | 2;
export type Answers = Partial<Record<Domain, [Choice | null, Choice | null]>>;
export type Review = {
  answers: Answers;
  note: string;
  submitted: number;
  evidence: Partial<Record<Domain, { note: string; at: number }>>;
};

type Question = { prompt: string; options: [string, string, string] };
type Rubric = {
  exposure: Question;
  control: Question;
  action: string;
  guidance: string;
  monitor: string;
};

export const rubric: Record<Domain, Rubric> = {
  Bias: {
    exposure: {
      prompt:
        "How much influence does the system have over people’s opportunities?",
      options: [
        "No individual decisions",
        "Advises a human reviewer",
        "Ranks, selects or excludes people",
      ],
    },
    control: {
      prompt:
        "How have you checked for uneven outcomes across affected groups?",
      options: [
        "Tested relevant groups with agreed limits",
        "Only aggregate results reviewed",
        "Untested or unknown",
      ],
    },
    action: "Check for disparate outcomes",
    guidance:
      "Compare error rates across relevant groups on a representative sample. Agree on acceptable gaps, investigate outliers and route disputed decisions to a human reviewer.",
    monitor: "Repeat subgroup checks when the model or population changes.",
  },
  Privacy: {
    exposure: {
      prompt: "What data reaches the model, its provider or its logs?",
      options: [
        "Public or synthetic data only",
        "Internal or pseudonymised records",
        "Identifiable or sensitive data",
      ],
    },
    control: {
      prompt: "What limits collection and retention?",
      options: [
        "Minimisation and deletion tested",
        "Written policy only",
        "No controls or unknown",
      ],
    },
    action: "Limit personal data and test deletion",
    guidance:
      "Map the fields sent to the provider and stored in logs. Remove unnecessary identifiers, set a retention limit and verify deletion with a test record.",
    monitor:
      "Check retention settings and vendor terms before adding new data sources.",
  },
  Transparency: {
    exposure: {
      prompt: "Who relies on the generated output?",
      options: [
        "Technical team in a sandbox",
        "Staff with review authority",
        "People affected by a recommendation",
      ],
    },
    control: {
      prompt: "Can users recognise, understand and challenge the output?",
      options: [
        "Notice, reasons and review route tested",
        "Notice or documentation only",
        "No explanation or unknown",
      ],
    },
    action: "Explain decisions and offer review",
    guidance:
      "Label AI-assisted outputs, show the factors and limitations behind a result, and test that an affected person can reach a human reviewer.",
    monitor:
      "Verify that notices and review instructions still match the product.",
  },
  Security: {
    exposure: {
      prompt: "Which inputs and actions can the system access?",
      options: [
        "Isolated, read-only test data",
        "Internal tools or trusted input",
        "Public input or privileged actions",
      ],
    },
    control: {
      prompt: "How are access and unexpected behaviour controlled?",
      options: [
        "Permissions, alerts and fallback tested",
        "Basic access controls only",
        "Unverified or missing safeguards",
      ],
    },
    action: "Restrict permissions and test fallback",
    guidance:
      "Grant only necessary tool permissions, validate inputs and require approval for sensitive actions. Verify alerts and the manual fallback with a controlled exercise.",
    monitor:
      "Recheck permissions and run a fallback exercise after integration changes.",
  },
};

export function countAnswers(answers: Answers) {
  return domains.reduce(
    (total, d) => total + (answers[d]?.filter((x) => x != null).length ?? 0),
    0,
  );
}

export function level(points: number): Risk {
  return points >= 3 ? "High" : points === 2 ? "Medium" : "Low";
}

export function evaluate(answers: Answers) {
  if (countAnswers(answers) !== 8) return null;
  const breakdown = domains.map((domain) => {
    const [exposure, gap] = answers[domain]!;
    const score = exposure! + gap!;
    return { domain, score, risk: level(score) };
  });
  const peak = Math.max(...breakdown.map((d) => d.score));
  return {
    risk: level(peak),
    peak,
    breakdown,
    drivers: breakdown
      .filter((row) => row.score === peak)
      .map((row) => row.domain),
    actions: breakdown
      .filter((row) => row.risk !== "Low")
      .sort((a, b) => b.score - a.score),
  };
}

export const decisions: Record<Risk, string> = {
  High: "Pause new rollouts and escalate to the system owner. Review the evidence and reassess before expanding use.",
  Medium:
    "Keep a human reviewer involved. Address the open controls and reassess before increasing exposure.",
  Low: "Continue routine monitoring. Reassess when the model, data or intended use changes.",
};
