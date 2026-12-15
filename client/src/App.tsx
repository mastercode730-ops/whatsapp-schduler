import React, { useState, useEffect } from 'react';
import { Layout } from './components/Layout';
import { DashboardPage } from './pages/DashboardPage';
import { ContactsPage } from './pages/ContactsPage';
import { TemplatesPage } from './pages/TemplatesPage';
import { SchedulerPage } from './pages/SchedulerPage';
import { SettingsPage } from './pages/SettingsPage';
import { LoginPage } from './pages/LoginPage';
import { BulkImportModal } from './components/BulkImportModal';
import { api, getAuthToken, setAuthToken, setUnauthorizedHandler } from './lib/api';
import { AuthUser, NavTab } from './types';

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [importOpen, setImportOpen] = useState(false);
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [workerRunning, setWorkerRunning] = useState(true);
  const [provider, setProvider] = useState('simulator');

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
    });

    const token = getAuthToken();
    if (!token) {
      setAuthChecking(false);
      return;
    }

    api
      .getMe()
      .then((res) => setUser(res.user))
      .catch(() => {
        setAuthToken('');
        setUser(null);
      })
      .finally(() => setAuthChecking(false));
  }, []);

  useEffect(() => {
    if (!user) return;
    const syncHealth = () => {
      api
        .getSettings()
        .then((res) => {
          setProvider(res.settings.provider || 'simulator');
          setWorkerRunning(Boolean(res.worker?.isRunning));
        })
        .catch(() => setWorkerRunning(false));
    };
    syncHealth();
    const id = setInterval(syncHealth, 8000);
    return () => clearInterval(id);
  }, [activeTab, user]);

  const handleLogout = () => {
    api.logout().catch(() => {});
    setAuthToken('');
    setUser(null);
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-[#0B1120] flex items-center justify-center text-slate-300 text-sm">
        Verifying session...
      </div>
    );
  }

  if (!user) {
    return <LoginPage onLogin={(u) => setUser(u)} />;
  }

  return (
    <Layout
      activeTab={activeTab}
      onTabChange={setActiveTab}
      workerRunning={workerRunning}
      provider={provider}
      user={user}
      onLogout={handleLogout}
    >
      {activeTab === 'dashboard' && (
        <DashboardPage
          onNavigate={setActiveTab}
          onOpenImport={() => setImportOpen(true)}
        />
      )}
      {activeTab === 'contacts' && (
        <ContactsPage
          onOpenImport={() => setImportOpen(true)}
          refreshSignal={refreshSignal}
        />
      )}
      {activeTab === 'templates' && <TemplatesPage />}
      {activeTab === 'scheduler' && <SchedulerPage />}
      {activeTab === 'settings' && <SettingsPage />}

      <BulkImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={() => setRefreshSignal((n) => n + 1)}
      />
    </Layout>
  );
}
