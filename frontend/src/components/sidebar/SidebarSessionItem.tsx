/**
 * Simple Domain — Elemento de Conversación en la Barra Lateral (Material 3 Dark)
 */

import React, { useState } from 'react';
import { Clock, Trash2, Edit2, Check, X } from 'lucide-react';
import { Conversation } from '../../types/conversations';

interface SidebarSessionItemProps {
  conversation: Conversation;
  isActive: boolean;
  onSelect: (c: Conversation) => void;
  onDelete?: (id: string, title: string) => void;
  onRename?: (id: string, newTitle: string) => void;
}

export const SidebarSessionItem: React.FC<SidebarSessionItemProps> = ({
  conversation: c,
  isActive,
  onSelect,
  onDelete,
  onRename,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editingTitle, setEditingTitle] = useState(c.title);

  const startEditing = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsEditing(true);
    setEditingTitle(c.title);
  };

  const saveEditing = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = editingTitle.trim();
    if (trimmed && onRename) onRename(c.id, trimmed);
    setIsEditing(false);
  };

  const cancelEditing = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsEditing(false);
  };

  return (
    <div
      onClick={() => !isEditing && onSelect(c)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (!isEditing && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onSelect(c); }
      }}
      className={`w-full text-left px-3 py-2 transition-colors rounded-xl border cursor-pointer group relative font-sans focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface-alt ${
        isActive
          ? 'bg-accent-muted/15 border-accent/40 text-white font-medium'
          : 'bg-transparent border-transparent text-gray-300 hover:text-white hover:bg-white/[0.05]'
      }`}
    >
      {isEditing ? (
        <form onSubmit={saveEditing} className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <input
            type="text"
            value={editingTitle}
            onChange={(e) => setEditingTitle(e.target.value)}
            autoFocus
            aria-label="Editar título de conversación"
            onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setIsEditing(false); } }}
            className="flex-1 bg-canvas border border-accent/60 px-2 py-1 text-xs text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring rounded-lg"
          />
          <button type="submit" className="p-1 text-accent-hover hover:text-white cursor-pointer rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface-alt" title="Guardar título" aria-label="Guardar título">
            <Check className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={cancelEditing} className="p-1 text-gray-400 hover:text-white cursor-pointer rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface-alt" title="Cancelar" aria-label="Cancelar edición">
            <X className="w-3.5 h-3.5" />
          </button>
        </form>
      ) : (
        <>
          <div className="flex items-center justify-between gap-1.5">
            <div className="text-[13px] truncate flex-1" onDoubleClick={startEditing} title="Doble clic para renombrar">
              {c.title}
            </div>
            <div className="flex items-center opacity-0 group-hover:opacity-100 transition-opacity">
              {onRename && (
                <button
                  onClick={startEditing}
                  className="p-1 text-gray-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface-alt"
                  title="Renombrar conversación"
                  aria-label={`Renombrar sesión ${c.title}`}
                >
                  <Edit2 className="w-3 h-3" />
                </button>
              )}
              {onDelete && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(c.id, c.title);
                  }}
                  className="p-1 text-gray-400 hover:text-accent-hover rounded-lg hover:bg-white/10 transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface-alt"
                  title="Eliminar conversación"
                  aria-label={`Eliminar sesión ${c.title}`}
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between mt-1 text-[11px] text-gray-500">
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3" />
              <span>{new Date(c.updated_at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}</span>
            </span>
            {c.message_count !== undefined && (
              <span>{c.message_count} msg</span>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default SidebarSessionItem;
