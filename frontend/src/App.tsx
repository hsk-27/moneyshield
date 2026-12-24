import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import { Layout, type NavKey } from "./components/Layout";
import { TransactionDrawer } from "./components/TransactionDrawer";
import { TransactionModal } from "./components/TransactionModal";
import { AccountsPage } from "./pages/AccountsPage";
import { AlertsPage } from "./pages/AlertsPage";
import { AnalyticsPage } from "./pages/AnalyticsPage";
import { AuditPage } from "./pages/AuditPage";
import { MuleDetectionPage } from "./pages/MuleDetectionPage";
import { OverviewPage } from "./pages/OverviewPage";
import { SimulatorPage } from "./pages/SimulatorPage";
import { TransactionsPage } from "./pages/TransactionsPage";
import type { Account, AlertRecord, HealthStatus, OverviewAnalytics, TransactionRecord } from "./types";

export default function App() {
  const [activePage, setActivePage] = useState<NavKey>("overview");
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [analytics, setAnalytics] = useState<OverviewAnalytics | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [recentHighRisk, setRecentHighRisk] = useState<TransactionRecord[]>([]);
  const [openAlerts, setOpenAlerts] = useState<AlertRecord[]>([]);

  const [refreshSignal, setRefreshSignal] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [inspectedTxId, setInspectedTxId] = useState<string | null>(null);

  const loadGlobal = useCallback(async () => {
    try {
      const [h, ov, accts, highTx, alerts] = await Promise.all([
        api.health(),
        api.analyticsOverview(),
        api.getAccounts(),
        api.getTransactions({ minRisk: 50, sortBy: "createdAt", sortDir: "desc", pageSize: 8 }),
        api.getAlerts({ status: "OPEN" }),
      ]);
      setHealth(h);
      setAnalytics(ov);
      setAccounts(accts.accounts);
      setRecentHighRisk(highTx.items);
      setOpenAlerts(alerts.alerts);
    } catch (err) {
      console.error("[MoneyShield UI] Failed to refresh dashboard data:", err);
    }
  }, []);

  useEffect(() => {
    void loadGlobal();
  }, [loadGlobal, refreshSignal]);

  const triggerRefresh = () => setRefreshSignal((s) => s + 1);

  return (
    <Layout
      activePage={activePage}
      onNavigate={setActivePage}
      onNewTransaction={() => setModalOpen(true)}
      health={health}
      openAlertCount={analytics?.kpis.openAlerts ?? openAlerts.length}
    >
      {activePage === "overview" ? (
        <OverviewPage
          analytics={analytics}
          recentHighRisk={recentHighRisk}
          openAlerts={openAlerts}
          onInspectTransaction={(id) => setInspectedTxId(id)}
          onNavigate={(p) => setActivePage(p)}
        />
      ) : null}

      {activePage === "transactions" ? (
        <TransactionsPage
          refreshSignal={refreshSignal}
          onInspectTransaction={(id) => setInspectedTxId(id)}
        />
      ) : null}

      {activePage === "alerts" ? (
        <AlertsPage
          refreshSignal={refreshSignal}
          onInspectTransaction={(id) => setInspectedTxId(id)}
          onAlertsChanged={triggerRefresh}
        />
      ) : null}

      {activePage === "accounts" ? (
        <AccountsPage refreshSignal={refreshSignal} onAccountsChanged={triggerRefresh} />
      ) : null}

      {activePage === "analytics" ? <AnalyticsPage refreshSignal={refreshSignal} /> : null}

      {activePage === "mules" ? <MuleDetectionPage refreshSignal={refreshSignal} /> : null}

      {activePage === "simulator" ? (
        <SimulatorPage
          onDataChanged={triggerRefresh}
          onInspectTransaction={(id) => setInspectedTxId(id)}
        />
      ) : null}

      {activePage === "audit" ? (
        <AuditPage
          refreshSignal={refreshSignal}
          onInspectTransaction={(id) => setInspectedTxId(id)}
        />
      ) : null}

      <TransactionModal
        open={modalOpen}
        accounts={accounts}
        onClose={() => setModalOpen(false)}
        onCreated={(tx) => {
          triggerRefresh();
          setInspectedTxId(tx.id);
        }}
      />

      <TransactionDrawer
        transactionId={inspectedTxId}
        onClose={() => setInspectedTxId(null)}
        onUpdated={triggerRefresh}
      />
    </Layout>
  );
}
