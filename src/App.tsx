import { useEffect, useState } from 'react';
import {
  DEFAULT_COMPANY_SETTINGS,
  type Bill,
  type CompanySettings,
  type LorryReceipt,
  type NavTab,
} from './types';
import { isSupabaseConfigured } from './lib/supabase';
import { fetchCompanySettingsRaw, resolveCompanySettingsAssets } from './lib/database';
import { SupabaseSetupScreen } from './components/SupabaseSetupScreen';
import { AppShell } from './components/AppShell';
import { HomeDashboard } from './components/HomeDashboard';
import { GenerateLRPage } from './components/GenerateLRPage';
import { AllLRsPage } from './components/AllLRsPage';
import { GenerateBillsPage } from './components/GenerateBillsPage';
import { CompanySettingsPage } from './components/CompanySettingsPage';
import { LRDocumentPreview } from './components/LRDocumentPreview';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [settings, setSettings] = useState<CompanySettings>(DEFAULT_COMPANY_SETTINGS);
  const [refreshSignal, setRefreshSignal] = useState(0);

  const [viewingLr, setViewingLr] = useState<LorryReceipt | null>(null);
  const [editingLr, setEditingLr] = useState<LorryReceipt | null>(null);
  const [previewBill, setPreviewBill] = useState<Bill | null>(null);
  const [showSetupModal, setShowSetupModal] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;
    (async () => {
      try {
        const raw = await fetchCompanySettingsRaw();
        const resolved = await resolveCompanySettingsAssets(raw);
        if (active) setSettings(resolved);
      } catch {
        // Keep defaults until user configures database or updates settings
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const bumpRefresh = () => setRefreshSignal((prev) => prev + 1);

  const handleSelectTab = (tab: NavTab) => {
    setViewingLr(null);
    if (tab !== 'generate-lr') {
      setEditingLr(null);
    }
    if (tab !== 'generate-bills') {
      setPreviewBill(null);
    }
    setActiveTab(tab);
  };

  return (
    <>
      <AppShell
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        settings={settings}
        supabaseConnected={isSupabaseConfigured}
        onOpenSetup={() => setShowSetupModal(true)}
      >
        {viewingLr ? (
          <LRDocumentPreview
            lr={viewingLr}
            settings={settings}
            onBack={() => setViewingLr(null)}
            onEdit={(lr) => {
              setViewingLr(null);
              setEditingLr(lr);
              setActiveTab('generate-lr');
            }}
          />
        ) : activeTab === 'home' ? (
          <HomeDashboard
            refreshSignal={refreshSignal}
            supabaseConnected={isSupabaseConfigured}
            onOpenSetup={() => setShowSetupModal(true)}
            onQuickGenerateLR={() => {
              setEditingLr(null);
              setActiveTab('generate-lr');
            }}
            onQuickGenerateBill={() => {
              setPreviewBill(null);
              setActiveTab('generate-bills');
            }}
            onOpenAllLRs={() => setActiveTab('all-lrs')}
            onViewLR={(lr) => setViewingLr(lr)}
            onViewBill={(bill) => {
              setPreviewBill(bill);
              setActiveTab('generate-bills');
            }}
          />
        ) : activeTab === 'generate-lr' ? (
          <GenerateLRPage
            settings={settings}
            editingLr={editingLr}
            onClearEditing={() => setEditingLr(null)}
            onSaved={() => {
              bumpRefresh();
            }}
          />
        ) : activeTab === 'all-lrs' ? (
          <AllLRsPage
            settings={settings}
            refreshSignal={refreshSignal}
            onViewLR={(lr) => setViewingLr(lr)}
            onEditLR={(lr) => {
              setEditingLr(lr);
              setActiveTab('generate-lr');
            }}
            onNewLR={() => {
              setEditingLr(null);
              setActiveTab('generate-lr');
            }}
            onChanged={bumpRefresh}
          />
        ) : activeTab === 'generate-bills' ? (
          <GenerateBillsPage
            settings={settings}
            refreshSignal={refreshSignal}
            initialPreviewBill={previewBill}
            onClearInitialPreview={() => setPreviewBill(null)}
            onChanged={bumpRefresh}
          />
        ) : (
          <CompanySettingsPage
            onSettingsUpdated={(resolved) => setSettings(resolved)}
          />
        )}
      </AppShell>

      {showSetupModal && (
        <SupabaseSetupScreen onClose={() => setShowSetupModal(false)} />
      )}
    </>
  );
}
