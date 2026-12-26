import { useCallback, useEffect, useState } from "react";

export type NavKey =
  | "overview"
  | "transactions"
  | "alerts"
  | "accounts"
  | "analytics"
  | "mules"
  | "simulator"
  | "audit";

const VALID_PAGES: ReadonlySet<string> = new Set<NavKey>([
  "overview",
  "transactions",
  "alerts",
  "accounts",
  "analytics",
  "mules",
  "simulator",
  "audit",
]);

function parseHash(): { page: NavKey; transactionId: string | null } {
  const raw = window.location.hash.replace(/^#\/?/, "").trim();
  if (!raw) return { page: "overview", transactionId: null };

  const [seg0, seg1] = raw.split("/").filter(Boolean);
  if (seg0 === "transactions" && seg1) {
    return { page: "transactions", transactionId: decodeURIComponent(seg1) };
  }
  if (seg0 && VALID_PAGES.has(seg0)) {
    return { page: seg0 as NavKey, transactionId: null };
  }
  return { page: "overview", transactionId: null };
}

/**
 * Hash-based routing preserving Nginx/Vite static serving while enabling
 * deep links, browser back/forward navigation, and refresh persistence.
 */
export function useHashRoute() {
  const [route, setRoute] = useState(parseHash);

  useEffect(() => {
    const onHashChange = () => setRoute(parseHash());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [route.page]);

  const navigate = useCallback((page: NavKey) => {
    const target = `#/${page}`;
    if (window.location.hash !== target) {
      window.location.hash = target;
    } else {
      setRoute({ page, transactionId: null });
    }
  }, []);

  const openTransaction = useCallback((id: string) => {
    setRoute((prev) => ({ ...prev, transactionId: id }));
  }, []);

  const closeTransaction = useCallback(() => {
    setRoute((prev) => {
      if (window.location.hash.startsWith("#/transactions/")) {
        window.history.replaceState(null, "", `#/${prev.page}`);
      }
      return { ...prev, transactionId: null };
    });
  }, []);

  return {
    activePage: route.page,
    inspectedTxId: route.transactionId,
    navigate,
    openTransaction,
    closeTransaction,
  };
}
