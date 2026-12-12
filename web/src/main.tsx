import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./styles.css";

const root = createRoot(document.getElementById("root")!);
function mountApp() {
  root.render(<StrictMode><App /></StrictMode>);
}

if (import.meta.env.DEV || import.meta.env.NOWHERE_013SF) {
  if (/^\/playtest\/013sf\/?$/.test(location.pathname)) {
    import("./013sf/Episode").then(({ Episode }) => root.render(<StrictMode><Episode /></StrictMode>));
  } else {
    mountApp();
  }
} else {
  mountApp();
}
