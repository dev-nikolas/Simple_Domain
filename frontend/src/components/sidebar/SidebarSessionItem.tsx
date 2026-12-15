/**
 * Simple Domain — Elemento de Conversación en la Barra Lateral
 */

import React, { useState } from 'react';
import { Check, Edit2, Trash2, X } from 'lucide-react';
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

  const time = new Date(c.updated_at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  const metaTitle = `${c.title} · ${time} · ${c.message_count ?? 0} msg`;

  return (
    <div
      onClick={() => !isEditing && onSelect(c)}
      role="button"
      tabIndex={0}
      title={isEditing ? undefined : metaTitle}
      onKeyDown={(e) => {
        if (!isEditing && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onSelect(c); }
      }}
      className={`group relative w-full text-left min-h-[36px] px-3 py-2 rounded-control cursor-pointer font-sans transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-relic-bg ${
        isActive
          ? 'bg-relic-surface-2 text-relic-text font-medium'
          : 'text-relic-muted hover:text-relic-text hover:bg-relic-surface-2/60'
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
            className="flex-1 min-w-0 bg-relic-bg border border-relic-border px-2 py-1 text-xs text-relic-text focus:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent rounded-control"
          />
          <button type="submit" className="p-1 text-relic-muted hover:text-relic-text cursor-pointer rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-relic-bg" title="Guardar título" aria-label="Guardar título">
            <Check className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={cancelEditing} className="p-1 text-relic-muted hover:text-relic-text cursor-pointer rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-relic-bg" title="Cancelar" aria-label="Cancelar edición">
            <X className="w-3.5 h-3.5" />
          </button>
        </form>
      ) : (
        <div className="flex items-center gap-2 min-w-0">
          <div className="text-sm truncate flex-1 min-w-0 pr-8" onDoubleClick={startEditing} title="Doble clic para renombrar">
            {c.title}
          </div>
          {isActive && <span className="w-1.5 h-1.5 rounded-full bg-relic-accent shrink-0 opacity-100 group-hover:opacity-0 group-focus-within:opacity-0 transition-opacity" aria-hidden="true" />}
          <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
            <div className={`flex items-center gap-0.5 rounded-control px-0.5 ${isActive ? 'bg-relic-surface-2' : 'bg-relic-surface-1 group-hover:bg-relic-surface-2'}`}>
              {onRename && (
                <button
                  onClick={startEditing}
                  className="p-1 text-relic-muted hover:text-relic-text rounded-control hover:bg-relic-surface-hover transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-relic-bg"
                  title="Renombrar conversación"
                  aria-label={`Renombrar sesión ${c.title}`}
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
              )}
              {onDelete && (
                <button
                  onClick={(e) => { e.stopPropagation(); onDelete(c.id, c.title); }}
                  className="p-1 text-relic-muted hover:text-relic-text rounded-control hover:bg-relic-surface-hover transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-offset-2 focus-visible:ring-offset-relic-bg"
                  title="Eliminar conversación"
                  aria-label={`Eliminar sesión ${c.title}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SidebarSessionItem;
