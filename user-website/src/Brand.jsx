import React, { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { t } from "./language";

export function Announce({ shop, message }) {
  const [i, set] = useState(0);
  useEffect(() => {
    const id = setInterval(() => set((n) => (n + 1) % 3), 5000);
    return () => clearInterval(id);
  }, []);
  const [label, filter] = [
    [t("Explore new arrivals"), { sort: "Newest" }],
    [t("See special offers"), { section: "Special offers" }],
    [message || "THULIR • Made for women", {}],
  ][i];
  return (
    <div className="announce">
      <button key={i} onClick={() => shop(filter)}>{label}</button>
    </div>
  );
}

export function ThemeToggle() {
  const [dark, set] = useState(() => {
    try {
      const saved = localStorage.getItem("theme");
      if (saved) return saved === "dark";
    } catch {}
    return false;
  });
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
  useEffect(() => {
    const sync = () => {try { set(localStorage.getItem("theme") === "dark"); } catch {}};
    window.addEventListener("thulir-theme", sync);
    window.addEventListener("storage", sync);
    return () => {window.removeEventListener("thulir-theme", sync);window.removeEventListener("storage", sync);};
  }, []);
  return (
    <button
      className="theme"
      aria-label={dark ? "Use light theme" : "Use dark theme"}
      onClick={() => {
        set(!dark);
        try { localStorage.setItem("theme", dark ? "light" : "dark"); } catch {}
        window.dispatchEvent(new Event("thulir-theme"));
      }}
    >
      {dark ? <Sun /> : <Moon />}
    </button>
  );
}
