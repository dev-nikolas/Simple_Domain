import { Conversation } from '../../types/conversations';
import { ControlPlaneUser } from '../../services/controlPlaneService';

export interface SidebarProps {
  isOpen: boolean;
  onOpen?: () => void;
  onClose: () => void;
  conversations?: Conversation[];
  activeConversationId?: string | null;
  onSelectConversation?: (conversation: Conversation) => void;
  onNewConversation?: () => void;
  onOpenModels?: () => void;
  installedModelsCount?: number;
  onOpenConnectors?: () => void;
  onOpenSkills?: () => void;
  onOpenAdmin?: () => void;
  onOpenServers?: () => void;
  onOpenAnalytics?: () => void;
  onLogout?: () => void;
  onDeleteConversation?: (conversationId: string, title: string) => void;
  onRenameConversation?: (conversationId: string, newTitle: string) => void;
  currentUser?: ControlPlaneUser | null;
  userName?: string;
  userEmail?: string;
  userRole?: ControlPlaneUser['role'] | string;
  isAccountActive?: boolean;
}

export function formatRoleLabel(role?: ControlPlaneUser['role'] | string): string {
  if (role === 'admin') return 'ADMINISTRADOR';
  if (role === 'analyst') return 'ANALISTA';
  if (role === 'user') return 'OPERADOR';
  return 'USUARIO';
}

export function getInitials(name: string, role?: ControlPlaneUser['role'] | string): string {
  if (role === 'admin') return 'AD';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'US';
  if (parts.length === 1) {
    const first = parts[0] || 'U';
    return `${first.charAt(0)}${(first.charAt(1) || first.charAt(0))}`.toUpperCase();
  }
  return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
}

export type SidebarNavId = 'models' | 'connectors' | 'skills' | 'admin' | 'users' | 'audit' | 'servers' | 'analytics' | 'config' | 'profile';

export interface SidebarNavItem {
  id: SidebarNavId;
  label: string;
  onClick?: () => void;
  visible?: boolean;
  badge?: string | number;
}

export interface UserMenuAction {
  id: 'models' | 'analytics' | 'admin' | 'connectors' | 'skills' | 'config' | 'profile' | 'logout';
  label: string;
  onClick?: () => void;
  visible?: boolean;
  tone?: 'default' | 'danger';
}

export interface SidebarIdentity {
  name: string;
  email?: string;
  initials: string;
  roleLabel?: string;
  isAdmin?: boolean;
  showAccountStatus?: boolean;
  isAccountActive?: boolean;
}
