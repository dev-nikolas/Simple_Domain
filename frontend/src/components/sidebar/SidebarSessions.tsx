/**
 * Simple Domain — Sección de Conversaciones dentro del Offcanvas (Material 3 Dark)
 */

import React from 'react';
import { MessageSquare } from 'lucide-react';
import { Conversation } from '../../types/conversations';
import { SidebarSessionItem } from './SidebarSessionItem';

interface SidebarSessionsProps {
  conversations: Conversation[];
  activeId: string | null;
  onSelect: (conv: Conversation) => void;
  onNew?: () => void;
  onDelete?: (convId: string, title: string) => void;
  onRename?: (convId: string, newTitle: string) => void;
}

export const SidebarSessions: React.FC<SidebarSessionsProps> = ({
  conversations,
  activeId,
  onSelect,
  onDelete,
  onRename,
}) => {
  return (
    <div className="flex-1 min-h-0 flex flex-col pt-3 border-t border-white/10 font-sans text-xs">
      <div className="flex items-center justify-between px-2.5 pb-2 text-[11px] font-medium text-gray-400 shrink-0">
        <span className="flex items-center gap-1.5">
          <MessageSquare className="w-3.5 h-3.5 text-gray-500" />
          <span>Recientes</span>
        </span>
        <span className="text-[11px] text-gray-500">{conversations.length}</span>
      </div>

      <div className="flex-1 overflow-y-auto space-y-1 pr-0.5 custom-scrollbar">
        {conversations.length === 0 ? (
          <div className="px-3 py-6 text-xs text-gray-500 text-center">
            Sin conversaciones recientes
          </div>
        ) : (
          conversations.map((c) => (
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
