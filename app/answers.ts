import { summary, type System } from "@/lib/governance/model";
import {
  rubric,
  domains,
  countAnswers,
  evaluate,
  type Domain,
} from "@/lib/governance/risk";

export type View =
  | "register"
  | "queue"
  | "mitigations"
  | "guide"
  | "activity"
  | "overview";
export type Answer = {
  text: string;
  source: "Register" | "Guide" | "Mira" | "Online AI";
  records?: string[];
  view?: View;
  prompts?: string[];
  focus?: string[];
};
type Item = ReturnType<typeof describe>;
function describe(s: System) {
  return { s, ...summary(s) };
}
const normal = (str: string) =>
  str
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const contains = (a: string, b: string) =>
  !!b && (" " + a + " ").includes(" " + b + " ");
const plural = (n: number, name: string) =>
  n + " " + name + (n === 1 ? "" : "s");
const bold = (str: string) => "**" + str + "**";
const rank = (a: Item, b: Item) =>
  (b.report?.peak ?? -1) - (a.report?.peak ?? -1) ||
  b.open.length - a.open.length ||
  b.s.updated - a.s.updated;
const label = (r: Item) =>
  r.risk === "Unassessed" ? "Unassessed" : r.risk + " risk";
const waiting = "Which assessments are unfinished?";
const urgent = "What needs attention first?";
const tasks = "Which mitigations are open?";
const score = "How does scoring work?";
const cover = "Summarise my workspace";
const recent = "What changed recently?";
const question = (r: Item) =>
  r.report
    ? "Why is " + r.s.name + " rated " + r.risk.toLowerCase() + "?"
    : "What’s left for " + r.s.name + "?";
export function starters(systems: System[], page: number) {
  const all = systems.map(describe).sort(rank);
  const high = all.filter((r) => r.risk === "High");
  const top = high[0] ?? all[0];
  const q = top ? question(top) : score;
  const comp =
    high.length > 1
      ? "Compare " + high[0].s.name + " and " + high[1].s.name
      : cover;
  const list = [
    [urgent, q, waiting, comp],
    [cover, comp, "How do I register a system?", q],
    [waiting, score, q, urgent],
    [tasks, "Who has the most open actions?", q, urgent],
    [recent, cover, waiting, urgent],
  ];
  return [...new Set(list[page] ?? list[0])];
}

const subject: Record<Domain, string> = {
  Bias: "Bias is the risk of systematically worse outcomes for some people. For a hiring tool, compare false rejection rates across relevant groups at the same threshold. A good overall score can hide a large gap.",
  Privacy:
    "Privacy risk depends on what the model and its logs can reveal about people. Trace the data from input to deletion. A written retention policy alone doesn’t show that deletion works.",
  Transparency:
    "Transparency means people can recognise AI involvement, understand the main reasons and challenge an outcome. Test the notice and the appeal route with a real user journey.",
  Security:
    "Security risk depends on who can influence the system and what it can do. Limit permissions, separate trusted instructions from external content and test alerts and manual fallback.",
};
const examples: Record<Domain, string> = {
  Bias: "A dated comparison of false rejections by group, with sample sizes, agreed tolerances and a decision on any gaps.",
  Privacy:
    "A retention map and a deletion test showing that a synthetic record was removed from active storage and logs.",
  Transparency:
    "A copy of the notice and the outcome of a test where a user asked for reasons and reached a human reviewer.",
  Security:
    "A permissions review and a dated exercise confirming alerts and the manual fallback worked.",
};
const guide = (
  text: string,
  view?: View,
  prompts = [cover, urgent],
): Answer => ({ source: "Guide", text, view, prompts });

// Correct a single typing slip only for the short product tour. Never fuzzy
// match a record name or change the question that an online provider receives.
const tourWords = [
  "fairfold",
  "website",
  "platform",
  "project",
  "dashboard",
  "application",
  "about",
  "purpose",
  "what",
  "this",
  "site",
];
function nearWord(input: string, word: string) {
  if (input === word) return true;
  if (Math.abs(input.length - word.length) > 1) return false;
  let i = 0;
  while (input[i] === word[i]) i++;
  if (input.length > word.length) return input.slice(i + 1) === word.slice(i);
  if (input.length < word.length) return input.slice(i) === word.slice(i + 1);
  return (
    input.slice(i + 1) === word.slice(i + 1) ||
    (input[i] === word[i + 1] &&
      input[i + 1] === word[i] &&
      input.slice(i + 2) === word.slice(i + 2))
  );
}
function asksForTour(input: string) {
  if (input.length > 120) return false;
  const phrase = input
    .replace(
      /^(?:(?:can|could|would) you )?(?:please )?(?:tell me (?=what|how))?/,
      "",
    )
    .replace(/ (?:please|in simple (?:words|terms))$/, "")
    .replace(/\bwhat s\b/g, "what is")
    .replace(/\bfair fold\b/g, "fairfold")
    .split(" ")
    .map((word) => tourWords.find((key) => nearWord(word, key)) ?? word)
    .join(" ")
    .replace(
      /\b(?:(?:this|the|your|fairfold) )?(?:website|site|app|application|platform|project|dashboard|tool|demo)\b/g,
      "fairfold",
    );
  return [
    /^what(?: is)? (?:fairfold|this)(?: is)?(?: all)?(?: about| for| (?:used|made|built) for)?$/,
    /^(?:tell me (?:more )?about|explain|about|describe|introduce) (?:fairfold|this)$/,
    /^fairfold(?: overview)?$/,
    /^(?:what is )?(?:the )?(?:purpose|use|goal) of fairfold$/,
    /^what does (?:fairfold|this) do$/,
    /^how does (?:fairfold|this) work$/,
    /^how (?:can i |do i |to )?use (?:fairfold|this)$/,
    /^what can (?:i|we) do (?:here|(?:on|with|in) fairfold)$/,
    /^how (?:do i|to) get started(?: with fairfold)?$/,
  ].some((pattern) => pattern.test(phrase));
}
function help(q: string, domain?: Domain): Answer | null {
  if (
    /\b(add|register|create|new|onboard|log)\b.*\b(system|model|tool|ai|registration|application)s?\b|\bregistration\b|^register$/.test(
      q,
    )
  )
    return guide(
      "Choose **Register system**. Enter a name, owner, model or provider, type, deployment stage and intended use. Describe who relies on it and who could be affected.\n\nOnce you save, open **Start assessment**. Until a review is submitted, the system stays unassessed.",
      "register",
      [score, waiting],
    );
  if (/\b(export|csv|print|download|pdf)\b/.test(q))
    return guide(
      "Use **Export CSV** above the register. It includes every matching row across pages, so filter first if you need a subset. For a single report, open a system and choose **Print report**, then Save as PDF.",
      "overview",
    );
  if (
    /\b(save|resume|continue|start|complete|submit|begin|run|do|conduct|perform)\b.*\b(assessments?|review|draft)\b|\bhow\b.*\bassess\b/.test(
      q,
    )
  )
    return guide(
      "Open **Assessments** and choose Start or Resume. Answer two questions each on bias, privacy, transparency and security. You can save after one answer. Submit all eight to get a rating and recommended actions.",
      "queue",
      [waiting, score],
    );
  if (
    /\b(why|how|what|explain)\b.*\b(score|scores|scored|scoring|rating|ratings|rated|calculate|calculated|thresholds|rubric|risk levels|high risk mean)\b|^scoring$/.test(
      q,
    )
  )
    return guide(
      "**The highest area sets the rating.** Each area adds exposure (0–2) and a gap in safeguards (0–2).\n\n• 0–1 · Low\n• 2 · Medium\n• 3–4 · High\n\nA 3 in Privacy makes the overall result High even if the other areas score zero. Completed means all questions were answered. It doesn’t mean approved.",
      "guide",
      ["Which systems are high risk?", tasks],
    );
  if (/\b(evidence|resolve|close|reopen|reassess|reassessment)\b/.test(q))
    return guide(
      "Open the system from **Mitigations** and select Record evidence. Document what changed, how you tested it and the result. Use fictional data here.\n\nThis closes only that action. Reassess the system to update the rating. Previous reviews remain available.",
      "mitigations",
      [tasks, score],
    );
  if (
    /\b(what is|explain|define|meaning|what does|what s|how to|how can i|how do i)\b/.test(
      q,
    ) &&
    domain
  )
    return guide(
      subject[domain] + "\n\n**Evidence to look for**\n" + examples[domain],
      "guide",
      ["Which systems have " + domain.toLowerCase() + " risk?", score],
    );
  if (/\bwhat (is|s) (responsible ai|ai governance|governance)\b/.test(q))
    return guide(
      "AI governance is how a team decides who is responsible for an AI system, what risks are acceptable and how those decisions are checked. In Fairfold, register an owner, document risks, record evidence and reassess when the use changes.",
      "guide",
    );
  if (
    /\b(what can you|help me use|who are you|what do you do|what is mira)\b|^(help|mira)$/.test(
      q,
    )
  )
    return {
      source: "Mira",
      text: "I’m **Mira**, Fairfold’s assistant. I can explain any rating, compare systems, find unfinished reviews or draft a follow-up note. I can also answer general questions online. I can’t change your register or approve a rollout.",
      prompts: [urgent, waiting, score],
    };
  if (
    /\b(where is my data|where.*stored|data stored|is this private|privacy of|can you see|chat history)\b/.test(
      q,
    )
  )
    return guide(
      "This demo saves systems in Cloudflare D1 for this browser’s workspace. Chat history stays in this tab until you clear it or reload. Register answers are computed here. Online AI receives only questions you choose to send and recent online turns. Use fictional data only.",
    );
  return null;
}
function details(r: Item, q: string, domain?: Domain): Answer {
  const { s, review, report, risk, open, status } = r;
  const label = bold(s.name);
  const action = domain ? open.find((a) => a.domain === domain) : open[0];
  const who = "Who owns it?";
  const next = "What should we fix first?";
  const prompts = [
    next,
    "What if we fixed the top gap?",
    "Draft a review note",
  ];
  const answer = (text: string, p = prompts): Answer => ({
    source: "Register",
    text,
    records: [s.id],
    focus: [s.id],
    prompts: p,
  });
  if (/\b(own|owner|owns|responsible|assigned|contact|accountable)\b/.test(q))
    return answer(
      label +
        " belongs to **" +
        s.owner +
        "**. It uses " +
        s.model +
        " in " +
        s.stage.toLowerCase() +
        ".\n\n" +
        s.purpose,
      [question(r), next],
    );
  if (/\b(model|provider|purpose|used for|what does|stage)\b/.test(q))
    return answer(
      label +
        " uses **" +
        s.model +
        "** in " +
        s.stage.toLowerCase() +
        ". " +
        s.purpose +
        "\n\nOwner · " +
        s.owner +
        "\nStatus · " +
        status +
        " · " +
        risk,
      [question(r), next],
    );
  const draft = s.draft
    ? plural(countAnswers(s.draft.answers), "answer") + " saved out of 8. "
    : "";
  const todo = s.draft
    ? "Resume the draft in Assessments."
    : "Start a review in Assessments.";
  if (!report)
    return answer(
      label +
        " is **unassessed**. " +
        draft +
        todo +
        " A risk rating needs all eight answers.",
      [who, waiting, score],
    );
  if (
    /\b(what if|simulate|hypothetical|would.*(score|risk|rating)|fixed the top gap)\b/.test(
      q,
    )
  ) {
    const area = domain ?? report.drivers[0];
    const [exposure, gap] = review.answers[area]!;
    const altered = evaluate({ ...review.answers, [area]: [exposure, 0] })!;
    return answer(
      "**What if · " +
        s.name +
        "**\n\nIf the " +
        area.toLowerCase() +
        " safeguard were fully tested, its gap would " +
        (gap ? "drop from " + gap + " to 0" : "stay at 0") +
        ". With exposure unchanged, " +
        area +
        " would score " +
        exposure +
        "/4.\n\nOverall risk would " +
        (risk === altered.risk
          ? "stay **" + risk + "**"
          : "move from " + risk + " to **" + altered.risk + "**") +
        ", with " +
        altered.drivers.join(" and ") +
        " at " +
        altered.peak +
        "/4.\n\nThis is a simulation. The saved review hasn’t changed.",
      [next, "What evidence would help?", score],
    );
  }
  const prev = s.reviews[1] && evaluate(s.reviews[1].answers);
  const scores = report.breakdown
    .map((a) => a.domain + " " + a.score + "/4")
    .join(" · ");
  const reason = (d: Domain) => {
    const [a, b] = review.answers[d]!;
    return (
      bold(d + " " + (a! + b!) + "/4") +
      "\n" +
      rubric[d].exposure.options[a!] +
      " (+" +
      a +
      "). " +
      rubric[d].control.options[b!] +
      " (+" +
      b +
      ")."
    );
  };
  const caution = s.draft
    ? "\n\n**Review in progress.** " +
      draft +
      "The rating is from the last submission."
    : "";
  if (
    /\b(previous|history|changed|change since|improved|before|last review)\b/.test(
      q,
    )
  )
    return answer(
      label +
        " has " +
        plural(s.reviews.length, "submitted review") +
        ". " +
        (prev
          ? "The previous peak was " +
            prev.peak +
            "/4 (" +
            prev.risk +
            "). The latest is " +
            report.peak +
            "/4 (" +
            risk +
            ")."
          : "There is no earlier rating to compare.") +
        "\n\n" +
        scores +
        caution,
    );
  if (
    /\b(draft|write|generate|compose)\b.*\b(note|summary|message|email|follow up|brief)\b/.test(
      q,
    )
  )
    return answer(
      "**Draft for " +
        s.owner +
        "**\n\nThe latest review for " +
        s.name +
        " returned " +
        risk.toLowerCase() +
        " risk, driven by " +
        report.drivers.join(" and ") +
        " (" +
        report.peak +
        "/4). " +
        (action
          ? "Please " +
            rubric[action.domain].action.toLowerCase() +
            " and share the test outcome before our next review."
          : "Please confirm when we should next review the system.") +
        caution,
      [who, score],
    );
  if (/\b(evidence|proof|verified|resolved|closed)\b/.test(q)) {
    const relevant = report.actions.filter(
      (a) => !domain || a.domain === domain,
    );
    return answer(
      label +
        "\n\n" +
        (relevant
          .map(
            ({ domain: d }) =>
              bold(d) +
              (review.evidence[d]
                ? " · Evidence recorded\n" + review.evidence[d]?.note
                : " · Open\nExample to collect — " + examples[d]),
          )
          .join("\n\n") || "No action was required for this area.") +
        caution,
      [next, who],
    );
  }
  if (
    /\b(fix|action|actions|mitigate|mitigations?|lower|reduce|recommend|improve|next|advice|first|do about|address|prioriti[sz]e)\b/.test(
      q,
    )
  ) {
    return answer(
      label +
        " · " +
        plural(open.length, "open action") +
        "\n\n" +
        (action
          ? bold(rubric[action.domain].action) +
            "\n" +
            rubric[action.domain].guidance +
            "\n\nOwner · " +
            s.owner +
            (open.length > 1 && !domain
              ? "\nAlso open · " +
                open
                  .slice(1)
                  .map((a) => a.domain)
                  .join(", ")
              : "")
          : domain
            ? rubric[domain].monitor
            : "Check the evidence and reassess after any material change. No open actions remain.") +
        caution,
      ["What evidence would help?", "Draft a review note", who],
    );
  }
  const focus = domain ? [domain] : report.drivers;
  return answer(
    label +
      " · **" +
      risk +
      " risk**\n\n" +
      focus.map(reason).join("\n\n") +
      "\n\n" +
      (domain ? "Overall risk follows the highest area. " : "") +
      scores +
      caution,
  );
}

// Only match complete greetings. A greeting followed by a real question
// must still go through the regular workspace or online answer path.
function conversation(q: string, focus: string[]): Answer | null {
  const reply = (text: string, prompts?: string[]): Answer => ({
    source: "Mira",
    text,
    focus,
    prompts,
  });
  const greeting =
    /^(?:h+i+|h+e+y+|h+e+l+o+|hi+ya|hlo|heya|yo+|namaste|good (?:morning|afternoon|evening))(?: (?:there|mira|again))?(?: |$)/;
  const rest = q
    .replace(greeting, "")
    .replace(/^mira /, "")
    .replace(/ mira$/, "");
  if (!rest && greeting.test(q))
    return reply("Hey! What would you like to know?", [urgent, cover]);
  if (asksForTour(rest))
    return guide(
      "**Fairfold** helps teams track the AI systems they use, who owns each one and which risks need attention.\n\nRegister a system, then answer eight questions about **bias, privacy, transparency and security**. You’ll get a risk rating and specific actions to take. You can record what changed and reassess later.",
      "overview",
      ["How do I register a system?", score, urgent],
    );
  if (/^(?:can|do) (?:you|u) (?:eat|taste)(?: food)?$/.test(rest))
    return reply(
      "I can’t eat or taste food, but I can help you pick a recipe. What are you in the mood for?",
    );
  if (
    /^(?:how (?:are|r) (?:you+|u+)(?: doing)?(?: today)?|how do you do|how s it going|how is it going|how you doing|how are things|hru|how r ya|what s up|whats up|sup|kaise ho|kya haal hai)$/.test(
      rest,
    )
  )
    return reply("I’m doing well, thanks for asking! How’s your day going?");
  if (
    /^(?:i m |i am |im |doing )?(?:good|great|fine|alright|pretty good|very well|not bad)(?: thanks| thank you)?$/.test(
      rest,
    )
  )
    return reply("Glad to hear it! What would you like to work on?", [
      urgent,
      waiting,
    ]);
  if (/^(?:thank you|thanks+|thx|ty|thankyou)(?: so much| a lot)?$/.test(rest))
    return reply("You’re welcome!");
  if (/^(?:bye+|goodbye|see you|good night)$/.test(rest))
    return reply("See you! You can pick up your reviews from Assessments.");
  return null;
}

export function resolveQuestion(
  input: string,
  systems: System[],
  focus: string[] = [],
): Answer | null {
  const q = normal(input);
  if (!q) return null;
  const chat = conversation(q, focus);
  if (chat) return chat;
  const all = systems.map(describe).sort(rank);
  const domain =
    domains.find((d) => contains(q, d.toLowerCase())) ??
    (/\b(fairness|biased)\b/.test(q) ? "Bias" : undefined);
  const exact = all.filter(({ s }) => contains(q, normal(s.name)));
  const names = exact.length
    ? exact
    : all.filter(({ s }) =>
        normal(s.name)
          .split(" ")
          .some(
            (t) =>
              t.length > 4 &&
              !/^(model|assistant|system|search|analysis|detection|support|review|security|privacy|transparency|predictor|classification|scoring|writer)$/.test(
                t,
              ) &&
              contains(q, t),
          ),
      );
  const owners = all.filter(
    ({ s }) =>
      contains(q, normal(s.owner)) ||
      contains(q, normal(s.owner).split(" ")[0]),
  );
  const prior = all.filter((r) => focus.includes(r.s.id));
  const follow =
    (!!domain &&
      /^(and |now |how about |why )?(bias|security|privacy|transparency)( score| risk)?$/.test(
        q,
      )) ||
    /^(what if|simulate|how do (we|i) (fix|improve)|what can (we|i) (fix|improve)|draft (an? )?(message|email)|what changed since)/.test(
      q,
    ) ||
    /\b(it|this one|them|those|these|their|its|both|that one|they|which one|that system|what about|how about)\b|^(why$|tell me more$|go on$|what next$|what evidence|what should we fix|draft a review note|who owns|compare (both|the first two|them|these)|how to fix|how can we (reduce|fix)|what can we do|what should i do next)/.test(
      q,
    );
  const selected =
    q.startsWith("explain the review for ") && prior.length === 1
      ? prior
      : names.length
        ? names
        : follow &&
            !owners.length &&
            !/\b(systems|portfolio|workspace)\b/.test(q)
          ? prior
          : [];
  if (selected.length === 1) return details(selected[0], q, domain);
  const direct = selected.length || owners.length ? null : help(q, domain);
  if (direct) return direct;
  if (
    !owners.length &&
    !selected.length &&
    /\b(how many|total|count|registered|which|list|show)\b/.test(q) &&
    /\b(gpt|gpt 4o|llama|gemini|xgboost|lightgbm|claude|models?|use|uses|using)\b/.test(
      q,
    )
  ) {
    const model = all.filter(
      ({ s }) =>
        contains(q, normal(s.model)) ||
        contains(q, normal(s.model).split(" ")[0]),
    );
    if (model.length)
      return {
        source: "Register",
        text:
          bold(plural(model.length, "matching system")) +
          "\n\n" +
          model
            .map((r) => r.s.name + " · " + r.s.model + " · " + label(r))
            .join("\n"),
        focus: model.map((r) => r.s.id),
        records: model.map((r) => r.s.id),
        prompts: [question(model[0]), cover],
      };
  }
  if (
    !owners.length &&
    !selected.length &&
    /\b(what is|how to|how do|write|explain|why|where|how can)\b/.test(q) &&
    !/\b(assessments?|systems?|workspace|fairfold|mitigations?|our|team|measures?|register|reports?|risks?|reviews?|my|dashboard|unassessed|scores?|coverage|pending|controls?|ratings?|activity|data|mira)\b/.test(
      q,
    )
  )
    return null;
  if (
    !selected.length &&
    !owners.length &&
    /\b(deadlines?|overdue|due dates?|past due)\b/.test(q)
  )
    return guide(
      "Fairfold tracks review status and the last update. There are no due dates in this demo, so I can list unfinished reviews but can’t flag a missed deadline.",
      "queue",
      [waiting, recent],
    );
  if (
    !selected.length &&
    !owners.length &&
    /\b(difference between|compare|versus|vs)\b/.test(q) &&
    !/\b(these|those|systems|reviews|first two|both|them)\b/.test(q)
  )
    return null;
  const reply = (
    text: string,
    rows: Item[] = [],
    view?: View,
    prompts = [urgent, waiting, score],
  ): Answer => ({
    source: "Register",
    text,
    records: rows.map((r) => r.s.id),
    focus: rows.map((r) => r.s.id),
    view,
    prompts,
  });
  if (
    /\b(what changed|recent|recently|latest activity|activity log|recent activity|updates)\b/.test(
      q,
    ) &&
    !selected.length
  ) {
    const events = all
      .flatMap((r) => r.s.events.map((e) => ({ r, ...e })))
      .sort((a, b) => b.at - a.at)
      .slice(0, 4);
    return reply(
      "**Latest activity**\n\n" +
        (events.map((e) => e.r.s.name + " · " + e.text).join("\n\n") ||
          "No activity recorded."),
      [...new Set(events.map((e) => e.r))],
      "activity",
      [cover, urgent],
    );
  }
  const stage =
    /\b(systems?|models?|production|pilots?|in development|tools?|stages?)\b/.test(
      q,
    )
      ? ["Production", "Pilot", "Development"].find((t) =>
          contains(q, t.toLowerCase()),
        )
      : undefined;
  const band =
    /\b(risks?|models?|systems?|unassessed|ratings?|rated|show|how many|which|priority)\b|^(high|medium|low)$/.test(
      q,
    )
      ? ["High", "Medium", "Low", "Unassessed"].find((t) =>
          contains(q, t.toLowerCase()),
        )
      : undefined;
  const compare =
    /\b(compare|vs|versus|difference|side by side)\b/.test(q) &&
    !!(
      selected.length ||
      owners.length ||
      /\b(systems|ratings|risks|reviews|two|both|these|them)\b/.test(q)
    );
  const concerned =
    /\b(attention|priority|prioriti[sz]e|urgent|highest|riskiest|most risky|top risks?|highest risk|biggest risks?|urgent issues?|riskiest systems?|needs? (our |my )?attention|come first|review first|fix first|worst|critical risk|start with)\b/.test(
      q,
    );
  const unfinished =
    /\b(unfinished|incomplete|outstanding|waiting|left to assess|still need|not complete|need review|not been assessed)\b/.test(
      q,
    );
  const status = /\b(pending|not started)\b/.test(q)
    ? "Pending"
    : /\b(drafts?|in progress|ongoing)\b/.test(q)
      ? "In progress"
      : /\b(completed|finished|assessed|done)\b/.test(q) && !unfinished
        ? "Completed"
        : "";
  const actions =
    /\b(mitigations?|actions?|open issues|open items|tasks?|fixes)\b/.test(q);
  let rows = selected.length ? selected : owners.length ? owners : all;
  if (stage) rows = rows.filter((r) => r.s.stage === stage);
  if (status && !actions) rows = rows.filter((r) => r.status === status);
  if (unfinished) rows = rows.filter((r) => r.status !== "Completed");
  if (band && !domain) rows = rows.filter((r) => r.risk === band);
  if (domain && !compare && !actions)
    rows = rows
      .filter((r) =>
        r.report?.breakdown.some(
          (b) => b.domain === domain && (band ? b.risk === band : b.score >= 2),
        ),
      )
      .sort(
        (a, b) =>
          (b.report?.breakdown.find((d) => d.domain === domain)?.score ?? 0) -
          (a.report?.breakdown.find((d) => d.domain === domain)?.score ?? 0),
      );
  if (compare && rows.length < 2)
    return reply(
      "Choose two systems to compare. You can use both names in one message.",
      rows,
      undefined,
      [cover, urgent],
    );
  if (compare && rows.length > 1) {
    const pair = rows.slice(0, 2);
    const [first, second] = pair;
    const findings = pair
      .map(
        ({ s, risk, report }) =>
          bold(s.name) +
          " · " +
          risk +
          "\n" +
          (report
            ? report.breakdown.map((a) => a.domain + " " + a.score).join(" · ")
            : "No submitted scores"),
      )
      .join("\n\n");
    const desc =
      !first.report || !second.report
        ? "A comparison needs two submitted reviews."
        : first.report.peak === second.report.peak
          ? "Both peak at " + first.report.peak + "/4."
          : first.s.name +
            " has the higher peak (" +
            first.report.peak +
            "/4 vs " +
            second.report.peak +
            "/4).";
    return reply(findings + "\n\n" + desc, pair, undefined, pair.map(question));
  }
  if (
    !domain &&
    !band &&
    !status &&
    !unfinished &&
    !actions &&
    !selected.length &&
    !owners.length &&
    /\b(area|dimension|category|domain|factor)s?\b/.test(q) &&
    /\b(risks?|weakest|most|biggest|compare|worst|breakdown|highest|gaps?)\b/.test(
      q,
    )
  ) {
    const groups = domains
      .map((d) => ({
        d,
        affected: rows.filter((r) => r.open.some((a) => a.domain === d)),
      }))
      .sort((a, b) => b.affected.length - a.affected.length);
    return reply(
      "**Open actions by area**\n\n" +
        groups
          .map((g) => g.d + " · " + plural(g.affected.length, "system"))
          .join("\n") +
        "\n\nA system can appear in more than one area.",
      groups[0].affected,
      "mitigations",
      [tasks, urgent],
    );
  }
  if (actions) {
    const resolved = /\b(resolved|closed|done)\b/.test(q);
    const list = rows
      .flatMap(
        (r) =>
          r.report?.actions
            .filter(
              (a) =>
                (!domain || a.domain === domain) &&
                !!r.review.evidence[a.domain] === resolved,
            )
            .map((a) => ({ ...a, r })) ?? [],
      )
      .sort((a, b) => b.score - a.score);
    const people = new Map<string, number>();
    for (const a of list)
      people.set(a.r.s.owner, (people.get(a.r.s.owner) ?? 0) + 1);
    const who = /\b(owners?|who|most)\b/.test(q);
    const lines = who
      ? [...people]
          .sort((a, b) => b[1] - a[1])
          .map(([key, n]) => key + " · " + n)
      : list
          .slice(0, 3)
          .map(
            (a) =>
              bold(a.r.s.name) +
              " · " +
              a.domain +
              " " +
              a.score +
              "/4\n" +
              rubric[a.domain].action,
          );
    const systems = [...new Set(list.map((a) => a.r))];
    return reply(
      bold(plural(list.length, (resolved ? "resolved" : "open") + " action")) +
        " across " +
        plural(systems.length, "system") +
        "." +
        (lines.length ? "\n\n" + lines.join("\n\n") : ""),
      systems,
      "mitigations",
      [who ? tasks : "Who has the most open actions?", waiting],
    );
  }
  if (
    concerned &&
    !unfinished &&
    !status &&
    !domain &&
    !owners.length &&
    !band &&
    !selected.length
  ) {
    const top = rows.filter((r) => r.risk === "High" && r.open.length);
    const other = rows.filter((r) => r.status !== "Completed");
    const target = (
      top.length
        ? top
        : other.length
          ? other
          : rows.filter((r) => r.open.length)
    ).slice(0, 3);
    const intro = top.length
      ? plural(top.length, "high-risk system") + " with open actions"
      : other.length
        ? "Finish the outstanding reviews"
        : "Remaining controls";
    return reply(
      target.length
        ? bold(intro) +
            "\n\n" +
            target
              .map(
                (r) =>
                  bold(r.s.name) +
                  " · " +
                  r.s.owner +
                  "\n" +
                  (r.open.length
                    ? r.open[0].domain +
                      " " +
                      r.open[0].score +
                      "/4. " +
                      rubric[r.open[0].domain].action +
                      "."
                    : r.status +
                      " · " +
                      countAnswers(r.s.draft?.answers ?? {}) +
                      "/8 answered"),
              )
              .join("\n\n")
        : "No reviews or mitigations are outstanding.",
      target,
      undefined,
      target.length ? [question(target[0]), tasks, waiting] : [cover, recent],
    );
  }
  if (
    /\b(coverage|percent|percentage)\b/.test(q) &&
    !domain &&
    !owners.length &&
    !stage &&
    !selected.length &&
    !band
  ) {
    const done = all.filter((r) => r.status === "Completed").length;
    const remaining = all.filter((r) => r.status !== "Completed");
    return reply(
      bold(Math.round((done * 100) / Math.max(all.length, 1)) + "% coverage") +
        " · " +
        done +
        " of " +
        all.length +
        " completed.\n\n" +
        (remaining.length
          ? plural(remaining.length, "review") +
            " remaining. Start with " +
            remaining[0].s.name +
            "."
          : "All assessments are complete."),
      remaining,
      "queue",
      [waiting, urgent],
    );
  }
  if (
    owners.length ||
    selected.length ||
    stage ||
    band ||
    status ||
    unfinished ||
    (domain &&
      /\b(systems?|models?|which|list|show|any|how many|most|risks?|highest)\b/.test(
        q,
      ))
  ) {
    const heading = [
      ...new Set(
        [
          owners[0]?.s.owner,
          stage,
          unfinished ? "Unfinished reviews" : status,
          band,
          domain ? domain + (band ? "" : " ≥ 2/4") : "",
        ].filter(Boolean),
      ),
    ].join(" · ");
    return reply(
      bold(plural(rows.length, "system")) +
        (heading ? " · " + heading : "") +
        (rows.length
          ? "\n\n" +
            rows
              .slice(0, 6)
              .map(
                (r) =>
                  bold(r.s.name) +
                  " · " +
                  r.s.owner +
                  "\n" +
                  (domain
                    ? r.report?.breakdown.find((a) => a.domain === domain)
                        ?.score + "/4 · "
                    : "") +
                  label(r) +
                  " · " +
                  r.status +
                  (r.s.draft
                    ? " (" + countAnswers(r.s.draft.answers) + "/8)"
                    : ""),
              )
              .join("\n\n") +
            (rows.length > 6 ? "\n\nShowing the first 6 matches." : "")
          : "\n\nNo matching records."),
      rows,
      unfinished || status === "Pending" ? "queue" : undefined,
      rows.length
        ? [
            question(rows[0]),
            ...(rows.length > 1 ? ["Compare the first two"] : []),
            score,
          ]
        : [cover, score],
    );
  }
  if (
    /\b(workspace|dashboard|register|portfolio|overview|summary|summari[sz]e|coverage|risk distribution|how many (registered )?(ai )?(systems|models|tools)|total (ai )?systems|(show|list) (me )?(all )?(the )?(ai )?systems|risk breakdown|overall risk|system count)\b/.test(
      q,
    )
  ) {
    const done = all.filter((r) => r.status === "Completed").length;
    const n = (risk: string) => all.filter((r) => r.risk === risk).length;
    return reply(
      bold(
        plural(all.length, "system") +
          " · " +
          Math.round((done * 100) / Math.max(1, all.length)) +
          "% reviewed",
      ) +
        "\n\n" +
        done +
        " completed, " +
        all.filter((r) => r.s.draft).length +
        " in progress, " +
        all.filter((r) => r.status === "Pending").length +
        " pending.\n\n" +
        n("High") +
        " high · " +
        n("Medium") +
        " medium · " +
        n("Low") +
        " low · " +
        n("Unassessed") +
        " unassessed.\n\n" +
        plural(
          all.reduce((n, r) => n + r.open.length, 0),
          "open mitigation",
        ) +
        " across the register.",
      /\blist\b/.test(q) ? all : [],
      "overview",
      [urgent, waiting, recent],
    );
  }

  if (
    /\b(my systems?|our systems?|our models?|registered|our register|our reviews?|assessments?|our risks?|our team|our data|our controls?)\b/.test(
      q,
    )
  )
    return {
      source: "Mira",
      text: "I couldn’t match that to a record. Try a system name, an owner or a risk level.",
      prompts: [cover, urgent, tasks],
    };
  return null;
}
