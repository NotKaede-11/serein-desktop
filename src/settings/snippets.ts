import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";

export type Snippets = Record<string, string>;
export const desktop = "__TAURI_INTERNALS__" in window;
const key = "serein.demo.snippets";

// Do not mount CSS that could load resources. CSP is also enforced on both builds.
export function safeCss(css: string) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  return (
    css.length <= 100000 &&
    !/[@\\]|(?:url|image|image-set|src|paint|element|cross-fade|expression)\s*\(/i.test(
      clean,
    )
  );
}
export async function readSnippets(): Promise<Snippets> {
  if (desktop) return invoke("read_snippets");
  const data = JSON.parse(localStorage.getItem(key) ?? "{}");
  return Object.fromEntries(
    Object.entries(data).filter(
      (entry): entry is [string, string] =>
        typeof entry[1] === "string" && entry[0].endsWith(".css"),
    ),
  );
}
export async function saveSnippet(
  name: string,
  css: string,
  previous: string | null,
) {
  if (!/^[\p{L}\d_-][\p{L}\d _.-]{0,94}\.css$/u.test(name))
    throw Error("Use a simple filename ending in .css");
  if (!safeCss(css))
    throw Error(
      "Only local styles are allowed. Remove at-rules, escapes or resource functions.",
    );
  if (desktop) await invoke("save_snippet", { name, css, previous });
  else {
    const current = await readSnippets();
    if ((current[name] ?? null) !== previous)
      throw Error("That file already exists or changed. Reopen it first.");
    localStorage.setItem(key, JSON.stringify({ ...current, [name]: css }));
  }
  window.dispatchEvent(new Event("serein-snippets"));
}
export function useSnippets(active: boolean) {
  const [snippets, set] = useState<Snippets>({});
  useEffect(() => {
    if (!active) return;
    let live = true;
    const refresh = () => {
      void readSnippets()
        .then((next) => {
          if (live)
            set((prev) =>
              JSON.stringify(prev) === JSON.stringify(next) ? prev : next,
            );
        })
        .catch(() => {
          if (live) set({});
        });
    };
    refresh();
    const timer = desktop ? window.setInterval(refresh, 1400) : undefined;
    window.addEventListener("storage", refresh);
    window.addEventListener("serein-snippets", refresh);
    return () => {
      live = false;
      window.clearInterval(timer);
      window.removeEventListener("storage", refresh);
      window.removeEventListener("serein-snippets", refresh);
    };
  }, [active]);
  return snippets;
}
