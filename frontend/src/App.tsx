import { Layout } from './components/Layout';
import { NocProvider, useNoc } from './context/NocContext';
import { AlertsPage } from './pages/AlertsPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { AvailabilityPage } from './pages/AvailabilityPage';
import { DashboardPage } from './pages/DashboardPage';
import { DevicesPage } from './pages/DevicesPage';
import { LiveMonitorPage } from './pages/LiveMonitorPage';
import { NetworkScannerPage } from './pages/NetworkScannerPage';
import { NetworksPage } from './pages/NetworksPage';
import { ReportsPage } from './pages/ReportsPage';
import { ScanHistoryPage } from './pages/ScanHistoryPage';
import { SettingsPage } from './pages/SettingsPage';
import { TopologyPage } from './pages/TopologyPage';

function ActiveRouteView() {
  const { route } = useNoc();

  switch (route) {
    case 'dashboard':
      return <DashboardPage />;
    case 'scanner':
      return <NetworkScannerPage />;
    case 'devices':
      return <DevicesPage />;
    case 'networks':
      return <NetworksPage />;
    case 'topology':
      return <TopologyPage />;
    case 'live-monitor':
      return <LiveMonitorPage />;
    case 'availability':
      return <AvailabilityPage />;
    case 'alerts':
      return <AlertsPage />;
    case 'scan-history':
      return <ScanHistoryPage />;
    case 'analytics':
      return <AnalyticsPage />;
    case 'reports':
      return <ReportsPage />;
    case 'settings':
      return <SettingsPage />;
    default:
      return <DashboardPage />;
  }
}

export default function App() {
  return (
    <NocProvider>
      <Layout>
        <ActiveRouteView />
      </Layout>
    </NocProvider>
  );
}
