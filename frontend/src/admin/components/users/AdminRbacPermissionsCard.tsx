import React, { useEffect, useState } from 'react';
import { AlertCircle, AlertTriangle, Lock, Save, ShieldCheck } from 'lucide-react';
import type { ControlPlaneUser } from '../../../services/controlPlaneService';
import { getUserRbacPermissions, updateUserRbacPermissions } from '../../../services/rbacAndAuditApi';
import type { RbacRole, ToolPermissions } from '../../../types/rbacAndAudit';
import { Button, Card, Input, Select } from '../../../components/ui';

interface AdminRbacPermissionsCardProps {
  users: ControlPlaneUser[];
  onUpdated?: () => void;
}

const TOOL_PERMISSION_META: Array<{
  key: keyof ToolPermissions;
  title: string;
  desc: string;
  highRisk?: boolean;
}> = [
  { key: 'read', title: 'Lectura de archivos', desc: 'Consultar documentos y carpetas autorizadas.' },
  { key: 'write', title: 'Modificar archivos', desc: 'Crear o editar archivos en el espacio de trabajo.' },
  { key: 'shell', title: 'Ejecutar comandos en el equipo', desc: 'Riesgo alto: permite correr scripts del sistema.', highRisk: true },
  { key: 'network', title: 'Acceso a red e internet', desc: 'Riesgo alto: peticiones web y diagnósticos de red.', highRisk: true },
];

export const AdminRbacPermissionsCard: React.FC<AdminRbacPermissionsCardProps> = ({ users, onUpdated }) => {
  const [selectedUserId, setSelectedUserId] = useState('');
  const [role, setRole] = useState<RbacRole>('user');
  const [allowedModelsText, setAllowedModelsText] = useState('*');
  const [perms, setPerms] = useState<ToolPermissions>({ read: true, write: false, shell: false, network: false });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedUserId && users.length > 0) setSelectedUserId(users[0].id);
  }, [users, selectedUserId]);

  useEffect(() => {
    if (!selectedUserId) return;
    setError(null);
    setMsg(null);
    getUserRbacPermissions(selectedUserId)
      .then((p) => {
        setRole(p.role);
        setAllowedModelsText((p.allowedModels || ['*']).join(', '));
        setPerms(p.toolPermissions);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Error cargando política RBAC'));
  }, [selectedUserId]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserId) return;
    setSaving(true);
    setError(null);
    setMsg(null);
    try {
      const models = allowedModelsText.split(',').map((s) => s.trim()).filter(Boolean);
      await updateUserRbacPermissions(selectedUserId, {
        role,
        allowedModels: models.length > 0 ? models : ['*'],
        toolPermissions: perms,
      });
      setMsg('Política RBAC actualizada.');
      onUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error guardando RBAC');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card surface={1} padding="md" className="space-y-6">
      <div className="flex items-start gap-3 border-b border-relic-border pb-4">
        <Lock className="w-4 h-4 text-relic-muted mt-1 shrink-0" aria-hidden="true" />
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-relic-text">
            Permisos de herramientas y modelos
          </h2>
          <p className="text-sm text-relic-muted">
            Define qué modelos y capacidades puede usar cada cuenta en el chat.
          </p>
        </div>
      </div>

      <form onSubmit={(e) => void handleSave(e)} className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Select
            label="Usuario"
            value={selectedUserId}
            onChange={(e) => setSelectedUserId(e.target.value)}
            options={users.map((u) => ({ value: u.id, label: `${u.name} (${u.email})` }))}
          />

          <Select
            label="Nivel de acceso"
            value={role}
            onChange={(e) => setRole(e.target.value as RbacRole)}
            options={[
              { value: 'user', label: 'Usuario estándar' },
              { value: 'operator', label: 'Operador' },
              { value: 'admin', label: 'Administrador' },
            ]}
          />

          <Input
            label="Modelos permitidos (* = todos)"
            type="text"
            value={allowedModelsText}
            onChange={(e) => setAllowedModelsText(e.target.value)}
            placeholder="* o IDs separados por coma"
            className="font-mono"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {TOOL_PERMISSION_META.map((item) => {
            const isHighRiskEnabled = Boolean(item.highRisk && perms[item.key]);
            return (
              <label
                key={item.key}
                className={`flex items-start justify-between gap-3 rounded-card p-4 cursor-pointer transition-colors duration-base ease-standard ${
                  isHighRiskEnabled
                    ? 'bg-relic-warn-subtle'
                    : 'bg-relic-surface-2 hover:bg-relic-surface-hover'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-medium text-relic-text">
                    {item.highRisk && (
                      <AlertTriangle className="w-4 h-4 text-relic-warn shrink-0" aria-hidden="true" />
                    )}
                    <span>{item.title}</span>
                  </div>
                  <p className="text-xs text-relic-muted">{item.desc}</p>
                </div>
                <input
                  type="checkbox"
                  checked={perms[item.key]}
                  onChange={(e) => setPerms((prev) => ({ ...prev, [item.key]: e.target.checked }))}
                  className="mt-1 accent-relic-accent"
                />
              </label>
            );
          })}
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

        <div className="flex justify-end">
          <Button type="submit" variant="primary" size="sm" loading={saving}>
            {!saving && <Save className="w-4 h-4" aria-hidden="true" />}
            <span>Guardar política</span>
          </Button>
        </div>
      </form>
    </Card>
  );
};
