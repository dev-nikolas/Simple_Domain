import React, { useEffect, useState } from 'react';
import { AlertCircle, AlertTriangle, Cloud, Save, ShieldCheck, X } from 'lucide-react';
import type { ControlPlaneUser, UserRole } from '../../../services/controlPlaneService';
import { getUserRbacPermissions, updateUserRbacPermissions } from '../../../services/rbacAndAuditApi';
import type { RbacRole, ToolPermissions } from '../../../types/rbacAndAudit';
import { Button, Input, Select, Skeleton } from '../../../components/ui';

interface AdminUserDetailDrawerProps {
  user: ControlPlaneUser | null;
  currentUserId: string;
  onClose: () => void;
  onRoleChange: (user: ControlPlaneUser, role: UserRole) => void;
  onUpdateCloudAccess: (user: ControlPlaneUser, cloudAccess: boolean) => Promise<boolean>;
  onUpdated?: () => void;
}

const PERMISSION_ITEMS: Array<{
  key: keyof ToolPermissions;
  label: string;
  desc: string;
  risk: 'low' | 'medium' | 'high';
}> = [
  { key: 'read', label: 'Lectura de archivos y documentos', desc: 'Consultar carpetas autorizadas y documentos locales.', risk: 'low' },
  { key: 'write', label: 'Crear y editar archivos', desc: 'Modificar archivos dentro del espacio de trabajo permitido.', risk: 'medium' },
  { key: 'shell', label: 'Ejecutar comandos en el equipo', desc: 'Acceso a terminal y scripts del sistema · riesgo alto.', risk: 'high' },
  { key: 'network', label: 'Acceso a red e internet', desc: 'Realizar peticiones web, ping o escaneos · riesgo alto.', risk: 'high' },
];

export const AdminUserDetailDrawer: React.FC<AdminUserDetailDrawerProps> = ({
  user,
  currentUserId,
  onClose,
  onRoleChange,
  onUpdateCloudAccess,
  onUpdated,
}) => {
  const [rbacRole, setRbacRole] = useState<RbacRole>('user');
  const [allowedModelsText, setAllowedModelsText] = useState('*');
  const [perms, setPerms] = useState<ToolPermissions>({ read: true, write: false, shell: false, network: false });
  const [cloudAccess, setCloudAccess] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setCloudAccess(Boolean(user.cloudAccess));
    setMsg(null);
    setError(null);
    setLoading(true);
    getUserRbacPermissions(user.id)
      .then((p) => {
        setRbacRole(p.role);
        setAllowedModelsText((p.allowedModels || ['*']).join(', '));
        setPerms(p.toolPermissions);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'No se pudieron cargar los permisos'))
      .finally(() => setLoading(false));
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [user, onClose]);

  if (!user) return null;
  const isSelf = user.id === currentUserId;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setMsg(null);
    try {
      if (cloudAccess !== Boolean(user.cloudAccess)) {
        await onUpdateCloudAccess(user, cloudAccess);
      }
      const models = allowedModelsText.split(',').map((s) => s.trim()).filter(Boolean);
      await updateUserRbacPermissions(user.id, {
        role: rbacRole,
        allowedModels: models.length > 0 ? models : ['*'],
        toolPermissions: perms,
      });
      setMsg('Permisos guardados correctamente.');
      onUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar permisos');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex justify-end" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Permisos de ${user.name}`}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md h-full bg-relic-surface-1 border-l border-relic-border-strong p-6 overflow-y-auto space-y-6 font-sans text-relic-text"
      >
        <div className="flex items-start justify-between gap-3 border-b border-relic-border pb-4">
          <div className="min-w-0 space-y-1">
            <h2 className="text-base font-semibold text-relic-text truncate">{user.name}</h2>
            <p className="text-xs font-mono text-relic-muted truncate">{user.email}</p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            iconOnly
            onClick={onClose}
            aria-label="Cerrar panel de permisos"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </Button>
        </div>

        <form onSubmit={(e) => void handleSave(e)} className="space-y-6">
          <Select
            label="Rol de cuenta"
            value={user.role}
            disabled={isSelf}
            hint={isSelf ? 'No puedes cambiar el rol de tu propia sesión.' : undefined}
            onChange={(e) => onRoleChange(user, e.target.value as UserRole)}
            options={[
              { value: 'user', label: 'Usuario estándar (user)' },
              { value: 'analyst', label: 'Analista (analyst)' },
              { value: 'admin', label: 'Administrador (admin)' },
            ]}
          />

          <label className="flex items-start justify-between gap-3 p-4 rounded-card bg-relic-surface-2 cursor-pointer">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-medium text-relic-text">
                <Cloud className="w-4 h-4 text-relic-muted shrink-0" aria-hidden="true" />
                <span>Acceso a modelos Cloud</span>
              </div>
              <p className="text-xs text-relic-muted">
                Permite usar proveedores externos (Gemini, Claude, OpenAI) asignados.
              </p>
            </div>
            <input
              type="checkbox"
              checked={cloudAccess || user.role === 'admin'}
              disabled={user.role === 'admin'}
              onChange={(e) => setCloudAccess(e.target.checked)}
              className="mt-1 accent-relic-accent"
            />
          </label>

          <Input
            label="Modelos permitidos (* = todos)"
            type="text"
            value={allowedModelsText}
            onChange={(e) => setAllowedModelsText(e.target.value)}
            placeholder="* o nombres separados por coma"
            className="font-mono"
          />

          <div className="space-y-3">
            <h3 className="text-xs font-medium text-relic-muted">
              Permisos de herramientas en el chat
            </h3>
            {loading ? (
              <div className="space-y-2" aria-label="Cargando permisos">
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            ) : (
              <div className="space-y-2">
                {PERMISSION_ITEMS.map((item) => {
                  const isHighRiskEnabled = item.risk === 'high' && perms[item.key];
                  return (
                    <label
                      key={item.key}
                      className={`flex items-start justify-between gap-3 p-3 rounded-card cursor-pointer transition-colors duration-base ease-standard ${
                        isHighRiskEnabled
                          ? 'bg-relic-warn-subtle'
                          : 'bg-relic-surface-2 hover:bg-relic-surface-hover'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-sm font-medium text-relic-text">
                          {item.risk === 'high' && (
                            <AlertTriangle className="w-4 h-4 text-relic-warn shrink-0" aria-hidden="true" />
                          )}
                          <span>{item.label}</span>
                        </div>
                        <p className="text-xs text-relic-muted">{item.desc}</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={perms[item.key]}
                        onChange={(e) => setPerms((p) => ({ ...p, [item.key]: e.target.checked }))}
                        className="mt-1 accent-relic-accent"
                      />
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {error && (
            <div role="alert" className="flex items-center gap-2 text-xs text-relic-danger">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {msg && (
            <div role="status" className="flex items-center gap-2 text-xs text-relic-ok">
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{msg}</span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-4 border-t border-relic-border">
            <Button variant="secondary" size="sm" onClick={onClose}>
              Cerrar
            </Button>
            <Button type="submit" variant="primary" size="sm" loading={saving} disabled={loading}>
              {!saving && <Save className="w-4 h-4" aria-hidden="true" />}
              <span>Guardar cambios</span>
            </Button>
          </div>
        </form>
      </aside>
    </div>
  );
};
