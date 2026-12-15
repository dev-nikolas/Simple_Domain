/**
 * Simple Domain — Vista Dedicada de Configuración (/admin/config)
 * Agrupa red, almacenamiento, capacidad de hardware, credenciales HF y proveedores cloud.
 */

import React from 'react';
import { Settings } from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { FormatPolicyAndLimitsCard } from '../../components/models/FormatPolicyAndLimitsCard';
import { StorageBreakdownCard } from '../../components/models/StorageBreakdownCard';
import { HardwareTierEstimatorCard } from '../../components/models/HardwareTierEstimatorCard';
import { ConnectionProfileCard } from '../../components/connection/ConnectionProfileCard';
import { HfTokenSettingsCard } from '../components/models/HfTokenSettingsCard';
import { ResourceBudgetCard } from '../components/models/ResourceBudgetCard';
import { AdminCloudProvidersSection } from '../components/models/AdminCloudProvidersSection';
import { detectBrowserTopology } from '../../utils/connectionTopology';

interface AdminConfigViewProps {
  onBackToChat: () => void;
}

export const AdminConfigView: React.FC<AdminConfigViewProps> = ({ onBackToChat }) => {
  const topo = detectBrowserTopology();
  const hostScope = topo.isRemoteWebClient ? `Servidor VPS (${topo.host})` : 'Host Local';

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto bg-canvas text-ink-primary font-sans p-4 sm:p-6">
      <div className="max-w-6xl w-full mx-auto space-y-6 pb-16">
        <PageHeader
          title="Configuración del Sistema"
          subtitle={`${hostScope} · Almacenamiento, red, credenciales y proveedores Cloud.`}
          icon={<Settings className="w-5 h-5 text-relic-muted" />}
          onBack={onBackToChat}
        />

        <ConnectionProfileCard />
        <ResourceBudgetCard />
        <HfTokenSettingsCard />
        <FormatPolicyAndLimitsCard />
        <StorageBreakdownCard />
        <HardwareTierEstimatorCard />
        <AdminCloudProvidersSection />
      </div>
    </div>
  );
};

export default AdminConfigView;
