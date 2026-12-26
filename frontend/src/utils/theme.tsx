import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type ThemeMode = "light" | "dark";

interface ThemeContextValue {
  theme: ThemeMode;
  toggleTheme: () => void;
  setTheme: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const STORAGE_KEY = "moneyshield-theme";

function readInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // ignore storage errors
  }
  return "light";
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<ThemeMode>(readInitialTheme);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute("content", theme === "dark" ? "#0c1014" : "#f4f3ef");
    }
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === "light" ? "dark" : "light"));

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within ThemeProvider");
  }
  return ctx;
}

export function useChartPalette() {
  const { theme } = useTheme();
  if (theme === "dark") {
    return {
      grid: "#222c37",
      axis: "#98a6b5",
      volume: "#39bfb6",
      volumeFill: "rgba(57, 191, 182, 0.18)",
      rolling: "#e3a726",
      bar: "#4d9cf2",
      hourlyLine: "#f07b32",
      risk: {
        LOW: "#2cc784",
        MEDIUM: "#e3a726",
        HIGH: "#f07b32",
        CRITICAL: "#f0526a",
      },
    };
  }
  return {
    grid: "#e3e0d8",
    axis: "#525f6d",
    volume: "#0c5f5f",
    volumeFill: "rgba(12, 95, 95, 0.14)",
    rolling: "#c97d06",
    bar: "#1e5f74",
    hourlyLine: "#c7511a",
    risk: {
      LOW: "#16875f",
      MEDIUM: "#c97d06",
      HIGH: "#d4551d",
      CRITICAL: "#c7283e",
    },
  };
}
