import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { desktop, safeCss, saveSnippet, type Snippets } from "./snippets";
import type { ApplicationSettings } from "./applicationSettings";

export function SnippetSettings({
  files,
  value,
  change,
}: {
  files: Snippets;
  value: ApplicationSettings["advanced"];
  change: (v: ApplicationSettings["advanced"]) => void;
}) {
  const [draft, edit] = useState<{
    name: string;
    css: string;
    previous: string | null;
  } | null>(null);
  const [error, report] = useState("");
  function enable(name: string, checked: boolean) {
    change({
      ...value,
      enabledSnippets: [
        ...value.enabledSnippets.filter((s) => s !== name),
        ...(checked ? [name] : []),
      ],
    });
  }
  async function save() {
    if (!draft) return;
    const name = draft.name.trim().replace(/(\.css)?$/, ".css");
    try {
      await saveSnippet(name, draft.css, draft.previous);
      if (draft.previous === null) enable(name, true);
      edit(null);
      report("");
    } catch (e) {
      report(String(e));
    }
  }
  return (
    <>
      <div className="settings-row">
        <div className="settings-row-copy">
          <strong>Safe mode</strong>
          <small>Disable all snippets · Ctrl+Alt+Shift+S</small>
        </div>
        <button
          className="settings-apply"
          aria-pressed={value.safeMode}
          onClick={() => change({ ...value, safeMode: !value.safeMode })}
        >
          {value.safeMode ? "Resume snippets" : "Disable all snippets"}
        </button>
      </div>
      {Object.entries(files).map(([name, css]) => (
        <div className="settings-row" key={name}>
          <div className="settings-row-copy">
            <strong>{name}</strong>
            <small>
              {safeCss(css)
                ? value.safeMode
                  ? "Paused by Safe mode"
                  : "Local CSS"
                : "Blocked · review unsafe CSS"}
            </small>
          </div>
          <div className="snippet-actions">
            <button
              className="settings-apply"
              onClick={() => {
                report("");
                edit({ name, css, previous: css });
              }}
            >
              Edit
            </button>
            <button
              role="switch"
              aria-label={name}
              aria-checked={value.enabledSnippets.includes(name)}
              onClick={() =>
                enable(name, !value.enabledSnippets.includes(name))
              }
            >
              {value.enabledSnippets.includes(name) ? "On" : "Off"}
            </button>
          </div>
        </div>
      ))}
      <div className="snippet-actions">
        <button
          className="settings-apply"
          onClick={() => {
            report("");
            edit({
              name: "",
              css: ".app-shell {\n  --serein-accent: #77cbbb;\n}",
              previous: null,
            });
          }}
        >
          Create snippet
        </button>
        {desktop && (
          <button
            className="settings-apply"
            onClick={() =>
              void invoke("open_snippets_folder").catch((e) =>
                report(String(e)),
              )
            }
          >
            Open Snippets Folder
          </button>
        )}
      </div>
      {error && !draft && <p role="alert">{error}</p>}
      {draft && (
        <div
          className="vault-overlay"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              edit(null);
            }
          }}
        >
          <form
            className="vault-picker snippet-editor"
            role="dialog"
            aria-label="Edit CSS snippet"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <h2>
              {draft.previous === null ? "Create snippet" : "Edit snippet"}
            </h2>
            <label>
              File name
              <input
                autoFocus
                required
                placeholder="reading.css"
                disabled={draft.previous !== null}
                value={draft.name}
                onChange={(e) => edit({ ...draft, name: e.target.value })}
              />
            </label>
            <label>
              CSS
              <textarea
                spellCheck={false}
                rows={10}
                value={draft.css}
                onChange={(e) => edit({ ...draft, css: e.target.value })}
              />
            </label>
            {error && <p role="alert">{error}</p>}
            <div className="snippet-actions">
              <button type="submit">Save snippet</button>
              <button type="button" onClick={() => edit(null)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
