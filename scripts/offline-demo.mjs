// Build a double-clickable demo without a local server or a runtime install.
import {build} from "vite";
import {writeFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import react from "@vitejs/plugin-react";
const output=await build({
  configFile:false,plugins:[react()],
  build:{write:false,cssCodeSplit:false,modulePreload:false,
    rolldownOptions:{input:"src/main.tsx",output:{codeSplitting:false}}}
});
const files=(Array.isArray(output)?output:[output]).flatMap(o=>o.output);
const chunks=files.filter(f=>f.type==="chunk");
if(chunks.length!==1)throw Error("Expected a single script.");
const js=chunks[0].code.replace(/<\/script/gi,"<\\/script");
const css=files.filter(f=>f.fileName.endsWith(".css")).map(f=>f.source).join("\n");
if(!css)throw Error("Missing styles");
const digest=createHash("sha256").update(js).digest("base64");
const html=`<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${digest}'; style-src 'unsafe-inline'; img-src data: blob:; base-uri 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Serein · Demo</title>
<style>${css}</style></head><body><div id="root"></div><script type="module">${js}</script></body></html>`;
await writeFile("artifacts/Serein Demo.html",html);
