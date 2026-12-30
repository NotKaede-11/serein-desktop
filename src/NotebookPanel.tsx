import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { connections, title, dateKey } from "./knowledge";
import type { Knowledge, NoteEntry, Task, VaultPort } from "./platform/vault";
export type Panel = "Tasks" | "Calendar" | "Backlinks";
export default function NotebookPanel(p: {
  mode: Panel;
  close: () => void;
  active: string;
  data: Knowledge;
  notes: NoteEntry[];
  edges: ReturnType<typeof connections>;
  port: VaultPort;
  root: string;
  folder: string;
  open: (path: string) => void;
  daily: (date: string) => void;
  toggle: (path: string, task: Task, rev: string) => Promise<void>;
  link: (name: string) => void;
}) {
  const [filter, setFilter] = useState("Open"),
    [month, setMonth] = useState(() => new Date()),
    [busy, setBusy] = useState(false),
    [mentions, setMentions] = useState<string[]>([]);
  const today = dateKey(),
    year = month.getFullYear(),
    m = month.getMonth(),
    days = new Date(year, m + 1, 0).getDate();
  const incoming = p.edges.filter((e) => e.to === p.active);
  const outgoing = p.edges.filter((e) => e.from === p.active);
  const paths = new Set(p.notes.map((n) => n.relativePath));
  useEffect(() => {
    if (p.mode !== "Backlinks" || !p.active) return;
    let live = true;
    void p.port
      .search(p.root, title(p.active), 100)
      .then((rows) => {
        if (live)
          setMentions(
            rows
              .filter(
                (r) =>
                  r.relativePath !== p.active &&
                  r.snippet
                    .map((s) => s.text)
                    .join("")
                    .toLowerCase()
                    .includes(title(p.active).toLowerCase()),
              )
              .map((r) => r.relativePath),
          );
      })
      .catch(() => {
        if (live) setMentions([]);
      });
    return () => {
      live = false;
    };
  }, [p.active, p.data, p.port, p.root, p.mode]);
  const tasks = Object.entries(p.data)
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([path, meta]) =>
      meta.tasks.map((t) => ({
        path,
        ...t,
        done: /^\s*[-+*] \[[xX]\]/.test(t.source),
        revision: meta.revision,
      })),
    )
    .filter(
      (t) =>
        filter === "By file" ||
        (filter === "Completed"
          ? t.done
          : !t.done &&
            (filter !== "Today" ||
              t.source.includes(today) ||
              t.path === p.folder + "/" + today + ".md")),
    );
  function row(path: string) {
    return (
      <button
        className="note-link"
        key={path}
        title={path}
        onClick={() => p.open(path)}
      >
        {title(path)}
        <small>{path}</small>
      </button>
    );
  }
  return (
    <aside className="notebook" aria-label={p.mode}>
      <header>
        <strong>{p.mode}</strong>
        <button
          className="icon-button"
          aria-label={"Close " + p.mode}
          onClick={p.close}
        >
          <X />
        </button>
      </header>
      {p.mode === "Backlinks" && (
        <>
          <h3>Linked mentions · {incoming.length}</h3>
          {[...new Set(incoming.map((e) => e.from))].map(row)}
          {!incoming.length && <p>Link here with [[{title(p.active)}]]</p>}
          <h3>Outgoing links</h3>
          {outgoing.map((e) => (
            <button
              key={e.label}
              className="note-link"
              disabled={e.to === null}
              onClick={() => p.link(e.label)}
            >
              {e.label}
              <small>
                {e.to === null
                  ? "Ambiguous · specify path"
                  : (e.to ?? "Missing · create note")}
              </small>
            </button>
          ))}
          <h3>Unlinked mentions</h3>
          {mentions
            .filter((path) => !incoming.some((e) => e.from === path))
            .map(row)}
          {p.data[p.active]?.tags && (
            <>
              <h3>Tags</h3>
              <p>
                {p.data[p.active].tags
                  .split(" ")
                  .map((s) => "#" + s)
                  .join("  ")}
              </p>
            </>
          )}
        </>
      )}
      {p.mode === "Calendar" && (
        <>
          <div className="month">
            <button
              className="icon-button"
              aria-label="Previous month"
              onClick={() => setMonth(new Date(year, m - 1, 1))}
            >
              <ChevronLeft />
            </button>
            <strong>
              {month.toLocaleDateString(undefined, {
                month: "long",
                year: "numeric",
              })}
            </strong>
            <button
              className="icon-button"
              aria-label="Next month"
              onClick={() => setMonth(new Date(year, m + 1, 1))}
            >
              <ChevronRight />
            </button>
          </div>
          <div className="days">
            {[..."SMTWTFS"].map((d, i) => (
              <span key={i}>{d}</span>
            ))}
            {Array.from({ length: new Date(year, m, 1).getDay() }, (_, i) => (
              <span key={"pad" + i} />
            ))}
            {Array.from({ length: days }, (_, i) => {
              const day = dateKey(new Date(year, m, i + 1)),
                has = paths.has(p.folder + "/" + day + ".md");
              return (
                <button
                  key={day}
                  title={day}
                  aria-label={day + (has ? " · note exists" : "")}
                  aria-current={day === today ? "date" : undefined}
                  className={has ? "has-note" : ""}
                  onClick={() => p.daily(day)}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>
          <button className="note-link" onClick={() => p.daily(today)}>
            Open today’s note<small>Ctrl Shift D</small>
          </button>
          <h3>Daily notes</h3>
          {[...paths]
            .filter((path) => path.startsWith(p.folder + "/"))
            .sort()
            .reverse()
            .slice(0, 31)
            .map(row)}
        </>
      )}
      {p.mode === "Tasks" && (
        <>
          <div className="task-filters">
            {["Open", "Completed", "Today", "By file"].map((f) => (
              <button
                key={f}
                aria-pressed={filter === f}
                onClick={() => setFilter(f)}
              >
                {f}
              </button>
            ))}
          </div>
          {!tasks.length && <p>No matching tasks.</p>}
          {tasks.map((t, i) => (
            <div key={t.path + t.line}>
              {filter === "By file" && tasks[i - 1]?.path !== t.path && (
                <h3>{t.path}</h3>
              )}
              <div className="task-line">
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={t.done}
                  aria-label={"Toggle " + t.source}
                  onChange={() => {
                    setBusy(true);
                    void p
                      .toggle(t.path, t, t.revision)
                      .finally(() => setBusy(false));
                  }}
                />
                <button className="note-link" onClick={() => p.open(t.path)}>
                  {t.source.replace(/^\s*[-+*] \[.\]\s*/, "")}
                  <small>
                    {title(t.path)} · line {t.line + 1}
                  </small>
                </button>
              </div>
            </div>
          ))}
        </>
      )}
    </aside>
  );
}
