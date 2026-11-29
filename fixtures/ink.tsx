// Renders the real controls in isolation for the optical-spacing instruments (ink-align.mjs).
import { createRoot } from "react-dom/client";
import { Download, Info } from "lucide-react";
import "@fontsource-variable/inter";
import "../src/index.css";
import { Button, Segmented } from "../src/components/ui";

if (new URLSearchParams(location.search).has("dark")) {
  document.documentElement.classList.add("dark");
}

createRoot(document.getElementById("root")!).render(
  <main className="flex flex-col items-start gap-6 p-10">
    <Button>Text Only</Button>
    <Button>
      <Download aria-hidden="true" />
      Export
    </Button>
    <Segmented
      label="x"
      value="a"
      options={[
        { value: "a", label: "All" },
        { value: "b", label: "Calendar" },
      ]}
      onChange={() => {}}
    />
    <p className="flex items-center gap-1.5 text-xs text-ink-3">
      <Info className="size-3.5 shrink-0 -translate-y-[0.5px]" aria-hidden="true" />
      Counts include current stargazers only.
    </p>
  </main>,
);
