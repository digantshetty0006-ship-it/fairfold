import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowUp,
  ArrowUpRight,
  Check,
  ChevronRight,
  Copy,
  Expand,
  Shrink,
  ListChecks,
  MessageSquarePlus,
  ShieldCheck,
  X,
  ChartNoAxesColumn,
  GitCompareArrows,
  Globe,
  Square,
  Undo2,
} from "lucide-react";
import type { System } from "@/lib/governance/model";
import { resolveQuestion, starters, type Answer, type View } from "./answers";
import { SystemIcon } from "./ui";

type Turn = {
  question: string;
  answer?: Answer;
  permission?: boolean;
  failed?: boolean;
};
type Request = { q?: string; id?: string };
export type Ask = (q?: string, id?: string) => void;
const routes: Record<View, string> = {
  register: "Register system",
  guide: "Scoring guide",
  overview: "Go to register",
  activity: "View activity",
  queue: "View assessments",
  mitigations: "View mitigations",
};
const intro =
  "You are Mira, Fairfold’s assistant. Fairfold is an AI governance app for registering systems, assessing bias, privacy, transparency and security, and tracking mitigations. Answer the question accurately and directly in the user's language. Be concise, with short paragraphs, simple bullets and optional **bold**. No headings or tables. For technical requests give concrete examples. For safety-critical advice note limitations. You cannot see workspace records, browse live data or take any actions. Never invent records or approvals. Keep answers under 170 words unless specifically asked for more.";
type Message = { role: "user" | "assistant"; content: string };
export class Backoff extends Error {
  constructor(
    readonly seconds: number,
    readonly limited: boolean,
  ) {
    super(
      limited
        ? "Online AI is cooling down. Please wait before retrying."
        : "Online AI couldn’t complete this request. Please retry.",
    );
  }
}

function retryDelay(header: string | null, fallback: number) {
  if (!header) return fallback;
  const value = /^\d+$/.test(header)
    ? Number(header)
    : Math.ceil((Date.parse(header) - Date.now()) / 1000);
  return Number.isFinite(value) ? Math.max(1, value) : fallback;
}

// This boundary deliberately accepts only general conversation, never system records.
export async function askOnline(
  question: string,
  history: Message[],
  signal: AbortSignal,
) {
  const response = await fetch("https://text.pollinations.ai/openai", {
    method: "POST",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    cache: "no-store",
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "openai-fast",
      max_tokens: 680,
      messages: [
        { role: "system", content: intro },
        ...history
          .slice(-4)
          .map((m) => ({ ...m, content: m.content.slice(0, 1600) })),
        { role: "user", content: question },
      ],
    }),
  });
  if (!response.ok) {
    // The anonymous endpoint uses HTTP 402 with FREE_LIMIT for its per-network
    // cooldown. Payment and authentication errors must never be retried.
    const payload = (await response.json().catch(() => null)) as {
      error?: { code?: string };
    } | null;
    const limited =
      response.status === 429 ||
      (response.status === 402 && payload?.error?.code === "FREE_LIMIT");
    if (limited || [408, 500, 502, 503, 504].includes(response.status)) {
      throw new Backoff(
        retryDelay(response.headers.get("Retry-After"), limited ? 45 : 2),
        limited,
      );
    }
    throw Error(
      "Online AI couldn’t accept that question. Try rephrasing it or ask about your register.",
    );
  }
  const data = (await response.json()) as {
    choices?: { message?: { content?: unknown } }[];
  };
  const answer = data?.choices?.[0]?.message?.content;
  if (typeof answer !== "string" || !answer.trim())
    throw Error("The model didn’t return an answer. Please try again.");
  return answer.trim().slice(0, 6000);
}
function pause(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const stop = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", stop);
      resolve();
    }, ms);
    signal.addEventListener("abort", stop, { once: true });
  });
}

// One automatic retry, with an independent timeout for each attempt.
// A user cancellation interrupts both the fetch and the wait.
export async function onlineReply(
  question: string,
  messages: Message[],
  signal: AbortSignal,
  waiting: (seconds: number) => void,
) {
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted();
    try {
      return await askOnline(
        question,
        messages,
        AbortSignal.any([signal, AbortSignal.timeout(30000)]),
      );
    } catch (error) {
      if (
        signal.aborted ||
        attempt > 0 ||
        !(error instanceof Backoff) ||
        error.seconds > 60
      )
        throw error;
      const until = Date.now() + error.seconds * 1000 + 300;
      while (Date.now() < until) {
        const remaining = until - Date.now();
        waiting(Math.max(1, Math.round(remaining / 1000)));
        await pause(Math.min(1000, remaining), signal);
      }
      waiting(0);
    }
  }
}
function message(text: string): ReactNode {
  return text
    .split(/(\*\*[^*\n]+\*\*|\x60[^\x60\n]+\x60)/g)
    .map((part, i) =>
      part.startsWith("**") && part.endsWith("**") ? (
        <b key={i}>{part.slice(2, -2)}</b>
      ) : part.startsWith("\x60") && part.endsWith("\x60") ? (
        <code key={i}>{part.slice(1, -1)}</code>
      ) : (
        part
      ),
    );
}
function CopyText({ value }: { value: string }) {
  const [result, set] = useState("");
  return (
    <button
      className="mira-copy"
      aria-label="Copy answer"
      title="Copy answer"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value.replaceAll("**", ""));
          set("Copied");
        } catch {
          set("Select text to copy");
        }
        setTimeout(() => set(""), 1800);
      }}
    >
      {result ? (
        <>
          <Check size={13} />
          {result}
        </>
      ) : (
        <Copy size={13} />
      )}
    </button>
  );
}
export function MiraMark({ size = 26 }: { size?: number }) {
  return (
    <img
      className="mira-mark"
      src="/mira.svg"
      width={size}
      height={size}
      alt=""
    />
  );
}
export function MiraStrip({ ask, systems }: { ask: Ask; systems: System[] }) {
  const main = starters(systems, 0);
  return (
    <section className="mira-strip" aria-label="Ask Mira">
      <button className="stripTitle" onClick={() => ask()}>
        <MiraMark size={45} />
        Ask Mira
      </button>
      <div className="stripPrompts">
        {[main[0], main[2]].map((q) => (
          <button key={q} onClick={() => ask(q)}>
            {q}
            <ArrowUpRight size={14} />
          </button>
        ))}
      </div>
      <button className="openChat" aria-label="Open chat" onClick={() => ask()}>
        Open chat{" "}
        <kbd>
          {typeof navigator !== "undefined" && /Mac/.test(navigator.platform)
            ? "⌘"
            : "Ctrl"}{" "}
          K
        </kbd>
        <ChevronRight size={15} />
      </button>
    </section>
  );
}
type Props = {
  systems: System[];
  screen: number;
  request: Request | null;
  close: () => void;
  open: (s: System) => void;
  visit: (v: View) => void;
};
export function Mira({ systems, screen, request, close, open, visit }: Props) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, write] = useState("");
  const [large, expand] = useState(false);
  const [retryIn, setRetryIn] = useState(0);
  const [online, setOnline] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const controller = useRef<AbortController | null>(null);
  const pending = turns.find((turn) => !turn.answer && !turn.permission);
  const opened = !!request;
  const prompts = starters(systems, screen);
  function cancel() {
    controller.current?.abort();
    controller.current = null;
    setRetryIn(0);
  }
  function clear() {
    cancel();
    setTurns([]);
    write("");
    setOnline(false);
    input.current?.focus();
  }
  async function generate(question: string, history: Turn[]) {
    cancel();
    const ctrl = new AbortController();
    controller.current = ctrl;
    const queued = { question };
    setTurns([...history, queued]);
    // An online reply may finish after several local answers. Only replace
    // its own placeholder and leave all subsequent turns in their order.
    function finish(answer: Answer, failed = false) {
      if (controller.current !== ctrl) return;
      setTurns((current) =>
        current.map((turn) =>
          turn === queued ? { question, answer, failed } : turn,
        ),
      );
    }
    const messages = history
      .filter((t) => t.answer?.source === "Online AI" && !t.failed)
      .slice(-2)
      .flatMap((t) => [
        { role: "user" as const, content: t.question },
        { role: "assistant" as const, content: t.answer!.text },
      ]);

    try {
      const text = await onlineReply(
        question,
        messages,
        ctrl.signal,
        setRetryIn,
      );
      finish({ source: "Online AI", text });
    } catch (e) {
      if (controller.current !== ctrl) return;
      const text =
        e instanceof Error && e.message.startsWith("Online AI")
          ? e.message
          : "Online AI didn’t respond. Check your connection or try again. Register questions work without it.";
      finish({ source: "Mira", text }, true);
    } finally {
      if (controller.current === ctrl) {
        controller.current = null;
      }
    }
  }
  function stopResponse() {
    cancel();
    setTurns((current) => current.filter((turn) => turn !== pending));
    write(draft || pending?.question || "");
  }
  function dismiss() {
    if (pending) stopResponse();
    close();
  }
  function send(q: string, id?: string, automatic = false) {
    const question = q.trim();
    if (!question) return;
    const history = turns.filter((t) => !!t.answer).slice(-29);
    const answer = resolveQuestion(
      question,
      systems,
      id ? [id] : history.at(-1)?.answer?.focus,
    );
    if (pending) {
      if (!answer) return;
      write("");
      setTurns((current) => {
        const next = [...current, { question, answer }];
        if (next.length > 30) next.splice(next[0] === pending ? 1 : 0, 1);
        return next;
      });
      return;
    }
    write("");
    if (answer) setTurns([...history, { question, answer }]);
    else if (online && !automatic) void generate(question, history);
    else setTurns([...history, { question, permission: true }]);
  }
  useEffect(() => {
    if (!request) {
      if (controller.current) stopResponse();
      return;
    }
    if (request.q) send(request.q, request.id, true);
    if (window.innerWidth > 655) input.current?.focus({ preventScroll: true });
  }, [request]);
  useEffect(() => {
    if (!opened) return;
    const node = body.current;
    if (!node) return;
    if (!turns.length) {
      node.scrollTop = 0;
      return;
    }
    const row = node.lastElementChild as HTMLElement | null;
    node.scrollTop = row?.classList.contains("turn")
      ? row.offsetTop - 12
      : node.scrollHeight;
  }, [turns, opened, large]);
  useEffect(() => {
    if (!opened) return;
    const exit = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", exit);
    const root = document.querySelector("main");
    if ((window.innerWidth <= 655 || large) && root) root.inert = true;
    return () => {
      document.removeEventListener("keydown", exit);
      if (root) root.inert = false;
    };
  }, [opened, large]);
  useEffect(
    () => () => {
      controller.current?.abort();
    },
    [],
  );
  useEffect(() => {
    const el = input.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = Math.min(el.scrollHeight, 118) + "px";
    }
  }, [draft, opened]);
  if (!request) return null;
  const choose = (q: string) => {
    send(q, undefined, true);
    if (window.innerWidth > 655) input.current?.focus({ preventScroll: true });
  };
  const icons = [ChartNoAxesColumn, ShieldCheck, ListChecks, GitCompareArrows];
  const prior = turns.slice(0, -1);
  return (
    <>
      {large && (
        <button
          className="miraScrim"
          aria-label="Close expanded chat"
          onClick={dismiss}
        />
      )}
      <section
        className={"mira-box" + (large ? " expanded" : "")}
        aria-label="Mira assistant"
        role="dialog"
      >
        <div className="mira-head">
          <MiraMark size={35} />
          <div>
            <h2>Mira</h2>
            <small>Fairfold assistant</small>
          </div>
          <button
            className="iconbutton"
            title="New chat"
            aria-label="New chat"
            onClick={clear}
          >
            <MessageSquarePlus size={18} />
          </button>
          <button
            className="iconbutton expand"
            aria-label={large ? "Shrink chat" : "Expand chat"}
            title={large ? "Shrink chat" : "Expand chat"}
            onClick={() => expand(!large)}
          >
            {large ? <Shrink size={17} /> : <Expand size={17} />}
          </button>
          <button
            className="iconbutton"
            aria-label="Close chat"
            title="Close chat"
            onClick={dismiss}
          >
            <X size={19} />
          </button>
        </div>
        <div
          className="mira-body"
          ref={body}
          role="log"
          aria-live="polite"
          aria-relevant="additions text"
        >
          {!turns.length ? (
            <div className="mira-start">
              <MiraMark size={68} />
              <h2>Where should we start?</h2>
              <p>
                Ask about a system, compare risks or get help with a review.
              </p>
              <div className="mira-starters">
                {prompts.map((q, i) => {
                  const Icon = icons[i];
                  return (
                    <button key={q} onClick={() => choose(q)}>
                      <Icon size={17} />
                      <span>{q}</span>
                      <ArrowUpRight size={16} />
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            turns.map(({ question, answer, permission, failed }, i) => {
              const latest = i === turns.length - 1;
              const related =
                answer?.records
                  ?.map((id) => systems.find((s) => s.id === id))
                  .filter((s): s is System => !!s) ?? [];
              return (
                <div key={i} className="turn">
                  <div className="mira-user">{question}</div>
                  <div className="mira-by">
                    <MiraMark size={22} />
                    Mira{" "}
                    {answer && (
                      <small>
                        {answer.source === "Register"
                          ? "Workspace data"
                          : answer.source === "Guide"
                            ? "Fairfold guide"
                            : answer.source === "Online AI"
                              ? "Online AI"
                              : ""}
                      </small>
                    )}
                    {answer && !failed && <CopyText value={answer.text} />}
                  </div>
                  {answer ? (
                    <>
                      <div className="mira-text">{message(answer.text)}</div>
                      {!!related.length && (
                        <div className="sources">
                          {related.slice(0, 3).map((s) => (
                            <button
                              key={s.id}
                              title={"Open " + s.name}
                              onClick={() => open(s)}
                            >
                              <SystemIcon type={s.type} />
                              <span>{s.name}</span>
                              <ChevronRight size={14} />
                            </button>
                          ))}
                        </div>
                      )}
                      {answer.view && (
                        <button
                          className="mira-go"
                          onClick={() => visit(answer.view!)}
                        >
                          {routes[answer.view]}
                          <ArrowUpRight size={15} />
                        </button>
                      )}
                      {failed && latest && (
                        <button
                          className="mira-go"
                          onClick={() => generate(question, prior)}
                        >
                          Try again <Undo2 size={14} />
                        </button>
                      )}
                      {latest && answer.prompts && (
                        <div className="mira-follow">
                          {answer.prompts
                            .filter((p) => p !== question)
                            .slice(0, 3)
                            .map((p) => (
                              <button key={p} onClick={() => choose(p)}>
                                {p}
                                <ArrowUpRight size={13} />
                              </button>
                            ))}
                        </div>
                      )}
                    </>
                  ) : permission ? (
                    <div className="online-choice">
                      <b>Use online AI for this question?</b>
                      <p>
                        Pollinations will receive the question above and up to
                        two recent online exchanges. I won’t attach your
                        register. Keep personal or confidential details out of
                        chat.
                      </p>
                      <button
                        className="btn compact primary"
                        onClick={() => generate(question, prior)}
                      >
                        Send this question
                      </button>
                      <button
                        className="link"
                        onClick={() => {
                          setTurns(prior);
                          write(question);
                          input.current?.focus();
                        }}
                      >
                        Edit
                      </button>
                    </div>
                  ) : retryIn ? (
                    <div className="mira-text">
                      <b>Online reply in queue · retry in {retryIn}s</b>
                      <p>
                        You can still ask about Fairfold or your systems below.
                      </p>
                      <button className="mira-go" onClick={stopResponse}>
                        Cancel and edit
                      </button>
                    </div>
                  ) : (
                    <div className="typing" role="status">
                      <span /> <span /> <span /> Thinking…
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
        <div className="mira-bottom">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(draft);
            }}
          >
            <textarea
              rows={1}
              ref={input}
              maxLength={1000}
              aria-label="Message Mira"
              placeholder={
                pending
                  ? "Ask about Fairfold while you wait…"
                  : "Ask Mira anything…"
              }
              value={draft}
              onChange={(e) => write(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  send(draft);
                }
              }}
            />
            {pending ? (
              <button
                type="button"
                aria-label="Stop response"
                onClick={stopResponse}
              >
                <Square size={15} />
              </button>
            ) : null}
            {(!pending || draft.trim()) && (
              <button
                type="submit"
                aria-label="Send message"
                title={
                  pending
                    ? "Only Fairfold questions are available while an online reply is pending"
                    : "Send message"
                }
                disabled={
                  !draft.trim() ||
                  (!!pending &&
                    !resolveQuestion(
                      draft,
                      systems,
                      turns.findLast((t) => !!t.answer)?.answer?.focus,
                    ))
                }
              >
                <ArrowUp size={19} />
              </button>
            )}
          </form>
          <div className="mira-note">
            <button
              type="button"
              aria-pressed={online}
              title="Allow online answers for general questions"
              onClick={() => {
                if (online && pending) stopResponse();
                setOnline(!online);
              }}
            >
              <Globe size={13} />
              Online AI · {online ? "Auto" : "Ask first"}
              <i />
            </button>
            <span>
              {online ? "Pollinations · Check answers" : "Register stays local"}
            </span>
          </div>
          {online && (
            <small className="cloud-note">
              General questions and recent online chat go to Pollinations. Use
              fictional data only.
            </small>
          )}
        </div>
      </section>
    </>
  );
}
