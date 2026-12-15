/**
 * Simple Domain — Sección de Conversaciones dentro del Offcanvas
 */

import React from 'react';
import { Conversation } from '../../types/conversations';
import { SidebarSessionItem } from './SidebarSessionItem';

interface SidebarSessionsProps {
  conversations: Conversation[];
  activeId: string | null;
  onSelect: (conv: Conversation) => void;
  onNew?: () => void;
  onDelete?: (convId: string, title: string) => void;
  onRename?: (convId: string, newTitle: string) => void;
  searchQuery?: string;
}

export const SidebarSessions: React.FC<SidebarSessionsProps> = ({
  conversations,
  activeId,
  onSelect,
  onDelete,
  onRename,
  searchQuery = '',
}) => {
  const q = searchQuery.trim().toLowerCase();
  const filtered = q
    ? conversations.filter((c) => (c.title || '').toLowerCase().includes(q))
    : conversations;

  return (
    <div className="flex-1 min-h-0 flex flex-col pt-2 font-sans text-xs">
      <div className="flex items-center justify-between px-2 pb-2 text-xs font-medium text-relic-muted shrink-0">
        <span>Recientes</span>
        <span className="text-xs text-relic-muted">{filtered.length}</span>
      </div>

      <div className="flex-1 overflow-y-auto space-y-0.5 pr-0.5 custom-scrollbar">
        {filtered.length === 0 ? (
          <div className="px-3 py-6 text-xs text-relic-muted text-center">
            {q ? 'Sin coincidencias' : 'Sin conversaciones recientes'}
          </div>
        ) : (
          filtered.map((c) => (
            <SidebarSessionItem
              key={c.id}
              conversation={c}
              isActive={c.id === activeId}
              onSelect={onSelect}
              onDelete={onDelete}
              onRename={onRename}
            />
          ))
        )}
      </div>
    </div>
  );
};

export default SidebarSessions;
