import { ChevronRight } from "lucide-react";
import { summary, type System } from "@/lib/governance/model";
import { countAnswers } from "@/lib/governance/risk";
import { date, SystemIcon, RiskTag } from "./ui";

export function ReviewQueue({
  systems,
  open,
}: {
  systems: System[];
  open: (s: System, mode?: "review") => void;
}) {
  const waiting = systems.filter((s) => !!s.draft || !s.reviews.length);
  const done = systems.filter((s) => summary(s).status === "Completed");
  return (
    <div className="queue">
      <section className="card list">
        <div className="toolbar">
          <h2>
            Needs assessment<span className="counter">{waiting.length}</span>
          </h2>
        </div>
        {waiting.map((s) => {
          const answered = s.draft ? countAnswers(s.draft.answers) : 0;
          return (
            <button
              className="listRow"
              key={s.id}
              onClick={() => open(s, "review")}
            >
              <SystemIcon type={s.type} />
              <span>
                <b>{s.name}</b>
                <small>
                  {s.owner} · {answered} of 8 answered
                </small>
              </span>
              <span className="miniProgress">
                {Array.from({ length: 8 }, (_, i) => (
                  <i key={i} className={i < answered ? "on" : ""} />
                ))}
              </span>
              <span className="link">{s.draft ? "Resume" : "Start"}</span>
              <ChevronRight size={16} />
            </button>
          );
        })}
        {!waiting.length && (
          <div className="empty">Every system has a completed assessment.</div>
        )}
      </section>
      <section className="card list">
        <div className="toolbar">
          <h2>
            Completed reviews<span className="counter">{done.length}</span>
          </h2>
        </div>
        {done.map((s) => (
          <button className="listRow" key={s.id} onClick={() => open(s)}>
            <SystemIcon type={s.type} />
            <span>
              <b>{s.name}</b>
              <small>
                {s.owner} · {date(s.reviews[0].submitted)}
              </small>
            </span>
            <RiskTag risk={summary(s).risk} />
            <ChevronRight size={16} />
          </button>
        ))}
        {!done.length && (
          <div className="empty">
            Submit an assessment to see the results here.
          </div>
        )}
      </section>
    </div>
  );
}
