/**
 * Simple Domain — SettingsPopover (Angular Cyberpunk HUD Frame)
 * Floating tactical popover above the sidebar footer with Cuenta, Preferencias, and Sesión sections.
 */

import React, { useEffect, useRef, useState } from 'react';
import { formatRoleLabel } from '../sidebar/sidebarUtils';
import { SettingsPopoverContent } from './SettingsPopoverContent';

export interface SettingsPopoverProps {
  isOpen: boolean;
  onClose: () => void;
  userName?: string;
  userEmail?: string;
  userRole?: 'admin' | 'analyst' | 'user' | string;
  isAccountActive?: boolean;
  isCollapsedRail?: boolean;
  onOpenModels?: () => void;
  onOpenAnalytics?: () => void;
  onOpenAdmin?: () => void;
  onOpenConnectors?: () => void;
  onOpenSkills?: () => void;
  onOpenPlans?: () => void;
  onOpenVersions?: () => void;
  onLogout?: () => void;
}

const DEV_MODE_STORAGE_KEY = 'relic_dev_mode';

export const SettingsPopover: React.FC<SettingsPopoverProps> = ({
  isOpen,
  onClose,
  userName,
  userEmail = '',
  userRole = 'user',
  isAccountActive = true,
  isCollapsedRail = false,
  onOpenModels,
  onOpenAnalytics,
  onOpenAdmin,
  onOpenConnectors,
  onOpenSkills,
  onOpenPlans,
  onOpenVersions,
  onLogout,
}) => {
  const popoverRef = useRef<HTMLDivElement>(null);
  const [devMode, setDevMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(DEV_MODE_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const toggleDevMode = () => {
    const next = !devMode;
    setDevMode(next);
    try {
      localStorage.setItem(DEV_MODE_STORAGE_KEY, String(next));
    } catch {
      // Ignore storage errors
    }
  };

  const handleTokenUsageClick = () => {
    if (onOpenAnalytics) {
      onOpenAnalytics();
    } else if (onOpenModels) {
      onOpenModels();
    }
    onClose();
  };

  const isAdmin = userRole === 'admin';
  const effectiveActive = isAdmin || Boolean(isAccountActive);
  const roleLabel = formatRoleLabel(userRole);

  return (
    <div
      ref={popoverRef}
      role="dialog"
      aria-label="Configuración de cuenta y preferencias"
      className={`absolute z-50 rounded-none cut-corner-sm bg-[#0b0d14] border border-[#232736] border-t-2 border-t-cyber-red shadow-2xl shadow-black/90 p-2.5 text-xs text-gray-200 font-mono max-h-[calc(100vh-2rem)] overflow-y-auto ${
        isCollapsedRail
          ? 'left-full bottom-2 ml-2 w-72'
          : 'bottom-full left-2 right-2 mb-2 sm:left-full sm:right-auto sm:bottom-2 sm:ml-2 sm:mb-0 sm:w-72'
      }`}
    >
      <SettingsPopoverContent
        userName={userName}
        userEmail={userEmail}
        roleLabel={roleLabel}
        isAdmin={isAdmin}
        effectiveActive={effectiveActive}
        devMode={devMode}
        onToggleDevMode={toggleDevMode}
        onTokenUsageClick={handleTokenUsageClick}
        onClose={onClose}
        onOpenAdmin={onOpenAdmin}
        onOpenConnectors={onOpenConnectors}
        onOpenSkills={onOpenSkills}
        onOpenPlans={onOpenPlans}
        onOpenVersions={onOpenVersions}
        onLogout={onLogout}
      />
    </div>
  );
};

export default SettingsPopover;
