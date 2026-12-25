import React, { useEffect, useState } from 'react';
import { Download, FolderLock, Save, ShieldCheck, Upload } from 'lucide-react';
import {
  exportEncryptedBackup,
  getWorkspacePolicy,
  restoreEncryptedBackup,
  updateWorkspacePolicy,
} from '../../../services/runLedgerAndBackupApi';
import type { EncryptedBackupPackage } from '../../../types/runLedgerAndBackup';
import { confirmDialog } from '../../../components/ui/confirmDialog';

export const AdminWorkspaceAndBackupCard: React.FC = () => {
  const [rootsText, setRootsText] = useState('');
  const [blockedText, setBlockedText] = useState('');
  const [requireWorktree, setRequireWorktree] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getWorkspacePolicy()
      .then((p) => {
        setRootsText((p.allowedRoots || []).join('\n'));
        setBlockedText((p.blockedPatterns || []).join(', '));
        setRequireWorktree(p.requireWorktreeForCode);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Error cargando workspace policy'));
  }, []);

  const handleSaveWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMsg(null);
    try {
      const allowedRoots = rootsText.split('\n').map((s) => s.trim()).filter(Boolean);
      const blockedPatterns = blockedText.split(',').map((s) => s.trim()).filter(Boolean);
      await updateWorkspacePolicy({ allowedRoots, blockedPatterns, requireWorktreeForCode: requireWorktree });
      setMsg('Políticas de workspace guardadas.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error guardando políticas');
    }
  };

  const handleExportBackup = async () => {
    setError(null);
    setMsg(null);
    try {
      const pkg = await exportEncryptedBackup();
      const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `relic-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setMsg(`Backup cifrado exportado (SHA-256: ${pkg.sha256.slice(0, 12)}…).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error exportando backup');
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const confirmed = await confirmDialog({
      title: 'Restaurar respaldo',
      message: '¿Restaurar políticas y configuración desde este respaldo cifrado?',
      confirmLabel: 'Restaurar',
    });
    if (!confirmed) return;
    setError(null);
    setMsg(null);
    try {
      const text = await file.text();
      const pkg = JSON.parse(text) as EncryptedBackupPackage;
      await restoreEncryptedBackup(pkg);
      setMsg('Backup restaurado correctamente sin destruir volúmenes.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error restaurando backup');
    }
  };

  return (
    <section className="rounded-2xl bg-surface border border-white/10 p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <FolderLock className="w-4 h-4 text-relic-muted" />
          <div>
            <h2 className="text-sm font-semibold text-white">Sandboxing de Workspaces y Backup/Restore Cifrado</h2>
            <p className="text-xs text-gray-400">Raíces permitidas, exclusiones sensibles y respaldos AES-256-GCM (enc:v2).</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void handleExportBackup()} className="px-3.5 py-1.5 rounded-full bg-surface-elevated border border-white/10 text-xs text-gray-200 hover:text-white flex items-center gap-1.5 cursor-pointer">
            <Download className="w-3.5 h-3.5" />
            <span>Exportar Backup</span>
          </button>
          <label className="px-3.5 py-1.5 rounded-full bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg text-xs font-medium flex items-center gap-1.5 cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            <span>Restaurar Backup</span>
            <input type="file" accept="application/json" onChange={(e) => void handleRestoreFile(e)} className="hidden" />
          </label>
        </div>
      </div>

      <form onSubmit={handleSaveWorkspace} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="block text-xs text-gray-300">Raíces autorizadas (una por línea)</label>
            <textarea rows={3} value={rootsText} onChange={(e) => setRootsText(e.target.value)} placeholder="/app/workspaces" className="w-full rounded-xl bg-canvas border border-white/10 p-2.5 text-xs font-mono text-gray-100" />
          </div>
          <div className="space-y-1">
            <label className="block text-xs text-gray-300">Patrones bloqueados (separados por coma)</label>
            <textarea rows={3} value={blockedText} onChange={(e) => setBlockedText(e.target.value)} className="w-full rounded-xl bg-canvas border border-white/10 p-2.5 text-xs font-mono text-gray-100" />
          </div>
        </div>

        <div className="flex items-center justify-between">
          <label className="inline-flex items-center gap-2 text-xs text-gray-300 cursor-pointer">
            <input type="checkbox" checked={requireWorktree} onChange={(e) => setRequireWorktree(e.target.checked)} className="accent-accent-muted" />
            <span>Exigir git worktree temporal para ediciones de código</span>
          </label>
          <button type="submit" className="px-4 py-2 rounded-full bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg text-xs font-medium flex items-center gap-1.5 cursor-pointer">
            <Save className="w-3.5 h-3.5" />
            <span>Guardar workspace</span>
          </button>
        </div>
      </form>

      {error && <div className="text-xs text-red-300">{error}</div>}
      {msg && (
        <div className="text-xs text-emerald-300 flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>{msg}</span>
        </div>
      )}
    </section>
  );
};
