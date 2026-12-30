import { createBrowserDemoVault } from "./browserDemoVault";
import { dateKey } from "../knowledge";

export function webDemo() {
  const today = dateKey();
  const port = createBrowserDemoVault({
    "Notes/Welcome.md": `# Welcome to Serein

This is a working notebook. Try an edit, then switch to Preview.
Your sample notes reset when you reload this page.

## Field journal

Start with [[Coastal fieldwork|the expedition plan]] or read the [[Tide pools]] observation. Ctrl-click a link in the editor.

- [ ] Compare the survey photos ${today}
- [ ] Draft a note about [[Sea glass]]
- [x] Set up the research notebook

## Explore

Open Backlinks to see where this page is mentioned. Try Ctrl+Shift+D for today’s log, or Ctrl+Shift+F to search.

#fieldwork #welcome`,
    "Research/Coastal fieldwork.md": `# Coastal fieldwork

We revisit the same shore at low tide each month.
Follow [[Tide pools]] and [[Sunlight]] for observations.

- [ ] Calibrate the light meter
- [x] Check tide tables

[[Welcome]] · #fieldwork`,
    "Research/Tide pools.md": `# Tide pools

Tiny ecosystems emerge as the water recedes.
See [[Coastal fieldwork]] and [[Sunlight]].

![Light across a tide pool](../Attachments/profile.svg)

#biology #fieldwork`,
    "Research/Sunlight.md": `# Sunlight

Light drops with depth. This model helps interpret Tide pools.

\`\`\`js
const light = (depth) => 100 * Math.exp(-0.7 * depth)
\`\`\`

[[Coastal fieldwork]] #physics`,
    ["Daily/" + today + ".md"]: `# ${today}

Morning walk · [[Tide pools]]
- [ ] Update [[Coastal fieldwork]] ${today}
- [x] Review [[Welcome]]
`,
  });
  const key = "serein.demo.settings";
  try {
    port.seedApplicationSettings(
      JSON.parse(localStorage.getItem(key) ?? "null"),
    );
  } catch {
    /* Optional storage. */
  }
  port.saveApplicationSettings = async (value) => {
    port.seedApplicationSettings(value);
    localStorage.setItem(key, JSON.stringify(value));
  };
  const preview = port.attachmentPreviewUrl;
  port.attachmentPreviewUrl = async (root, path) =>
    path === "Attachments/profile.svg"
      ? "data:image/svg+xml," +
        encodeURIComponent(
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 160"><rect width="520" height="160" fill="#182b39"/><path d="M0 40 Q65 30 130 40 T260 40 T390 40 T520 40" stroke="#83d9c2" fill="none" stroke-width="3"/><path d="M0 85 Q90 150 260 140 T520 80 V160 H0Z" fill="#51426a"/><path d="M125 5 L180 135 L260 135 L160 5Z" fill="#fff0c5" opacity=".38"/><text x="300" y="84" font-size="16" font-family="sans-serif" fill="white">Light at low tide</text></svg>',
        )
      : preview(root, path);
  return port;
}
