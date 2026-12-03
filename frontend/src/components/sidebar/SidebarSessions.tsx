/**
 * Simple Domain — Sección de Sesiones / Chats dentro del Offcanvas
 * Principio de Responsabilidad Única y Composición.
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
    <div className="flex-1 min-h-0 flex flex-col pt-3 border-t border-[#232736] font-mono text-xs">
      <div className="flex items-center justify-between px-2 pb-2 text-[10px] text-gray-400 uppercase tracking-wider shrink-0">
        <span className="flex items-center space-x-1 font-bold text-cyber-red">
          <MessageSquare className="w-3 h-3" />
          <span>SESIONES // CHAT</span>
        </span>
        <span className="text-[9px] text-gray-500 font-bold font-mono">
          {conversations.length} {conversations.length === 1 ? 'ACTIVA' : 'ACTIVAS'}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 custom-scrollbar">
        {conversations.length === 0 ? (
          <div className="px-2 py-4 text-[10px] text-gray-500 text-center">
            Sin sesiones activas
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
