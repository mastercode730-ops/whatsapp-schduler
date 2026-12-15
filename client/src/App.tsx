import React, { useState, useEffect } from 'react';
import { Layout } from './components/Layout';
import { DashboardPage } from './pages/DashboardPage';
import { ContactsPage } from './pages/ContactsPage';
import { TemplatesPage } from './pages/TemplatesPage';
import { SchedulerPage } from './pages/SchedulerPage';
import { SettingsPage } from './pages/SettingsPage';
import { BulkImportModal } from './components/BulkImportModal';
import { api } from './lib/api';
import { NavTab } from './types';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [importOpen, setImportOpen] = useState(false);
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [workerRunning, setWorkerRunning] = useState(true);
  const [provider, setProvider] = useState('simulator');

  useEffect(() => {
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
  }, [activeTab]);

  return (
    <Layout
      activeTab={activeTab}
      onTabChange={setActiveTab}
      workerRunning={workerRunning}
      provider={provider}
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
