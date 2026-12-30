// Only connect to the WebView2 test profile created by measure-preview.ps1.
import { readFileSync, readdirSync } from "node:fs";
import { join, basename } from "node:path";
import assert from "node:assert/strict";
const base = process.argv[2];
assert.match(basename(base), /^serein-test-[0-9a-f]{32}$/);
const profile = join(base, "WebView");
const portFile = readdirSync(profile, { recursive: true }).find(
  (f) => basename(f) === "DevToolsActivePort",
);
assert.ok(portFile, "WebView2 did not expose the isolated test endpoint");
const port = Number(
  readFileSync(join(profile, portFile), "utf8").split("\n")[0],
);
assert.ok(Number.isInteger(port) && port > 0 && port <= 65535);
const pages = await (
  await fetch("http://127.0.0.1:" + port + "/json/list")
).json();
const app = pages.find(
  (p) => p.type === "page" && /^https?:\/\/tauri\.localhost(\/|$)/.test(p.url),
);
assert.ok(app, "Expected the packaged application origin");
const endpoint = new URL(app.webSocketDebuggerUrl);
assert.equal(Number(endpoint.port), port);
assert.ok(["localhost", "127.0.0.1"].includes(endpoint.hostname));
const socket = new WebSocket(endpoint);
const watchdog = setTimeout(() => {
  throw Error("Native smoke timed out");
}, 35000);
async function testWorkspace(name) {
  const invoke = window.__TAURI_INTERNALS__.invoke;
  const root = (await invoke("load_application_settings")).value.startup
    .lastVaultRoot;
  if (!root.endsWith("\\unmarked-copy") || !root.includes("serein-test-"))
    throw Error("Unexpected folder");
  const relativePath = "Notes/Welcome.md";
  const original = await invoke("read_vault_note", { root, relativePath });
  if (!document.querySelector(".cm-content")?.textContent.includes("Welcome"))
    throw Error("Editor not ready");
  const waitFor = async (test, message) => {
    for (let i = 0; i < 60; i++) {
      if (test()) return;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw Error(message + " " + JSON.stringify({
      panel: document.querySelector(".notebook")?.innerText,
      selected: document.querySelector('[role="tab"][aria-selected="true"]')?.innerText,
      alerts: [...document.querySelectorAll('[role="alert"]')].map(e=>e.innerText),
      indexedLinks: (await invoke("knowledge_index", {root}))[relativePath]?.links,
    }));
  };
  const color = () =>
    getComputedStyle(document.querySelector(".app-shell"))
      .getPropertyValue("--serein-smoke")
      .trim();
  await waitFor(() => color() === "first", "Native snippet not loaded");
  await invoke("save_snippet", {
    name,
    css: ".app-shell { --serein-smoke: second; }",
    previous: ".app-shell { --serein-smoke: first; }",
  });
  await waitFor(() => color() === "second", "Snippet did not hot reload");
  window.dispatchEvent(
    new KeyboardEvent("keydown", {
      key: "S",
      code: "KeyS",
      ctrlKey: true,
      altKey: true,
      shiftKey: true,
      bubbles: true,
    }),
  );
  await waitFor(() => color() === "", "Safe Mode failed");
  const content = original.content + "\n- [ ] oatfieldproof\n";
  const saved = await invoke("save_vault_note", {
    root,
    relativePath,
    content,
    expectedRevision: original.revision,
  });
  if (saved.status !== "saved") throw Error("Save failed");
  const conflict = await invoke("save_vault_note", {
    root,
    relativePath,
    content: "stale",
    expectedRevision: original.revision,
  });
  if (conflict.status !== "conflict") throw Error("Stale edit was accepted");
  await invoke("sync_vault_search", { root });
  const hits = await invoke("search_vault", {
    root,
    query: "oatfieldproof",
    limit: 5,
  });
  if (hits[0]?.relativePath !== relativePath) throw Error("Search failed");
  const features = (await invoke("knowledge_index", { root }))[relativePath];
  if (!features.links.includes("Note-1") || features.tasks.length !== 1)
    throw Error("Missing indexed metadata");
  const changed = await invoke("toggle_task", {
    root,
    path: relativePath,
    ...features.tasks[0],
    revision: features.revision,
  });
  if (!changed.content.includes("[x] oatfieldproof"))
    throw Error("Task failed");
  const versions = await invoke("list_note_versions", { root, relativePath });
  const preview = await invoke("preview_note_version", {
    root,
    id: versions.at(-1).id,
  });
  if (preview.content !== original.content)
    throw Error("Recovery snapshot missing");
  const restored = await invoke("restore_note_version", {
    root,
    id: versions.at(-1).id,
    mode: "copy",
  });
  if (
    restored.document.content !== original.content ||
    restored.document.relativePath === relativePath
  )
    throw Error("Restore failed");
  // Direct IPC bypasses the UI's post-restore refresh. Confirm the two
  // distinct sources are indexed before exercising the link buttons.
  await invoke("sync_vault_search", { root });
  const afterRestore = await invoke("knowledge_index", { root });
  for (const path of [relativePath, restored.document.relativePath]) {
    if (!afterRestore[path]?.links.includes("Note-1"))
      throw Error("Missing link after restore: " + path);
  }
  document.querySelector('[aria-label="Backlinks"]').click();
  await waitFor(
    () => document.querySelector(".notebook")?.textContent.includes("Note-1"),
    "Missing outgoing links",
  );
  const link = [...document.querySelectorAll(".notebook button")].find((b) =>
    b.textContent.startsWith("Note-1"),
  );
  if (!link) throw Error("Outgoing link missing");
  link.click();
  await waitFor(
    () => document.querySelector('.notebook button[title="Notes/Welcome.md"]')
      && document.querySelector(".cm-content")?.textContent.includes("Synthetic 1"),
    "Missing incoming links",
  );
  if (!document.querySelector(".notebook")?.textContent.includes("Welcome"))
    throw Error("Incoming link missing");
  return "Native snippets, hot reload, Safe Mode, editor, save, conflict, search, checkbox, history, restore as copy and backlink traversal passed";
}
try {
  const result = await new Promise((resolve, reject) => {
    socket.onopen = () =>
      socket.send(
        JSON.stringify({
          id: 1,
          method: "Runtime.evaluate",
          params: {
            expression:
              "(" +
              testWorkspace.toString() +
              ")(" +
              JSON.stringify(process.argv[3]) +
              ")",
            awaitPromise: true,
            returnByValue: true,
          },
        }),
      );
    socket.onerror = () => reject(Error("Test socket failed"));
    socket.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      if (msg.id !== 1) return;
      if (msg.error || msg.result.exceptionDetails)
        reject(Error(JSON.stringify(msg.error || msg.result.exceptionDetails)));
      else resolve(msg.result.result.value);
    };
  });
  console.log(result);
} finally {
  clearTimeout(watchdog);
  socket.close();
}
