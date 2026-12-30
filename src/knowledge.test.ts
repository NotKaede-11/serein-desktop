import { describe, it, expect, vi, afterEach } from "vitest";
import { connections, linkIndex, safePath } from "./knowledge";
import { createBrowserDemoVault } from "./platform/browserDemoVault";
import { safeCss, saveSnippet, readSnippets } from "./settings/snippets";
afterEach(() => vi.unstubAllGlobals());
describe("portable notebook features", () => {
  it("resolves aliases, duplicates, broken links and avoids markup in fences", async () => {
    const port = createBrowserDemoVault({
      "One/Read.md": "[[Home|Back]] [[Missing]]\n~~~\n[[Skip]]\n~~~",
      "One/Home.md": "#topic",
      "Two/Home.md": "",
    });
    const snapshot = await port.createTestVault();
    const resolve = linkIndex(snapshot.notes);
    expect(resolve("Home")).toBeNull();
    expect(resolve("Two/Home")).toBe("Two/Home.md");
    const data = await port.knowledge!(snapshot.root);
    expect(data["One/Home.md"].tags).toBe("topic");
    expect(connections(data, resolve).map((e) => e.to)).toEqual([
      "One/Home.md",
      undefined,
    ]);
    expect(safePath(".serein/X.md")).toBe(false);
    expect(safePath("Daily/../outside.md")).toBe(false);
  });
  it("toggles one duplicate task and preserves a concurrent edit", async () => {
    const port = createBrowserDemoVault({
      "List.md": "- [ ] review\r\n- [ ] review\r\n",
    });
    const { root } = await port.createTestVault();
    const meta = (await port.knowledge!(root))["List.md"];
    const saved = await port.toggleTask!(
      root,
      "List.md",
      meta.tasks[1],
      meta.revision,
    );
    expect(saved.content).toBe("- [ ] review\r\n- [x] review\r\n");
    await port.simulateExternalEdit("List.md", "external");
    await expect(
      port.toggleTask!(root, "List.md", meta.tasks[0], saved.revision),
    ).rejects.toThrow();
    expect(port.readDemoFile("List.md")).toBe("external");
  });
  it("rejects resource functions and path escapes, persists local styles and checks revisions", async () => {
    for (const css of [
      "@import 'https://example.org'",
      "a{background:u/**/rl(x)}",
      "a{background:image-set('x' 1x)}",
      "a{background:\\75rl(x)}",
    ])
      expect(safeCss(css)).toBe(false);
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    });
    await expect(saveSnippet("../unsafe.css", "", null)).rejects.toThrow();
    await saveSnippet("style.css", ":root{--serein-accent:red}", null);
    const current = await readSnippets();
    await saveSnippet("style.css", "main{}", current["style.css"]);
    await expect(
      saveSnippet("style.css", "body{}", current["style.css"]),
    ).rejects.toThrow();
    expect((await readSnippets())["style.css"]).toBe("main{}");
    localStorage.removeItem("serein.demo.snippets");
  });
});
