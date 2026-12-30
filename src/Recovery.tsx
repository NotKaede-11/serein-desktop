import { useState, useEffect } from "react";
import {
  RefreshCw,
  ArchiveRestore,
  Trash2,
  Folder,
  FileText,
  ShieldCheck,
  History,
  GitCompare,
  Copy,
  X,
} from "lucide-react";
import type {
  TrashItem,
  TrashRestorePolicy,
  VersionSnapshot,
  VersionPreview,
  VersionComparison,
} from "./platform/vault";
import { cx, formatBytes, formatTimestamp } from "./format";
export function TrashWorkspace(props: {
  items: TrashItem[];
  activity: { phase: string; message: string };
  onDelete: (items: TrashItem[]) => void;
  onEmpty: () => void;
  onRefresh: () => Promise<TrashItem[]>;
  onRestore: (ids: string[], policy: TrashRestorePolicy) => Promise<unknown>;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(
    () =>
      setSelected((ids) =>
        ids.filter((id) => props.items.some((item) => item.id === id)),
      ),
    [props.items],
  );
  const chosen = props.items.filter((item) => selected.includes(item.id));
  async function restore(policy: TrashRestorePolicy) {
    if (!selected.length) return;
    setBusy(true);
    setError(null);
    try {
      await props.onRestore(selected, policy);
      setSelected([]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="trash-workspace" aria-labelledby="trash-heading">
      <header className="trash-header">
        <div>
          <h1 id="trash-heading">Trash</h1>
          <p>Deleted notes and folders stay recoverable inside this vault.</p>
        </div>
        <div className="trash-header-actions">
          <button
            aria-label="Refresh Trash"
            disabled={busy}
            onClick={() => void props.onRefresh()}
            type="button"
          >
            <RefreshCw />
            Refresh
          </button>
          <button
            className="destructive-quiet"
            disabled={!props.items.length || busy}
            onClick={props.onEmpty}
            type="button"
          >
            Empty Trash
          </button>
        </div>
      </header>
      <div className="trash-toolbar">
        <label>
          <input
            checked={
              props.items.length > 0 && selected.length === props.items.length
            }
            onChange={(event) =>
              setSelected(
                event.target.checked ? props.items.map((item) => item.id) : [],
              )
            }
            type="checkbox"
          />
          Select all
        </label>
        <span>
          {selected.length
            ? `${selected.length} selected`
            : `${props.items.length} ${props.items.length === 1 ? "item" : "items"}`}
        </span>
        <div>
          <button
            disabled={!selected.length || busy}
            onClick={() => void restore("original")}
            type="button"
          >
            <ArchiveRestore />
            Restore
          </button>
          <button
            disabled={!selected.length || busy}
            onClick={() => void restore("alternate")}
            title="Use a collision-safe name if the original path is occupied"
            type="button"
          >
            Restore safely elsewhere
          </button>
          <button
            className="destructive-quiet"
            disabled={!selected.length || busy}
            onClick={() => props.onDelete(chosen)}
            type="button"
          >
            <Trash2 />
            Delete permanently
          </button>
        </div>
      </div>
      {error ? (
        <div className="trash-error" role="alert">
          <strong>Trash operation could not finish.</strong>
          <span>{error}</span>
        </div>
      ) : null}
      <div className="trash-list" aria-label="Deleted items">
        {props.items.map((item) => (
          <label
            className={cx(
              "trash-row",
              selected.includes(item.id) && "is-selected",
            )}
            key={item.id}
          >
            <input
              checked={selected.includes(item.id)}
              onChange={(event) =>
                setSelected((ids) =>
                  event.target.checked
                    ? [...ids, item.id]
                    : ids.filter((id) => id !== item.id),
                )
              }
              type="checkbox"
            />
            <span className="trash-kind">
              {item.kind === "folder" ? <Folder /> : <FileText />}
            </span>
            <span className="trash-identity">
              <strong>{item.originalPath.split("/").at(-1)}</strong>
              <small>{item.originalPath}</small>
            </span>
            <span className="trash-meta">
              <time>{formatTimestamp(item.deletedMs)}</time>
              <small>
                {item.kind} · {formatBytes(item.byteLength)}
              </small>
            </span>
          </label>
        ))}
        {!props.items.length ? (
          <div className="trash-empty">
            <ArchiveRestore />
            <strong>Trash is empty</strong>
            <span>
              Items deleted from Files will appear here and remain recoverable.
            </span>
          </div>
        ) : null}
      </div>
      {props.activity.message ? (
        <footer
          className={cx("trash-activity", "phase-" + props.activity.phase)}
          aria-live="polite"
        >
          <ShieldCheck />
          {props.activity.message}
        </footer>
      ) : null}
    </section>
  );
}

export function VersionHistoryPanel(props: {
  comparison: VersionComparison | null;
  preview: VersionPreview | null;
  versions: VersionSnapshot[];
  onClose: () => void;
  onCompare: (id: string) => Promise<unknown>;
  onPreview: (id: string) => Promise<unknown>;
  onRestore: (id: string, mode: "replaceCurrent" | "copy") => Promise<unknown>;
}) {
  const [selected, setSelected] = useState<string | null>(
    props.versions[0]?.id ?? null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!selected && props.versions[0]) setSelected(props.versions[0].id);
  }, [props.versions, selected]);
  async function act(operation: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await operation();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  }
  return (
    <aside className="history-panel" aria-label="Version history">
      <header>
        <div>
          <h2>Version history</h2>
          <p>Preview or restore an earlier Markdown snapshot.</p>
        </div>
        <button
          className="icon-button"
          aria-label="Close version history"
          onClick={props.onClose}
          type="button"
        >
          <X />
        </button>
      </header>
      <div className="history-list">
        {props.versions.map((version) => (
          <button
            className={cx(
              "history-row",
              selected === version.id && "is-selected",
            )}
            onClick={() => {
              setSelected(version.id);
              void act(() => props.onPreview(version.id));
            }}
            key={version.id}
            type="button"
          >
            <History />
            <span>
              <strong>{formatTimestamp(version.createdMs)}</strong>
              <small>
                {version.reason.replace(/([A-Z])/g, " $1").toLowerCase()} ·{" "}
                {formatBytes(version.byteLength)}
              </small>
            </span>
          </button>
        ))}
        {!props.versions.length ? (
          <div className="history-empty">
            <History />
            <strong>No versions yet</strong>
            <span>
              Serein creates snapshots at sensible intervals and before risky
              replacements.
            </span>
          </div>
        ) : null}
      </div>
      {selected ? (
        <div className="history-actions">
          <button
            disabled={busy}
            onClick={() => void act(() => props.onPreview(selected))}
            type="button"
          >
            Preview
          </button>
          <button
            disabled={busy}
            onClick={() => void act(() => props.onCompare(selected))}
            type="button"
          >
            <GitCompare />
            Compare
          </button>
          <button
            disabled={busy}
            onClick={() => void act(() => props.onRestore(selected, "copy"))}
            type="button"
          >
            <Copy />
            Restore as Copy
          </button>
          <button
            className="primary-action"
            disabled={busy}
            onClick={() =>
              void act(() => props.onRestore(selected, "replaceCurrent"))
            }
            type="button"
          >
            <ArchiveRestore />
            Restore
          </button>
        </div>
      ) : null}
      {error ? (
        <p className="history-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="history-preview">
        {props.comparison ? (
          <>
            <div className="comparison-summary">
              <span>+{props.comparison.addedLines} current</span>
              <span>−{props.comparison.removedLines} from snapshot</span>
            </div>
            <div className="comparison-columns">
              <label>
                <span>Snapshot</span>
                <textarea readOnly value={props.comparison.snapshotContent} />
              </label>
              <label>
                <span>Current</span>
                <textarea readOnly value={props.comparison.currentContent} />
              </label>
            </div>
          </>
        ) : props.preview ? (
          <>
            <span>Snapshot preview</span>
            <pre>{props.preview.content}</pre>
          </>
        ) : (
          <div className="history-preview-placeholder">
            Select a version to inspect its exact Markdown.
          </div>
        )}
      </div>
    </aside>
  );
}
