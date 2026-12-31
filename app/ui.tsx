import { useEffect, useRef, type ReactNode } from "react";
import {
  AudioLines,
  BotMessageSquare,
  ChartNoAxesCombined,
  CheckCircle2,
  CircleDashed,
  CircleDotDashed,
  FileScan,
  FileText,
  ListFilter,
  ScanSearch,
  ShieldCheck,
  UserRoundSearch,
  X,
} from "lucide-react";
import type { Details, Status, System } from "@/lib/governance/model";
import { summary } from "@/lib/governance/model";
import type { Risk } from "@/lib/governance/risk";

const icons = {
  Assistant: BotMessageSquare,
  Screening: UserRoundSearch,
  Analysis: FileScan,
  Generation: FileText,
  Prediction: ChartNoAxesCombined,
  Detection: ShieldCheck,
  Classification: ListFilter,
  Search: ScanSearch,
};
export function SystemIcon({ type }: Pick<Details, "type">) {
  const Icon = icons[type] ?? AudioLines;
  return (
    <span className={"tile " + type}>
      <Icon size={20} />
    </span>
  );
}
export function RiskTag({ risk }: { risk: Risk | "Unassessed" }) {
  if (risk === "Unassessed")
    return <span className="muted unassessed">Unassessed</span>;
  return (
    <span className={"risk " + risk}>
      <span className="bars" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      {risk}
    </span>
  );
}
export function StatusLabel({ value }: { value: Status }) {
  const Icon =
    value === "Completed"
      ? CheckCircle2
      : value === "Pending"
        ? CircleDashed
        : CircleDotDashed;
  return (
    <span className={"status " + value.split(" ")[0]}>
      <Icon size={16} />
      {value}
    </span>
  );
}
export function Avatar({ name }: { name: string }) {
  const n = name.split(/\s+/);
  return (
    <span
      aria-hidden="true"
      className={"avatar av" + ((name.charCodeAt(0) + name.length) % 6)}
    >
      {(n[0][0] + (n.length > 1 ? n[n.length - 1][0] : "")).toUpperCase()}
    </span>
  );
}
export function date(at: number, full = false) {
  return new Date(at).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    ...(full ? { hour: "numeric", minute: "2-digit" } : {}),
  });
}
export function Dialog({
  title,
  children,
  close,
  wide = false,
  busy = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  wide?: boolean;
  busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      el.close();
      document.body.style.overflow = prev;
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={wide ? "wide" : ""}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      onClick={(e) => {
        if (e.target === ref.current && !busy) close();
      }}
    >
      <div className="dialogBody">
        <div className="dialogTitle">
          <h2>{title}</h2>
          <button
            type="button"
            className="iconbutton"
            aria-label="Close"
            disabled={busy}
            onClick={close}
          >
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

function cell(value: string) {
  // Treat spreadsheet formulas as text, including those preceded by whitespace.
  const text = /^[\s]*[=+@-]/.test(value) ? "'" + value : value;
  return '"' + text.replaceAll('"', '""') + '"';
}
export function exportCSV(systems: System[]) {
  const rows = [
    [
      "System",
      "Model",
      "Type",
      "Owner",
      "Stage",
      "Purpose",
      "Risk",
      "Assessment",
      "Bias /4",
      "Privacy /4",
      "Transparency /4",
      "Security /4",
      "Open mitigations",
      "Updated (UTC)",
    ],
  ];
  for (const s of systems) {
    const { report, risk, status, open } = summary(s);
    rows.push([
      s.name,
      s.model,
      s.type,
      s.owner,
      s.stage,
      s.purpose,
      risk,
      status,
      ...(report?.breakdown.map((a) => String(a.score)) ?? ["", "", "", ""]),
      open.map((a) => a.domain).join(", "),
      new Date(s.updated).toISOString(),
    ]);
  }
  const blob = new Blob(
    ["\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n")],
    { type: "text/csv;charset=utf-8" },
  );
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download =
    "fairfold-register-" + new Date().toISOString().slice(0, 10) + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
