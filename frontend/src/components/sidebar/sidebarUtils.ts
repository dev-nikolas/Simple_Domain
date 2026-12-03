/**
 * Simple Domain — Utilidades y Tipos Compartidos de Sidebar
 */

import { Conversation } from '../../types/conversations';
import { ControlPlaneUser } from '../../services/controlPlaneService';

export interface SidebarProps {
  isOpen: boolean;
  onOpen?: () => void;
  onClose: () => void;
  conversations?: Conversation[];
  activeConversationId?: string | null;
  onSelectConversation?: (c: Conversation) => void;
  onNewConversation?: () => void;
  onOpenModels?: () => void;
  installedModelsCount?: number;
  onOpenAbilities?: () => void;
  onOpenMemory?: () => void;
  onOpenPlans?: () => void;
  onOpenVersions?: () => void;
  onOpenAdmin?: () => void;
  onOpenServers?: () => void;
  onOpenAnalytics?: () => void;
  onLogout?: () => void;
  onDeleteConversation?: (id: string, t: string) => void;
  onRenameConversation?: (id: string, newTitle: string) => void;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  currentUser?: ControlPlaneUser | null;
  userName?: string;
  userEmail?: string;
  userRole?: 'admin' | 'analyst' | 'user' | string;
  isAccountActive?: boolean;
}

export function formatRoleLabel(role?: string): string {
  switch (role) {
    case 'admin':
      return 'ADMINISTRADOR';
    case 'analyst':
      return 'ANALISTA';
    case 'user':
    default:
      return 'OPERADOR';
  }
}

export function getInitials(name: string, role?: string): string {
  if (role === 'admin') return 'AD';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'OP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
