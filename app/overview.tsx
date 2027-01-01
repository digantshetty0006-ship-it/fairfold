import { useState } from "react";
import { Info, TrendingUp, Boxes, ClipboardCheck } from "lucide-react";
import { summary, type System } from "@/lib/governance/model";

function RegistrationChart({ systems }: { systems: System[] }) {
  const [cursor, setCursor] = useState<number | null>(null);
  const days = 86400000;
  const now = Date.now();
  const values = Array.from(
    { length: 13 },
    (_, i) =>
      systems.filter((s) => s.created <= now - (12 - i) * 7 * days).length,
  );
  const y = (i: number) => 65 - (54 * values[i]) / Math.max(1, systems.length);
  const x = (i: number) => i * 24 + 5;
  const path = values.reduce(
    (acc, _, i) =>
      i
        ? acc +
          " C" +
          (x(i) - 12) +
          "," +
          y(i - 1) +
          " " +
          (x(i) - 13) +
          "," +
          y(i) +
          " " +
          x(i) +
          "," +
          y(i)
        : "M5," + y(0),
    "",
  );
  return (
    <div
      className="trend"
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        setCursor(
          Math.max(
            0,
            Math.min(
              12,
              Math.round(((e.clientX - rect.left) * 12) / rect.width),
            ),
          ),
        );
      }}
      onPointerLeave={() => setCursor(null)}
    >
      <svg
        viewBox="0 0 300 75"
        preserveAspectRatio="none"
        role="img"
        aria-label={
          "Cumulative weekly registrations over 12 weeks: " + values.join(", ")
        }
      >
        <defs>
          <linearGradient id="area" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#8e65ff" stopOpacity=".38" />
            <stop offset="100%" stopColor="#956dff" stopOpacity=".035" />
          </linearGradient>
        </defs>
        {[12, 34, 56].map((n) => (
          <path
            key={n}
            stroke="#eae5f7"
            strokeDasharray="3 4"
            strokeWidth="1"
            d={"M5 " + n + "h290"}
          />
        ))}
        <path fill="url(#area)" d={path + " V75 H5 Z"} />
        <path
          fill="none"
          stroke="#7753ea"
          strokeWidth="2.4"
          vectorEffect="non-scaling-stroke"
          d={path}
        />
        {cursor === null && (
          <circle
            cx={x(12)}
            cy={y(12)}
            r="4"
            fill="#7348e5"
            stroke="white"
            strokeWidth="2"
          />
        )}
        {cursor !== null && (
          <>
            <path
              d={"M" + x(cursor) + "," + y(cursor) + " V75"}
              stroke="#7044db"
              strokeDasharray="3 3"
            />
            <circle cx={x(cursor)} cy={y(cursor)} r="3" fill="#633ad8" />
          </>
        )}
      </svg>
      {cursor !== null && (
        <span
          className="tooltip"
          style={{
            left: Math.min(80, Math.max(20, (cursor / 12) * 100)) + "%",
          }}
        >
          {12 - cursor === 0 ? "Today" : 12 - cursor + "w ago"} ·{" "}
          {values[cursor]}
        </span>
      )}
    </div>
  );
}
const labels = ["High", "Medium", "Low", "Unassessed"] as const;
const colours = ["#f26460", "#ffb342", "#27b68d", "#dcdfe8"];

export function Overview({
  systems,
  filter,
  guide,
}: {
  systems: System[];
  filter: (risk: string, status: string) => void;
  guide: () => void;
}) {
  const [active, setActive] = useState<number | null>(null);
  const data = systems.map(summary);
  const total = systems.length;
  const added = systems.filter(
    (s) => s.created >= Date.now() - 30 * 86400000,
  ).length;
  const counts = labels.map((l) => data.filter((d) => d.risk === l).length);
  const done = data.filter((s) => s.status === "Completed").length;
  const ongoing = data.filter((s) => s.status === "In progress").length;
  const progress = Math.round((100 * done) / Math.max(total, 1));
  return (
    <div className="metrics">
      <section className="card metric registrations">
        <h3>
          Total AI systems <Boxes size={18} />
        </h3>
        <strong className="big">{total}</strong>
        <div className="caption">
          <span className="added">
            <TrendingUp size={15} />+{added}
          </span>{" "}
          in the last 30 days
        </div>
        <RegistrationChart systems={systems} />
      </section>
      <section className="card metric distribution">
        <h3>
          Risk distribution{" "}
          <button
            className="hint"
            aria-label="How risk is calculated"
            onClick={guide}
          >
            <Info size={15} />
          </button>
        </h3>
        <div className="distribution-body">
          <div className="ring">
            <svg
              viewBox="0 0 120 120"
              role="img"
              aria-label="Systems by highest risk"
            >
              {counts.map((n, i) => {
                const len = (n * 100) / total;
                const offset =
                  (counts.slice(0, i).reduce((a, b) => a + b, 0) * 100) / total;
                const gap = len === 100 ? 0 : Math.min(1.15, len * 0.25);
                return (
                  n > 0 && (
                    <circle
                      key={i}
                      fill="none"
                      cx="60"
                      cy="60"
                      r="50"
                      pathLength="100"
                      transform="rotate(-90 60 60)"
                      stroke={colours[i]}
                      style={{
                        cursor: "pointer",
                        transition: "stroke-width .18s,opacity .18s",
                        opacity: active === null || active === i ? 1 : 0.36,
                      }}
                      onMouseEnter={() => setActive(i)}
                      onMouseLeave={() => setActive(null)}
                      onClick={() => filter(labels[i], "")}
                      strokeWidth={active === i ? "19" : "15"}
                      strokeDasharray={len - gap + " " + (100 - len + gap)}
                      strokeDashoffset={-offset - gap / 2}
                    />
                  )
                );
              })}
            </svg>
            <div>
              <b>{active !== null ? counts[active] : total}</b>
              <span>
                {active === null
                  ? "Systems"
                  : Math.round((100 * counts[active]) / total) + "%"}
              </span>
            </div>
          </div>
          <div className="legend">
            {labels.map((label, i) => (
              <button
                key={label}
                onMouseEnter={() => setActive(i)}
                onMouseLeave={() => setActive(null)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                onClick={() => filter(label, "")}
              >
                <i style={{ background: colours[i] }} />
                {label}
                <b>{counts[i]}</b>
              </button>
            ))}
          </div>
        </div>
      </section>
      <section className="card metric coverage">
        <h3>
          Assessment coverage <ClipboardCheck size={18} />
        </h3>
        <div className="coverageNumber">
          <strong className="big">{progress}%</strong>
          <span>
            {done} of {total} completed
          </span>
        </div>
        <button
          className="segments"
          aria-label={
            "Filter completed assessments, " + progress + "% completed"
          }
          onClick={() => filter("", "Completed")}
          title="Show completed reviews"
        >
          {Array.from({ length: 36 }, (_, i) => (
            <i
              className={i < Math.round((36 * done) / total) ? "filled" : ""}
              key={i}
            />
          ))}
        </button>
        <div className="coverageFoot">
          <button onClick={() => filter("", "In progress")}>
            <i />
            {ongoing} in progress
          </button>
          <button onClick={() => filter("", "Pending")}>
            <i />
            {total - done - ongoing} pending
          </button>
        </div>
      </section>
    </div>
  );
}
