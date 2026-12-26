import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import { Layout } from "./components/Layout";
import { TransactionDrawer } from "./components/TransactionDrawer";
import { TransactionModal } from "./components/TransactionModal";
import { useHashRoute } from "./hooks/useHashRoute";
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
  const { activePage, inspectedTxId, navigate, openTransaction, closeTransaction } = useHashRoute();

  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [analytics, setAnalytics] = useState<OverviewAnalytics | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [recentHighRisk, setRecentHighRisk] = useState<TransactionRecord[]>([]);
  const [openAlerts, setOpenAlerts] = useState<AlertRecord[]>([]);
  const [globalLoading, setGlobalLoading] = useState(true);
  const [globalError, setGlobalError] = useState<string | null>(null);

  const [refreshSignal, setRefreshSignal] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);

  const loadGlobal = useCallback(async () => {
    setGlobalLoading(true);
    setGlobalError(null);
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
      setGlobalError(
        err instanceof Error ? err.message : "Unable to reach the MoneyShield backend API."
      );
    } finally {
      setGlobalLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadGlobal();
  }, [loadGlobal, refreshSignal]);

  const triggerRefresh = () => setRefreshSignal((s) => s + 1);

  return (
    <Layout
      activePage={activePage}
      onNavigate={navigate}
      onNewTransaction={() => setModalOpen(true)}
      onRefresh={triggerRefresh}
      refreshing={globalLoading}
      health={health}
      openAlertCount={analytics?.kpis.openAlerts ?? openAlerts.length}
    >
      {activePage === "overview" ? (
        <OverviewPage
          analytics={analytics}
          recentHighRisk={recentHighRisk}
          openAlerts={openAlerts}
          loading={globalLoading && !analytics}
          error={globalError}
          onRetry={triggerRefresh}
          onInspectTransaction={openTransaction}
          onNavigate={navigate}
        />
      ) : null}

      {activePage === "transactions" ? (
        <TransactionsPage refreshSignal={refreshSignal} onInspectTransaction={openTransaction} />
      ) : null}

      {activePage === "alerts" ? (
        <AlertsPage
          refreshSignal={refreshSignal}
          onInspectTransaction={openTransaction}
          onAlertsChanged={triggerRefresh}
        />
      ) : null}

      {activePage === "accounts" ? (
        <AccountsPage
          refreshSignal={refreshSignal}
          onAccountsChanged={triggerRefresh}
          onInspectTransaction={openTransaction}
        />
      ) : null}

      {activePage === "analytics" ? (
        <AnalyticsPage refreshSignal={refreshSignal} onInspectTransaction={openTransaction} />
      ) : null}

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
          openTransaction(tx.id);
        }}
      />

      <TransactionDrawer
        transactionId={inspectedTxId}
        onClose={closeTransaction}
        onUpdated={triggerRefresh}
      />
    </Layout>
  );
}
