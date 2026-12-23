import React, { useEffect, useState } from 'react';
import { Coins, KeyRound, MoreHorizontal, Shield, Trash2, UserCheck, UserX } from 'lucide-react';
import { ControlPlaneUser } from '../../../services/controlPlaneService';
import { Badge, Button } from '../../../components/ui';

interface AdminUsersTableContentProps {
  users: ControlPlaneUser[];
  currentUserId: string;
  onOpenDetail: (user: ControlPlaneUser) => void;
  onOpenQuota: (user: ControlPlaneUser) => void;
  onOpenEdit: (user: ControlPlaneUser) => void;
  onToggleActive: (user: ControlPlaneUser) => void;
  onRequestDelete: (user: ControlPlaneUser) => void;
}

function getInitials(name: string, email: string): string {
  const src = (name || email || 'U').trim();
  const parts = src.split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return src.slice(0, 2).toUpperCase();
}

function formatActivity(iso?: string): string {
  if (!iso) return 'Sin registro';
  const diffMs = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 0) return 'Reciente';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 2) return 'Ahora';
  if (mins < 60) return `Hace ${mins} min`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `Hace ${hrs} h`;
  return new Date(iso).toLocaleDateString();
}

const ROLE_LABELS: Record<string, string> = {
  admin: 'Admin',
  analyst: 'Analista',
  operator: 'Operador',
  user: 'Usuario',
};

export const AdminUsersTableContent: React.FC<AdminUsersTableContentProps> = ({
  users,
  currentUserId,
  onOpenDetail,
  onOpenQuota,
  onOpenEdit,
  onToggleActive,
  onRequestDelete,
}) => {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  useEffect(() => {
    const close = () => setOpenMenuId(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, []);

  return (
    <div className="overflow-x-auto" data-testid="admin-users-table">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-relic-border text-xs text-relic-muted">
          <tr>
            <th className="px-4 py-3 font-medium">Usuario</th>
            <th className="px-4 py-3 font-medium">Rol</th>
            <th className="px-4 py-3 font-medium">Cuota de tokens</th>
            <th className="px-4 py-3 font-medium">Última actividad</th>
            <th className="px-4 py-3 font-medium">Estado</th>
            <th className="px-4 py-3 font-medium text-right">Acciones</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-relic-border">
          {users.length === 0 ? (
            <tr>
              <td colSpan={6} className="px-4 py-8 text-center">
                <p className="text-sm font-medium text-relic-text">No se encontraron usuarios</p>
                <p className="text-xs text-relic-muted mt-1">
                  Prueba ajustando el buscador o crea una cuenta nueva.
                </p>
              </td>
            </tr>
          ) : (
            users.map((u) => {
              const isSelf = u.id === currentUserId;
              const isMenuOpen = openMenuId === u.id;
              return (
                <tr
                  key={u.id}
                  onClick={() => onOpenDetail(u)}
                  className="hover:bg-relic-surface-2 transition-colors duration-base ease-standard cursor-pointer"
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-control bg-relic-surface-2 flex items-center justify-center text-xs font-semibold text-relic-text shrink-0">
                        {getInitials(u.name, u.email)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-relic-text truncate">{u.name}</span>
                          {isSelf && <Badge tone="neutral">Tu sesión</Badge>}
                        </div>
                        <div className="text-xs font-mono text-relic-muted truncate">{u.email}</div>
                      </div>
                    </div>
                  </td>

                  <td className="px-4 py-3">
                    <Badge tone="neutral">{ROLE_LABELS[u.role] || u.role}</Badge>
                  </td>

                  <td className="px-4 py-3 whitespace-nowrap">
                    {u.tokenLimit != null ? (
                      <span className="font-mono text-xs text-relic-text tabular-nums">
                        {u.tokenLimit.toLocaleString()} máx.
                      </span>
                    ) : (
                      <span className="text-xs text-relic-muted">Sin límite</span>
                    )}
                  </td>

                  <td className="px-4 py-3 text-xs text-relic-muted whitespace-nowrap">
                    {formatActivity(u.lastSeenAt || u.createdAt)}
                  </td>

                  <td className="px-4 py-3 whitespace-nowrap">
                    {!u.activeAccount ? (
                      <Badge tone="danger">Inactiva</Badge>
                    ) : (
                      <span className="text-xs text-relic-muted" aria-label="Cuenta activa">
                        —
                      </span>
                    )}
                  </td>

                  <td className="px-4 py-3 text-right relative" onClick={(e) => e.stopPropagation()}>
                    <Button
                      variant={isMenuOpen ? 'secondary' : 'ghost'}
                      size="sm"
                      iconOnly
                      aria-haspopup="menu"
                      aria-expanded={isMenuOpen}
                      aria-label={`Acciones para ${u.name}`}
                      onClick={() => setOpenMenuId(isMenuOpen ? null : u.id)}
                    >
                      <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
                    </Button>

                    {isMenuOpen && (
                      <div
                        role="menu"
                        className="absolute right-4 top-12 w-52 rounded-card bg-relic-surface-2 border border-relic-border-strong py-1 shadow-cyber-panel z-40 text-left text-sm"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => { setOpenMenuId(null); onOpenDetail(u); }}
                          className="w-full min-h-[36px] flex items-center gap-2 px-3 py-2 hover:bg-relic-surface-hover text-relic-text cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-inset"
                        >
                          <Shield className="w-4 h-4 text-relic-muted shrink-0" aria-hidden="true" />
                          <span>Permisos y rol</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => { setOpenMenuId(null); onOpenQuota(u); }}
                          className="w-full min-h-[36px] flex items-center gap-2 px-3 py-2 hover:bg-relic-surface-hover text-relic-text cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-inset"
                        >
                          <Coins className="w-4 h-4 text-relic-muted shrink-0" aria-hidden="true" />
                          <span>Ajustar tokens</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => { setOpenMenuId(null); onOpenEdit(u); }}
                          className="w-full min-h-[36px] flex items-center gap-2 px-3 py-2 hover:bg-relic-surface-hover text-relic-text cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-inset"
                        >
                          <KeyRound className="w-4 h-4 text-relic-muted shrink-0" aria-hidden="true" />
                          <span>Editar cuenta</span>
                        </button>

                        {!isSelf && (
                          <div className="my-1 pt-1 border-t border-relic-border">
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => { setOpenMenuId(null); onToggleActive(u); }}
                              className="w-full min-h-[36px] flex items-center gap-2 px-3 py-2 hover:bg-relic-surface-hover text-relic-text cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-inset"
                            >
                              {u.activeAccount ? (
                                <UserX className="w-4 h-4 text-relic-muted shrink-0" aria-hidden="true" />
                              ) : (
                                <UserCheck className="w-4 h-4 text-relic-muted shrink-0" aria-hidden="true" />
                              )}
                              <span>{u.activeAccount ? 'Desactivar cuenta' : 'Activar cuenta'}</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => { setOpenMenuId(null); onRequestDelete(u); }}
                              className="w-full min-h-[36px] flex items-center gap-2 px-3 py-2 hover:bg-relic-danger-subtle text-relic-danger cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-relic-accent focus-visible:ring-inset"
                            >
                              <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                              <span>Eliminar usuario</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
};
