import { useEffect, useRef, useState } from "react";
import { RefreshCw, Search, X } from "lucide-react";
import type { IndexSummary, SearchResult, VaultPort } from "./platform/vault";
export type SearchIndexState =
  | { phase: "waiting" | "indexing"; summary: null; error: null }
  | { phase: "ready"; summary: IndexSummary; error: null }
  | { phase: "error"; summary: null; error: string };

export default function SearchPanel(props: {
  indexState: SearchIndexState;
  onClose: () => void;
  onOpen: (path: string) => Promise<void>;
  onRebuild: () => Promise<void>;
  port: VaultPort;
  root: string;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => inputRef.current?.focus(), []);
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setSearching(false);
      setError(null);
      return;
    }
    let current = true;
    const timer = window.setTimeout(() => {
      setSearching(true);
      setError(null);
      void props.port
        .search(props.root, trimmed, 75)
        .then((matches) => {
          if (current) setResults(matches);
        })
        .catch((caught) => {
          if (current)
            setError(caught instanceof Error ? caught.message : String(caught));
        })
        .finally(() => {
          if (current) setSearching(false);
        });
    }, 140);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [props.indexState.phase, props.port, props.root, query]);

  async function openResult(path: string) {
    await props.onOpen(path);
  }

  const indexedCount =
    props.indexState.phase === "ready"
      ? props.indexState.summary.indexedNotes
      : 0;
  const panelError =
    error ??
    (props.indexState.phase === "error" ? props.indexState.error : null);
  return (
    <aside className="search-panel" aria-label="Vault search">
      <header className="search-header">
        <div>
          <h2>Search vault</h2>
          <p>Find text, paths, headings, tags, tasks, and attachment names.</p>
        </div>
        <div className="search-header-actions">
          <button
            className="icon-button"
            aria-label="Rebuild search index"
            disabled={props.indexState.phase === "indexing"}
            onClick={() => void props.onRebuild()}
            title="Rebuild disposable index"
            type="button"
          >
            <RefreshCw />
          </button>
          <button
            className="icon-button"
            aria-label="Close search"
            onClick={props.onClose}
            type="button"
          >
            <X />
          </button>
        </div>
      </header>
      <div className="search-field-wrap">
        <Search aria-hidden="true" />
        <input
          ref={inputRef}
          aria-label="Search vault"
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search all Markdown notes…"
          type="search"
          value={query}
        />
        <kbd>Ctrl Shift F</kbd>
      </div>
      <div className="search-status" aria-live="polite">
        <span>
          {props.indexState.phase === "indexing"
            ? "Updating search index in the background…"
            : props.indexState.phase === "error"
              ? "Search index needs attention"
              : `${indexedCount.toLocaleString()} ${indexedCount === 1 ? "note" : "notes"} indexed`}
        </span>
        {query.trim() && !panelError ? (
          <span>
            {searching
              ? "Searching…"
              : `${results.length} ${results.length === 1 ? "result" : "results"}`}
          </span>
        ) : null}
      </div>
      <div className="search-results" aria-label="Search results">
        {panelError ? (
          <div className="search-message search-error" role="alert">
            <strong>Search could not finish.</strong>
            <span>{panelError}</span>
          </div>
        ) : null}
        {!panelError && !query.trim() ? (
          <div className="search-message">
            <Search aria-hidden="true" />
            <strong>Search this vault</strong>
            <span>
              Your Markdown stays authoritative; this index can be deleted and
              rebuilt at any time.
            </span>
          </div>
        ) : null}
        {!panelError && query.trim() && !searching && !results.length ? (
          <div className="search-message">
            <strong>No matches</strong>
            <span>Try a filename, phrase, tag, task, or attachment name.</span>
          </div>
        ) : null}
        {!panelError
          ? results.map((result) => (
              <button
                className="search-result"
                aria-label={`${result.title} — ${result.relativePath}`}
                onClick={() => void openResult(result.relativePath)}
                key={result.relativePath}
                type="button"
              >
                <span className="search-result-heading">
                  <strong>{result.title}</strong>
                  <span>{result.relativePath}</span>
                </span>
                <span className="search-result-snippet">
                  {result.snippet.map((span, index) =>
                    span.matched ? (
                      <mark role="mark" key={index}>
                        {span.text}
                      </mark>
                    ) : (
                      <span key={index}>{span.text}</span>
                    ),
                  )}
                </span>
              </button>
            ))
          : null}
      </div>
    </aside>
  );
}
