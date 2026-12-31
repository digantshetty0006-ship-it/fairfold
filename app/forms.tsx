import { useState, type FormEvent } from "react";
import { Check, ChevronDown, Info } from "lucide-react";
import {
  details,
  fields,
  stages,
  types,
  type System,
  type Details,
  type Change,
} from "@/lib/governance/model";
import {
  countAnswers,
  domains,
  rubric,
  type Answers,
  type Choice,
} from "@/lib/governance/risk";
import { Dialog } from "./ui";

type Shared = { close: () => void; busy: boolean; error: string };
export function Registration({
  system,
  save,
  close,
  busy,
  error,
}: Shared & { system?: System; save: (d: Details) => void }) {
  const [invalid, setInvalid] = useState("");
  const initial = system && details(system);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const input = fields.safeParse(
      Object.fromEntries(new FormData(e.currentTarget)),
    );
    if (!input.success) {
      setInvalid(
        "Please check the " +
          input.error.issues[0].path[0] +
          " field. " +
          input.error.issues[0].message,
      );
      return;
    }
    setInvalid("");
    save(input.data);
  }
  return (
    <Dialog
      title={system ? "Edit system" : "Register AI system"}
      close={close}
      busy={busy}
    >
      <form onSubmit={submit}>
        <div className="formContents">
          <p className="muted">
            {system
              ? "Changing the model, type, stage or purpose resets any draft and starts a fresh review. Past results are kept."
              : "Add a system to the register, then assess its risks. Use fictional data in this demo."}
          </p>
          <label>
            System name
            <input
              required
              name="name"
              minLength={2}
              maxLength={70}
              defaultValue={initial?.name}
              placeholder="e.g. Customer Support Copilot"
            />
          </label>
          <div className="two">
            <label>
              System owner
              <input
                required
                name="owner"
                minLength={2}
                maxLength={55}
                defaultValue={initial?.owner}
                placeholder="Name or team"
              />
            </label>
            <label>
              Model or provider
              <input
                required
                name="model"
                minLength={2}
                maxLength={60}
                defaultValue={initial?.model}
                placeholder="e.g. GPT-4o mini"
              />
            </label>
            <label>
              System type
              <select name="type" defaultValue={initial?.type}>
                {types.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label>
              Deployment stage
              <select name="stage" defaultValue={initial?.stage}>
                {stages.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Intended use
            <textarea
              required
              name="purpose"
              maxLength={500}
              minLength={10}
              rows={3}
              placeholder="What does it do, who uses it and who may be affected?"
              defaultValue={initial?.purpose}
            />
          </label>
          {(invalid || error) && <p role="alert">{invalid || error}</p>}
        </div>
        <div className="dialogFoot">
          <button className="btn" type="button" onClick={close} disabled={busy}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? "Saving…" : system ? "Save changes" : "Register system"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
export function Assessment({
  system,
  save,
  close,
  busy,
  error,
}: Shared & { system: System; save: (c: Change) => void }) {
  const [answers, setAnswers] = useState<Answers>(system.draft?.answers ?? {});
  const [note, setNote] = useState(system.draft?.note ?? "");
  const [step, setStep] = useState(
    Math.max(
      0,
      domains.findIndex((d) => !answers[d] || answers[d]!.includes(null)),
    ),
  );
  const [dirty, setDirty] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const domain = domains[step];
  const n = countAnswers(answers);
  const complete = n === 8;
  const pair = answers[domain] ?? [null, null];
  const select = (i: number, v: number) => {
    const next: [Choice | null, Choice | null] = [...pair];
    next[i] = v as Choice;
    setAnswers({ ...answers, [domain]: next });
    setDirty(true);
  };
  const submit = (kind: "submit" | "draft") => save({ kind, answers, note });
  return (
    <Dialog
      title="Risk assessment"
      wide
      close={() => (dirty ? setConfirm(true) : close())}
      busy={busy}
    >
      {confirm ? (
        <>
          <div className="formContents">
            <h3>Save your progress?</h3>
            <p>
              Leaving without saving will discard the changes you made in this
              session.
            </p>
          </div>
          {error && (
            <p className="inlineError" role="alert">
              {error}
            </p>
          )}
          <div className="dialogFoot">
            <button className="link" disabled={busy} onClick={close}>
              Discard changes
            </button>
            <button className="btn" onClick={() => setConfirm(false)}>
              Keep editing
            </button>
            <button
              className="btn primary"
              disabled={busy || (!n && !note.trim())}
              onClick={() => submit("draft")}
            >
              Save draft
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="reviewIntro">
            <div className="spread">
              <b>{system.name}</b>
              <span className="muted">{n} of 8 answered</span>
            </div>
            <p>{system.purpose}</p>
          </div>
          <div className="steps">
            {domains.map((d, i) => (
              <button
                key={d}
                onClick={() => setStep(i)}
                aria-current={step === i ? "step" : undefined}
              >
                {answers[d] && !answers[d]?.includes(null) && (
                  <Check size={15} />
                )}
                {d}
              </button>
            ))}
          </div>
          <div className="questions" key={step}>
            {[rubric[domain].exposure, rubric[domain].control].map((q, i) => (
              <fieldset key={q.prompt}>
                <legend>{q.prompt}</legend>
                {q.options.map((o, v) => (
                  <label key={v} className={pair[i] === v ? "selected" : ""}>
                    <input
                      type="radio"
                      name={domain + i}
                      checked={pair[i] === v}
                      onChange={() => select(i, v)}
                    />
                    {o}
                  </label>
                ))}
              </fieldset>
            ))}
            {step === 3 && (
              <label>
                Review notes (optional)
                <textarea
                  rows={2}
                  maxLength={800}
                  value={note}
                  onChange={(e) => {
                    setNote(e.target.value);
                    setDirty(true);
                  }}
                  placeholder="Evidence, assumptions or follow-up questions"
                />
              </label>
            )}
            {error && <p role="alert">{error}</p>}
            {step === 3 && !complete && (
              <p className="muted">
                Answer the remaining questions before submitting.
              </p>
            )}
          </div>
          <div className="dialogFoot">
            <button
              className="link"
              onClick={() => submit("draft")}
              disabled={busy || (!n && !note.trim())}
            >
              Save draft
            </button>
            {step > 0 && (
              <button
                className="btn"
                disabled={busy}
                onClick={() => setStep(step - 1)}
              >
                Back
              </button>
            )}
            {step < 3 ? (
              <button className="btn primary" onClick={() => setStep(step + 1)}>
                Next section
              </button>
            ) : (
              <button
                className="btn primary"
                disabled={busy || !complete}
                onClick={() => submit("submit")}
              >
                Submit assessment
              </button>
            )}
          </div>
        </>
      )}
    </Dialog>
  );
}

export function Guide({ close }: { close: () => void }) {
  return (
    <Dialog title="Scoring guide" close={close}>
      <div className="formContents guide">
        <p>
          For each area, add the exposure score (0–2) to the gap in safeguards
          (0–2). Options run from 0 to 2, top to bottom. Unknown safeguards
          count as a gap of 2.
        </p>
        <div>
          <b>0–1 · Low</b>
          <p>Monitor changes to the system.</p>
        </div>
        <div>
          <b>2 · Medium</b>
          <p>Assign a mitigation and review it before scaling.</p>
        </div>
        <div>
          <b>3–4 · High</b>
          <p>Pause expansion and escalate to the owner.</p>
        </div>
        <p>
          <strong>The highest area sets the overall risk.</strong> A system with
          sensitive data (2) and an untested retention policy (1) scores 3 for
          privacy, even if the other areas score zero.
        </p>
        <p>
          Only complete reviews count. During reassessment the last submitted
          rating stays visible. Recording evidence closes an action. A fresh
          assessment is needed to change the rating.
        </p>
        <p className="callout">
          <Info size={19} />
          This is a screening tool. The scoring rules are specific to Fairfold and
          do not certify compliance.
        </p>
        <details>
          <summary>
            Reference material <ChevronDown size={16} />
          </summary>
          <p>
            The four areas draw on the{" "}
            <a
              href="https://airc.nist.gov/airmf-resources/airmf/3-sec-characteristics/"
              target="_blank"
              rel="noreferrer"
            >
              NIST AI RMF trustworthiness characteristics
            </a>
            . For risk treatment, see the{" "}
            <a
              href="https://airc.nist.gov/airmf-resources/playbook/manage/"
              target="_blank"
              rel="noreferrer"
            >
              Manage playbook
            </a>
            .
          </p>
        </details>
      </div>
    </Dialog>
  );
}
