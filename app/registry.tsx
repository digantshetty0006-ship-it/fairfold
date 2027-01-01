import type { Ask } from "./mira";
import { useRef, useState, useEffect } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronsUpDown,
  ChevronLeft,
  ChevronRight,
  Ellipsis,
  Search,
  ListFilter,
  X,
  SearchX,
} from "lucide-react";
import { summary, type System } from "@/lib/governance/model";
import {
  Avatar,
  date,
  RiskTag,
  StatusLabel,
  SystemIcon,
  exportCSV,
} from "./ui";

export type Filter = { risk: string; status: string; search: string };
export const blank = { risk: "", status: "", search: "" };
export function matches(s: System, f: Filter) {
  const { risk, status } = summary(s);
  return (
    (!f.risk || f.risk === risk) &&
    (!f.status || f.status === status) &&
    [s.name, s.model, s.type, s.owner, s.stage].some((t) =>
      t.toLowerCase().includes(f.search.toLowerCase().trim()),
    )
  );
}
type Props = {
  ask: Ask;
  systems: System[];
  filter: Filter;
  setFilter: (next: Filter) => void;
  open: (s: System, action?: "edit" | "review") => void;
};
type Sort = "name" | "owner" | "risk" | "status" | "updated";
const columns = [
  ["name", "System name"],
  ["owner", "Owner"],
  ["risk", "Risk level"],
  ["status", "Assessment status"],
  ["updated", "Last updated"],
] as const;
const riskOrder = { High: 3, Medium: 2, Low: 1, Unassessed: 0 };
function sortKey(s: System, key: Sort) {
  if (key === "risk") return riskOrder[summary(s).risk];
  if (key === "status") return summary(s).status;
  return typeof s[key] === "string" ? (s[key] as string).toLowerCase() : s[key];
}
export function Registry({ systems, filter, setFilter, open, ask }: Props) {
  const [menu, setMenu] = useState("");
  const [sort, setSort] = useState<Sort>("updated");
  const [direction, setDir] = useState(-1);
  const [page, setPage] = useState(0);
  const search = useRef<HTMLInputElement>(null);
  const size = 6;
  const rows = systems
    .filter((s) => matches(s, filter))
    .sort((a, b) => {
      const x = sortKey(a, sort),
        y = sortKey(b, sort);
      return direction * (x > y ? 1 : x < y ? -1 : 0);
    });
  const last = Math.max(0, Math.ceil(rows.length / size) - 1);
  const current = Math.min(last, page);
  const start = current * size;
  const activeFilters = Number(!!filter.risk) + Number(!!filter.status);
  useEffect(() => {
    setPage(0);
  }, [filter, systems]);
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest(".popoverWrap")) setMenu("");
    };
    const keys = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu("");
      if (
        e.key === "/" &&
        !document.querySelector("dialog[open]") &&
        !document.activeElement?.matches(
          "textarea,input,select,[contenteditable=true]",
        )
      ) {
        e.preventDefault();
        search.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", keys);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", keys);
    };
  }, []);
  const set = (f: Partial<Filter>) => setFilter({ ...filter, ...f });
  return (
    <section className="card register">
      <div className="toolbar">
        <h2>
          AI systems<span className="counter">{rows.length}</span>
        </h2>
        <div className="tools">
          <label className="search">
            <Search size={17} />
            <input
              ref={search}
              aria-label="Search systems"
              placeholder="Search systems…"
              value={filter.search}
              onChange={(e) => set({ search: e.target.value })}
            />
            {filter.search ? (
              <button
                aria-label="Clear search"
                onClick={() => set({ search: "" })}
              >
                <X size={15} />
              </button>
            ) : (
              <kbd>/</kbd>
            )}
          </label>
          <div className="popoverWrap">
            <button
              className={"btn compact " + (activeFilters ? "active" : "")}
              onClick={() => setMenu(menu === "filter" ? "" : "filter")}
              aria-expanded={menu === "filter"}
            >
              <ListFilter size={17} />
              Filter{activeFilters ? " (" + activeFilters + ")" : ""}
            </button>
            {menu === "filter" && (
              <div className="popover filters">
                <div className="spread">
                  <b>Filter systems</b>
                  <button className="link" onClick={() => setFilter(blank)}>
                    Reset
                  </button>
                </div>
                <label>
                  Risk level
                  <select
                    value={filter.risk}
                    onChange={(e) => set({ risk: e.target.value })}
                  >
                    <option value="">All levels</option>
                    {["High", "Medium", "Low", "Unassessed"].map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Assessment status
                  <select
                    value={filter.status}
                    onChange={(e) => set({ status: e.target.value })}
                  >
                    <option value="">All statuses</option>
                    {["Completed", "In progress", "Pending"].map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </label>
                <button className="btn primary" onClick={() => setMenu("")}>
                  Show {rows.length} {rows.length === 1 ? "system" : "systems"}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      {!!activeFilters && (
        <div className="chips">
          {(["risk", "status"] as const).map(
            (k) =>
              filter[k] && (
                <button key={k} onClick={() => set({ [k]: "" })}>
                  {filter[k]}
                  <X size={14} />
                </button>
              ),
          )}
        </div>
      )}
      <table>
        <thead>
          <tr>
            {columns.map(([k, label]) => {
              const Icon =
                sort === k
                  ? direction === 1
                    ? ArrowUp
                    : ArrowDown
                  : ChevronsUpDown;
              return (
                <th
                  key={k}
                  className={k + "Head"}
                  aria-sort={
                    sort === k
                      ? direction === 1
                        ? "ascending"
                        : "descending"
                      : "none"
                  }
                >
                  <button
                    onClick={() => {
                      setSort(k);
                      setDir(
                        k === sort
                          ? -direction
                          : k === "risk" || k === "updated"
                            ? -1
                            : 1,
                      );
                      setPage(0);
                    }}
                  >
                    {label}
                    <Icon size={14} />
                  </button>
                </th>
              );
            })}
            <th className="more">
              <span className="sr">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.slice(start, start + size).map((s, i) => {
            const { risk, status, review } = summary(s);
            const verb = s.draft
              ? "Resume assessment"
              : review
                ? "Reassess"
                : "Start assessment";
            return (
              <tr key={s.id} onClick={() => open(s)}>
                <td className="name">
                  <button
                    className="systemName"
                    onClick={(e) => {
                      e.stopPropagation();
                      open(s);
                    }}
                  >
                    <SystemIcon type={s.type} />
                    <span>
                      <b>{s.name}</b>
                      <small>{s.model}</small>
                    </span>
                  </button>
                </td>
                <td className="owner">
                  <span className="who">
                    <Avatar name={s.owner} />
                    {s.owner}
                  </span>
                </td>
                <td className="riskColumn">
                  <RiskTag risk={risk} />
                </td>
                <td className="statusColumn">
                  <StatusLabel value={status} />
                </td>
                <td className="updated">{date(s.updated)}</td>
                <td className="more" onClick={(e) => e.stopPropagation()}>
                  <div className="popoverWrap">
                    <button
                      className="iconbutton"
                      aria-label={"Options for " + s.name}
                      aria-expanded={menu === s.id}
                      onClick={() => setMenu(menu === s.id ? "" : s.id)}
                    >
                      <Ellipsis size={19} />
                    </button>
                    {menu === s.id && (
                      <div
                        className={"popover actions " + (i >= 3 ? "up" : "")}
                        onClick={() => setMenu("")}
                      >
                        <button onClick={() => open(s)}>View details</button>
                        <button onClick={() => open(s, "review")}>
                          {verb}
                        </button>
                        <button
                          onClick={() =>
                            ask("Explain the review for " + s.name, s.id)
                          }
                        >
                          Ask Mira
                        </button>
                        <button onClick={() => open(s, "edit")}>
                          Edit system
                        </button>
                        <button onClick={() => exportCSV([s])}>
                          Export CSV
                        </button>
                      </div>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!rows.length ? (
        <div className="empty">
          <SearchX />
          No matching systems
          <button className="link" onClick={() => setFilter(blank)}>
            Clear search and filters
          </button>
        </div>
      ) : (
        <footer className="spread">
          <span>
            Showing {start + 1}–{Math.min(start + size, rows.length)} of{" "}
            {rows.length} systems
          </span>
          <div className="pages">
            <button
              aria-label="Previous page"
              disabled={!current}
              onClick={() => setPage(current - 1)}
            >
              <ChevronLeft size={16} />
            </button>
            {Array.from(
              { length: last + 1 },
              (_, i) =>
                Math.abs(i - current) <= 1 && (
                  <button
                    key={i}
                    aria-current={current === i ? "page" : undefined}
                    onClick={() => setPage(i)}
                  >
                    {i + 1}
                  </button>
                ),
            )}
            <button
              aria-label="Next page"
              disabled={current === last}
              onClick={() => setPage(current + 1)}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </footer>
      )}
    </section>
  );
}
