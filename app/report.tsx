import { useState } from "react";
import {
  ChevronDown,
  ClipboardCheck,
  Pencil,
  Printer,
  ShieldCheck,
} from "lucide-react";
import {
  countAnswers,
  decisions,
  evaluate,
  rubric,
  type Domain,
} from "@/lib/governance/risk";
import { type System, type Change, summary } from "@/lib/governance/model";
import { Dialog, SystemIcon, date, RiskTag, StatusLabel } from "./ui";

import { MiraMark, type Ask } from "./mira";
type Props = {
  ask: Ask;
  system: System;
  close: () => void;
  edit: () => void;
  assess: () => void;
  save: (c: Change) => void;
  busy: boolean;
  error: string;
};
export function Report({
  system: s,
  ask,
  close,
  edit,
  assess,
  save,
  busy,
  error,
}: Props) {
  const [index, setIndex] = useState(0);
  const [editing, setEditing] = useState<Domain | null>(null);
  const [note, setNote] = useState("");
  const { status } = summary(s);
  const review = s.reviews[index];
  const previous = s.reviews[index + 1];
  const result = review && evaluate(review.answers);
  const context = index ? review.context : s;
  const prior = previous && evaluate(previous.answers);
  return (
    <Dialog title="System details" wide close={close} busy={busy}>
      <div className="report">
        <div className="spread">
          <div className="systemName">
            <SystemIcon type={context.type} />
            <span>
              <h2>{context.name}</h2>
              <small>
                {context.model} · {context.stage} · {context.owner}
              </small>
            </span>
          </div>
          <button
            className="iconbutton"
            disabled={busy}
            aria-label="Edit system"
            onClick={edit}
          >
            <Pencil size={17} />
          </button>
        </div>
        <p>{context.purpose}</p>
        <div className="spread reportControls">
          <StatusLabel value={index ? "Completed" : status} />
          {!index && !editing && (
            <button
              className="explainLink"
              disabled={busy}
              onClick={() => ask("Explain the review for " + s.name, s.id)}
            >
              <MiraMark size={19} /> Ask Mira
            </button>
          )}
          {s.reviews.length > 1 && (
            <select
              aria-label="Review history"
              value={index}
              onChange={(e) => {
                setIndex(Number(e.target.value));
                setEditing(null);
              }}
            >
              {s.reviews.map((r, i) => (
                <option key={r.submitted} value={i}>
                  {i ? "Review " + (s.reviews.length - i) : "Latest"} ·{" "}
                  {date(r.submitted)}
                </option>
              ))}
            </select>
          )}
        </div>
        {!!s.draft && !index && (
          <p className="callout">
            Draft · {countAnswers(s.draft.answers)} of 8 questions answered.{" "}
            {result
              ? "The rating below reflects the last completed assessment for " +
                review.context.model +
                " in " +
                review.context.stage +
                "."
              : ""}
          </p>
        )}
        {result ? (
          <>
            <div className="result">
              <div className="spread">
                <h3>
                  Overall risk <RiskTag risk={result.risk} />
                </h3>
                <small>{date(review.submitted)}</small>
              </div>
              <p>{decisions[result.risk]}</p>
              <small>
                Highest score · {result.drivers.join(", ")} ({result.peak}/4)
                {prior
                  ? " · Previously " + prior.risk.toLowerCase() + " risk"
                  : ""}
              </small>
            </div>
            <h3>Risk breakdown</h3>
            <div className="breakdown">
              {result.breakdown.map(({ domain, risk, score }) => {
                const pair = review.answers[domain]!;
                return (
                  <details key={domain}>
                    <summary>
                      <span>{domain}</span>
                      <span className={"scale " + risk}>
                        {[1, 2, 3, 4].map((i) => (
                          <i key={i} className={i <= score ? "on" : ""} />
                        ))}
                      </span>
                      <span>{score}/4</span>
                      <RiskTag risk={risk} />
                      <ChevronDown size={16} />
                    </summary>
                    <div className="answers">
                      {[rubric[domain].exposure, rubric[domain].control].map(
                        (q, i) => (
                          <div key={i}>
                            <small>{q.prompt}</small>
                            <p>
                              {q.options[pair[i]!]} (+{pair[i]})
                            </p>
                          </div>
                        ),
                      )}
                      {risk === "Low" && <p>{rubric[domain].monitor}</p>}
                    </div>
                  </details>
                );
              })}
            </div>
            {review.note && (
              <p className="notes">
                <b>Review notes</b> {review.note}
              </p>
            )}
            <h3>Recommended mitigations</h3>
            {!result.actions.length && (
              <div className="callout">
                <ShieldCheck size={20} />
                No priority gaps. Schedule another review after any material
                change in use, model or data.
              </div>
            )}
            {result.actions.map(({ domain, risk }) => {
              const proof = review.evidence[domain];
              return (
                <article className="action" key={domain}>
                  <div className="spread">
                    <b>{rubric[domain].action}</b>
                    <RiskTag risk={risk} />
                  </div>
                  <p>{rubric[domain].guidance}</p>
                  {proof && (
                    <p className="proof">
                      Evidence · {date(proof.at)}
                      <br />
                      {proof.note}
                    </p>
                  )}
                  {!index &&
                    (editing === domain ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          save({ kind: "evidence", domain, note });
                          setEditing(null);
                        }}
                      >
                        <label>
                          What was changed and how was it checked?
                          <textarea
                            required
                            minLength={5}
                            maxLength={500}
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                            rows={2}
                          />
                        </label>
                        <button
                          type="button"
                          className="btn compact"
                          onClick={() => setEditing(null)}
                        >
                          Cancel
                        </button>{" "}
                        <button
                          className="btn compact primary"
                          disabled={busy || note.trim().length < 5}
                        >
                          Save evidence
                        </button>
                      </form>
                    ) : (
                      <button
                        className="link"
                        disabled={busy}
                        onClick={() => {
                          if (proof) save({ kind: "reopen", domain });
                          else {
                            setEditing(domain);
                            setNote("");
                          }
                        }}
                      >
                        {proof ? "Reopen action" : "Record evidence"}
                      </button>
                    ))}
                </article>
              );
            })}
          </>
        ) : (
          <div className="pending">
            <ClipboardCheck size={30} />
            <h3>
              {s.draft ? "Continue your assessment" : "Ready for assessment"}
            </h3>
            <p>
              Answer eight questions about bias, privacy, transparency and
              security to see the rating and recommended actions.
            </p>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
      <div className="dialogFoot">
        {result && (
          <button className="btn" onClick={() => window.print()}>
            <Printer size={16} />
            Print report
          </button>
        )}
        <button className="btn primary" onClick={assess} disabled={busy}>
          {s.draft
            ? "Resume assessment"
            : result
              ? "Reassess system"
              : "Start assessment"}
        </button>
      </div>
    </Dialog>
  );
}
