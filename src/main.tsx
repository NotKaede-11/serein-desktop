import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import App from "./App";
import "./styles.css";

async function start(){
const vaultPort="__TAURI_INTERNALS__" in window?undefined:(await import("./platform/webDemo")).webDemo();
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App vaultPort={vaultPort} />
  </StrictMode>,
);
}
void start();
