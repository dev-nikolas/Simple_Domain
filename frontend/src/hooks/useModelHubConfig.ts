/**
 * Simple Domain — Estado de navegación/configuración del Models Hub.
 */

import { useEffect, useState } from 'react';
import { ModelsTab } from '../admin/views/sections/ModelsHubHeaderSection';

export function useModelHubConfig() {
  const [activeTab, setActiveTab] = useState<ModelsTab>('installed');
  const [autoOpenGlobalConfig, setAutoOpenGlobalConfig] = useState<boolean>(() => {
    try {
      return new URLSearchParams(window.location.search).get('configure') === 'global';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('configure') === 'global') {
        setActiveTab('installed');
        setAutoOpenGlobalConfig(true);
        window.history.replaceState({}, '', window.location.pathname);
      }
    } catch {
      // Ignora si no hay window.location
    }
  }, []);

  return { activeTab, setActiveTab, autoOpenGlobalConfig };
}
