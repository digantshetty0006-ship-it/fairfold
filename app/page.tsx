"use client";
import { useEffect, useState } from "react";
import {
  Bell,
  BookOpen,
  Boxes,
  Building2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Download,
  History,
  LayoutDashboard,
  Menu,
  PanelLeft,
  Plus,
  ShieldCheck,
  X,
  CircleHelp,
  Check,
  CircleDashed,
} from "lucide-react";
import {
  summary,
  type System,
  type Details,
  type Change,
} from "@/lib/governance/model";
import { rubric } from "@/lib/governance/risk";
import { addSystem, listSystems, updateSystem } from "./client";
import { date, Dialog, exportCSV, RiskTag, SystemIcon } from "./ui";
import { Overview } from "./overview";
import { blank, Registry, matches } from "./registry";
import { Assessment, Guide, Registration } from "./forms";
import { ReviewQueue } from "./queue";
import { Mira, MiraMark, MiraStrip, type Ask } from "./mira";
import { Report } from "./report";

const pages = [
  { title: "Dashboard", icon: LayoutDashboard, heading: "Governance overview" },
  { title: "AI systems", icon: Boxes, heading: "System register" },
  { title: "Assessments", icon: ClipboardCheck, heading: "Risk assessments" },
  { title: "Mitigations", icon: ShieldCheck, heading: "Mitigations" },
  { title: "Activity log", icon: History, heading: "Activity log" },
] as const;
type Modal =
  | "register"
  | "edit"
  | "details"
  | "review"
  | "guide"
  | "workspace"
  | "inbox"
  | null;

function Landscape() {
  return (
    <svg
      className="landscape"
      viewBox="0 0 240 205"
      fill="none"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="ink" x2="0" y2="1">
          <stop stopColor="#8660f9" stopOpacity=".54" />
          <stop offset="1" stopColor="#9169f3" stopOpacity=".04" />
        </linearGradient>
      </defs>
      {Array.from({ length: 41 }, (_, i) => (
        <path
          key={i}
          stroke="url(#ink)"
          strokeWidth=".85"
          d={`M-12 ${72 + i * 3.1} C45 ${77 + i * 2.8},64 ${159 - i * 0.32},130 ${91 + i * 1.82} S205 ${18 + i * 3.2},260 ${41 + i * 3.7}`}
        />
      ))}
      {Array.from({ length: 26 }, (_, i) => (
        <path
          key={i}
          stroke="url(#ink)"
          strokeWidth=".7"
          opacity=".65"
          d={`M-15 ${125 + i * 3.6} Q38 ${51 + i * 2.3} 108 ${105 + i * 2.4} T260 ${68 + i * 4.3}`}
        />
      ))}
    </svg>
  );
}
export default function Dashboard() {
  const [systems, setSystems] = useState<System[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [screen, setScreen] = useState(0);
  const [filter, setFilter] = useState(blank);
  const [selected, setSelected] = useState("");
  const [modal, setModal] = useState<Modal>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [chat, setChat] = useState<{ q?: string; id?: string } | null>(null);
  const ask: Ask = (q, id) => {
    setMobile(false);
    setModal(null);
    setChat({ q, id });
  };
  const [closed, setClosed] = useState(false);
  const system = systems.find((s) => s.id === selected);
  const page = pages[screen];
  const items = systems.flatMap(
    (s) =>
      summary(s).report?.actions.map((a) => ({
        ...a,
        s,
        proof: s.reviews[0].evidence[a.domain],
      })) ?? [],
  );
  const tasks = items.filter((a) => !a.proof);
  const alerts = systems.filter(
    (s) =>
      s.draft ||
      !s.reviews.length ||
      (summary(s).risk === "High" && summary(s).open.length),
  );
  const list = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      setSystems(await listSystems());
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void list();
  }, []);

  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobile(false);
      if (
        e.key.toLowerCase() === "k" &&
        (e.metaKey || e.ctrlKey) &&
        !loading &&
        !loadError &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        setMobile(false);
        setChat((current) => (current ? null : {}));
      }
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [loading, loadError]);
  function show(m: Modal) {
    setError("");
    setMobile(false);
    setChat(null);
    setModal(m);
  }
  function open(s: System, m: "details" | "review" | "edit" = "details") {
    setSelected(s.id);
    show(m);
  }
  function go(i: number) {
    setChat(null);
    setScreen(i);
    setMobile(false);
    setFilter(blank);
    setClosed(false);
    window.scrollTo(0, 0);
  }
  async function persist(save: () => Promise<System>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const saved = await save();
      setSystems((all) => [saved, ...all.filter((s) => s.id !== saved.id)]);
      setFilter(blank);
      open(saved);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save. Please retry.",
      );
    } finally {
      setBusy(false);
    }
  }
  const change = (c: Change) => persist(() => updateSystem(system!, c));
  const register = (d: Details) =>
    modal === "edit"
      ? change({ kind: "edit", fields: d })
      : persist(() => addSystem(d));
  const shared = { busy, error, close: () => show(null) };
  const nav = (i: number) => {
    const p = pages[i];
    return (
      <button
        key={i}
        className="navitem"
        aria-current={i === screen ? "page" : undefined}
        title={p.title}
        onClick={() => go(i)}
      >
        <p.icon size={19} />
        <span>{p.title}</span>
        {i === 3 && tasks.length > 0 && <small>{tasks.length}</small>}
      </button>
    );
  };
  return (
    <div
      className={
        "shell" +
        (collapsed ? " collapsed" : "") +
        (mobile ? " mobileOpen" : "")
      }
    >
      {mobile && (
        <button
          className="scrim"
          aria-label="Dismiss navigation"
          onClick={() => setMobile(false)}
        />
      )}
      <aside>
        <div className="brand">
          <button onClick={() => go(0)} aria-label="Fairfold dashboard">
            <img src="/favicon.svg" alt="" width="35" height="35" />
            <span>Fairfold</span>
          </button>
          <button
            aria-label="Close menu"
            className="iconbutton mobileOnly"
            onClick={() => setMobile(false)}
          >
            <X />
          </button>
        </div>
        <nav aria-label="Main menu">
          <div className="navLabel">Workspace</div>
          {[0, 1, 2, 3].map(nav)}
          <div className="navLabel second">Resources</div>
          {nav(4)}
          <button
            className="navitem mira-nav"
            title="Ask Mira"
            onClick={() => ask()}
            disabled={loading || loadError}
          >
            <MiraMark size={21} />
            <span>Ask Mira</span>
          </button>
          <button
            className="navitem"
            title="Scoring guide"
            onClick={() => show("guide")}
          >
            <BookOpen size={19} />
            <span>Scoring guide</span>
          </button>
        </nav>
        <Landscape />
        <button
          className="profile"
          title="Demo workspace"
          onClick={() => show("workspace")}
        >
          <span className="avatar">DS</span>
          <span>
            <b>Digant Shetty</b>
            <small>Workspace admin</small>
          </span>
          <ChevronDown size={16} />
        </button>
      </aside>
      <main>
        <header>
          <div className="breadcrumb">
            <button
              className="iconbutton desktopOnly"
              aria-label="Toggle sidebar"
              onClick={() => setCollapsed(!collapsed)}
            >
              <PanelLeft size={18} />
            </button>
            <button
              className="iconbutton mobileOnly"
              aria-label="Open menu"
              onClick={() => {
                setChat(null);
                setMobile(true);
              }}
            >
              <Menu size={20} />
            </button>
            <span className="divider" />
            <button className="muted" onClick={() => show("workspace")}>
              Workspace
            </button>
            <ChevronRight size={15} />
            <button className="mobileBrand" onClick={() => go(0)}>
              <img alt="" src="/favicon.svg" width="24" height="24" />
              Fairfold
            </button>
            <b>{page.title}</b>
          </div>
          <div className="headerRight">
            <button onClick={() => show("workspace")} className="demo">
              <Building2 size={16} />
              Demo workspace
            </button>
            <span className="divider" />
            {screen !== 0 && (
              <button
                className="topAsk"
                title="Ask Mira"
                aria-label="Ask Mira"
                disabled={loading || loadError}
                onClick={() => ask()}
              >
                <MiraMark size={23} />
                <span>Ask Mira</span>
              </button>
            )}
            <button
              aria-label="Scoring help"
              className="iconbutton"
              onClick={() => show("guide")}
            >
              <CircleHelp size={19} />
            </button>
            <button
              aria-label="Items needing attention"
              className="iconbutton bell"
              onClick={() => show("inbox")}
            >
              <Bell size={19} />
              {alerts.length > 0 && <i />}
            </button>
          </div>
        </header>
        <div className="content">
          <div className="pageTitle">
            <h1>{page.heading}</h1>
            {screen < 3 && (
              <div className="tools">
                <button
                  className="btn"
                  disabled={!systems.some((s) => matches(s, filter))}
                  onClick={() =>
                    exportCSV(systems.filter((s) => matches(s, filter)))
                  }
                >
                  <Download size={17} />
                  Export<span className="csv"> CSV</span>
                </button>
                <button
                  className="btn primary"
                  disabled={loading || loadError}
                  onClick={() => show("register")}
                >
                  <Plus size={18} />
                  Register system
                </button>
              </div>
            )}
          </div>
          {loadError ? (
            <div className="card empty" role="alert">
              The register couldn’t load. Check your connection and allow site
              storage.
              <button className="btn" onClick={list}>
                Retry
              </button>
            </div>
          ) : loading ? (
            <div aria-live="polite" className="skeleton">
              <span className="sr">Loading systems…</span>
              <div />
              <div />
              <div />
              <div />
            </div>
          ) : (
            <>
              {screen === 0 && (
                <Overview
                  systems={systems}
                  filter={(risk, status) =>
                    setFilter({ ...blank, risk, status })
                  }
                  guide={() => show("guide")}
                />
              )}
              {screen === 0 && <MiraStrip ask={ask} systems={systems} />}
              {screen === 2 && <ReviewQueue systems={systems} open={open} />}
              {screen < 2 && (
                <Registry
                  key={screen}
                  systems={systems}
                  filter={filter}
                  setFilter={setFilter}
                  open={open}
                  ask={ask}
                />
              )}
              {screen === 3 && (
                <section className="card list">
                  <div className="toolbar">
                    <h2>
                      {closed ? "Evidence recorded" : "Open actions"}
                      <span className="counter">
                        {closed ? items.length - tasks.length : tasks.length}
                      </span>
                    </h2>
                    <button
                      className="btn compact"
                      onClick={() => setClosed(!closed)}
                    >
                      {closed ? "Show open" : "Show resolved"}
                    </button>
                  </div>
                  {items
                    .filter((a) => !!a.proof === closed)
                    .sort((a, b) => b.score - a.score)
                    .map(({ s, domain, risk, proof }) => (
                      <button
                        key={s.id + domain}
                        className="listRow"
                        onClick={() => open(s)}
                      >
                        <SystemIcon type={s.type} />
                        <span>
                          <b>{rubric[domain].action}</b>
                          <small>
                            {s.name} · {domain} · {s.owner}
                          </small>
                        </span>
                        {proof ? <Check size={18} /> : <RiskTag risk={risk} />}
                        <ChevronRight size={16} />
                      </button>
                    ))}
                  {!(closed ? items.length - tasks.length : tasks.length) && (
                    <p className="empty">
                      {closed
                        ? "No evidence recorded yet."
                        : "All caught up. No open mitigations."}
                    </p>
                  )}
                </section>
              )}
              {screen === 4 && (
                <section className="card list">
                  {systems
                    .flatMap((s) => s.events.map((e) => ({ ...e, s })))
                    .sort((a, b) => b.at - a.at)
                    .map(({ s, at, text }, i) => (
                      <button
                        key={i}
                        className="listRow"
                        onClick={() => open(s)}
                      >
                        <SystemIcon type={s.type} />
                        <span>
                          <b>{text}</b>
                          <small>{s.name}</small>
                        </span>
                        <small>{date(at, true)}</small>
                        <ChevronRight size={16} />
                      </button>
                    ))}
                </section>
              )}
            </>
          )}
        </div>
      </main>
      <Mira
        request={chat}
        screen={screen}
        systems={systems}
        close={() => setChat(null)}
        open={(s) => open(s)}
        visit={(v) => {
          if (v === "register" || v === "guide") show(v);
          else go({ overview: 1, activity: 4, queue: 2, mitigations: 3 }[v]);
        }}
      />
      {(modal === "register" || modal === "edit") && (
        <Registration
          {...shared}
          system={modal === "edit" ? system : undefined}
          save={register}
        />
      )}
      {modal === "review" && system && (
        <Assessment {...shared} system={system} save={change} />
      )}
      {modal === "details" && system && (
        <Report
          {...shared}
          system={system}
          ask={ask}
          edit={() => show("edit")}
          assess={() => show("review")}
          save={change}
        />
      )}
      {modal === "guide" && <Guide close={shared.close} />}
      {modal === "workspace" && (
        <Dialog title="Demo workspace" close={shared.close}>
          <div className="formContents">
            <p>
              This workspace starts with 12 fictional AI systems. You’re
              exploring the admin view. Register an example, run its assessment
              and record evidence against a recommendation.
            </p>
            <p>
              Changes are saved to the database for this browser. Clearing site
              data disconnects this workspace. Use sample data only.
            </p>
            <button className="btn" onClick={() => show("guide")}>
              <BookOpen size={17} />
              Read scoring guide
            </button>
          </div>
        </Dialog>
      )}
      {modal === "inbox" && (
        <Dialog title="Needs attention" close={shared.close}>
          {alerts.map((s) => (
            <button className="listRow" key={s.id} onClick={() => open(s)}>
              <SystemIcon type={s.type} />
              <span>
                <b>{s.name}</b>
                <small>
                  {s.draft
                    ? "Resume assessment"
                    : !s.reviews.length
                      ? "Start assessment"
                      : "High risk · review open actions"}
                </small>
              </span>
              <ChevronRight size={16} />
            </button>
          ))}
          {!alerts.length && (
            <p className="empty">
              <CircleDashed />
              No pending reviews or open high-risk systems.
            </p>
          )}
        </Dialog>
      )}
    </div>
  );
}
