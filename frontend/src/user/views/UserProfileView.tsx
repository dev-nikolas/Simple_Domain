import React, { useEffect, useState } from 'react';
import { ArrowLeft, KeyRound, Save, Sparkles, User } from 'lucide-react';
import { ActiveSessionDevice, ControlPlaneUser, controlPlaneService, getStoredToken } from '../../services/controlPlaneService';
import { UserProfilePrivacySection } from './UserProfilePrivacySection';

const LOCAL_PROFILE_KEY = 'relic_local_profile';
const CARD_CLS = 'rounded-2xl bg-surface border border-white/10 hover:border-white/20 transition-all duration-200 p-5 sm:p-6';
const INPUT_CLS = 'w-full rounded-xl bg-canvas border border-white/10 focus:border-accent-muted outline-none px-3.5 py-2.5 text-sm text-gray-100 placeholder-gray-500 transition-colors';

interface UserProfileViewProps {
  currentUser: ControlPlaneUser;
  isLocalMode: boolean;
  onUpdateUser?: (user: ControlPlaneUser) => void;
  onBackToChat: () => void;
  onLogout: () => void;
}

function loadLocalProfile(fallback: ControlPlaneUser) {
  try {
    const raw = localStorage.getItem(LOCAL_PROFILE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as { name?: string; language?: string; avatarUrl?: string; systemPrompt?: string };
      return { name: p.name || fallback.name, language: p.language || 'es', avatarUrl: p.avatarUrl || '', systemPrompt: p.systemPrompt || '' };
    }
  } catch { /* fallback */ }
  return { name: fallback.name, language: fallback.language || 'es', avatarUrl: fallback.avatarUrl || '', systemPrompt: '' };
}

function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function getInitials(name: string, email: string): string {
  const src = (name || email || 'U').trim();
  const parts = src.split(/\s+/).filter(Boolean);
  return parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}`.toUpperCase() : src.slice(0, 2).toUpperCase();
}

export const UserProfileView: React.FC<UserProfileViewProps> = ({ currentUser, isLocalMode, onUpdateUser, onBackToChat, onLogout }) => {
  const initial = isLocalMode
    ? loadLocalProfile(currentUser)
    : { name: currentUser.name, language: currentUser.language || 'es', avatarUrl: currentUser.avatarUrl || '', systemPrompt: '' };
  const [name, setName] = useState(initial.name);
  const [language, setLanguage] = useState(initial.language);
  const [avatarUrl, setAvatarUrl] = useState(initial.avatarUrl);
  const [systemPrompt, setSystemPrompt] = useState(initial.systemPrompt);
  const [cfgMeta, setCfgMeta] = useState<{ enableRelicAgent: boolean; maxTokens: number }>({ enableRelicAgent: true, maxTokens: 2048 });
  const [emailVerified, setEmailVerified] = useState<boolean>(Boolean(currentUser.emailVerified));
  const [sessions, setSessions] = useState<ActiveSessionDevice[]>([]);
  const [currPwd, setCurrPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [deletePwd, setDeletePwd] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const hasCloud = !isLocalMode && Boolean(getStoredToken());

  useEffect(() => {
    if (!hasCloud) return;
    controlPlaneService.getUserProfile().then((res) => {
      setName(res.user.name || currentUser.name);
      setLanguage(res.user.language || 'es');
      setAvatarUrl(res.user.avatarUrl || '');
      setEmailVerified(Boolean(res.user.emailVerified));
      setSessions(Array.isArray(res.sessions) ? res.sessions : []);
    }).catch(() => undefined);
    controlPlaneService.getUserConfig().then((cfg) => {
      setSystemPrompt(cfg.systemPrompt ?? '');
      setCfgMeta({ enableRelicAgent: Boolean(cfg.enableRelicAgent), maxTokens: typeof cfg.maxTokens === 'number' ? cfg.maxTokens : 2048 });
    }).catch(() => undefined);
  }, [hasCloud, currentUser.name]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    if (isLocalMode) {
      localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify({ name, language, avatarUrl, systemPrompt }));
      onUpdateUser?.({ ...currentUser, name, language, avatarUrl: avatarUrl || null });
      setStatusMsg({ type: 'ok', text: 'Perfil guardado localmente en este dispositivo.' });
      return;
    }
    setBusy(true);
    try {
      const updated = await controlPlaneService.updateUserProfile({ name, language, avatarUrl: avatarUrl || null });
      await controlPlaneService.updateUserConfig({ enableRelicAgent: cfgMeta.enableRelicAgent, systemPrompt, maxTokens: cfgMeta.maxTokens }).catch(() => undefined);
      onUpdateUser?.(updated);
      setStatusMsg({ type: 'ok', text: 'Perfil actualizado correctamente.' });
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Error al actualizar el perfil.' });
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasCloud) return;
    if (newPwd !== confirmPwd) return setStatusMsg({ type: 'err', text: 'Las contraseñas nuevas no coinciden.' });
    setBusy(true);
    setStatusMsg(null);
    try {
      onUpdateUser?.(await controlPlaneService.changePassword(currPwd, newPwd));
      setCurrPwd(''); setNewPwd(''); setConfirmPwd('');
      setStatusMsg({ type: 'ok', text: 'Contraseña actualizada.' });
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'No se pudo cambiar la contraseña.' });
    } finally {
      setBusy(false);
    }
  };

  const handleLogoutAll = async () => {
    if (!hasCloud) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      await controlPlaneService.logoutAllDevices();
      setSessions((prev) => prev.filter((s) => s.current));
      setStatusMsg({ type: 'ok', text: 'Se cerraron todas las demás sesiones activas.' });
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'No se pudieron cerrar otras sesiones.' });
    } finally {
      setBusy(false);
    }
  };

  const handleExportData = async () => {
    setStatusMsg(null);
    if (!hasCloud) {
      downloadJson('relic-mis-datos-local.json', {
        exportedAt: new Date().toISOString(),
        mode: 'local',
        profile: { name, language, avatarUrl, systemPrompt, email: currentUser.email },
        sessionsBackup: JSON.parse(localStorage.getItem('relic_sessions_backup') || '[]'),
      });
      return setStatusMsg({ type: 'ok', text: 'Datos locales exportados en JSON.' });
    }
    setBusy(true);
    try {
      downloadJson('relic-mis-datos.json', await controlPlaneService.exportMyData());
      setStatusMsg({ type: 'ok', text: 'Tus datos personales fueron exportados (Ley 1581 de 2012).' });
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'No se pudo exportar tus datos.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    if (!hasCloud) {
      if (!window.confirm('¿Eliminar tu perfil local y salir de este dispositivo?')) return;
      localStorage.removeItem(LOCAL_PROFILE_KEY);
      return onLogout();
    }
    if (!deletePwd.trim()) return setStatusMsg({ type: 'err', text: 'Ingresa tu contraseña para confirmar la eliminación.' });
    if (!window.confirm('Esta acción eliminará permanentemente tu cuenta y datos. ¿Continuar?')) return;
    setBusy(true);
    try {
      await controlPlaneService.deleteMyAccount(deletePwd);
      onLogout();
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'No se pudo eliminar la cuenta.' });
      setBusy(false);
    }
  };

  return (
    <main className="flex-1 overflow-y-auto bg-canvas text-gray-200 p-4 sm:p-8 font-sans">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div className="flex items-center gap-3.5">
            <button type="button" onClick={onBackToChat} className="px-4 py-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-xs font-medium text-gray-200 hover:text-white flex items-center gap-2 transition-all duration-200 cursor-pointer">
              <ArrowLeft className="w-3.5 h-3.5 text-accent-soft" />
              <span>Volver al chat</span>
            </button>
            <div>
              <h1 className="text-xl sm:text-2xl font-semibold text-white tracking-tight flex items-center gap-2.5">
                <User className="w-5 h-5 text-accent-soft" />
                <span>Mi Perfil y Privacidad</span>
              </h1>
              <p className="text-xs sm:text-sm text-gray-400 mt-0.5">Datos personales, instrucciones base, sesiones y derechos Ley 1581 de 2012.</p>
            </div>
          </div>
          <span className="px-3 py-1 rounded-full text-xs font-medium border border-white/10 bg-surface text-gray-300">
            {isLocalMode ? 'Modo Local' : emailVerified ? 'Correo verificado' : 'Modo Nube'}
          </span>
        </div>

        {statusMsg && (
          <div role="alert" className={`p-4 rounded-2xl border text-xs sm:text-sm ${statusMsg.type === 'ok' ? 'bg-emerald-950/30 border-emerald-500/30 text-emerald-200' : 'bg-red-950/40 border-red-500/40 text-red-200'}`}>
            {statusMsg.text}
          </div>
        )}

        <form onSubmit={handleSaveProfile} className={`${CARD_CLS} space-y-5`}>
          <div className="flex items-center gap-4 pb-4 border-b border-white/10">
            {avatarUrl ? (
              <img src={avatarUrl} alt={name || currentUser.email} className="w-14 h-14 rounded-full object-cover border border-white/15 shrink-0" />
            ) : (
              <div className="w-14 h-14 rounded-full bg-gradient-to-br from-accent-muted to-red-950 border border-white/15 flex items-center justify-center text-lg font-semibold text-white shrink-0">
                {getInitials(name, currentUser.email)}
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-white truncate">{name || currentUser.name}</h2>
              <p className="text-xs font-mono text-gray-400 truncate">{currentUser.email}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">Nombre</label>
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} className={INPUT_CLS} required />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">Idioma</label>
              <select value={language} onChange={(e) => setLanguage(e.target.value)} className={INPUT_CLS}>
                <option value="es">Español (es)</option>
                <option value="en">English (en)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">URL de Avatar</label>
              <input type="url" value={avatarUrl} onChange={(e) => setAvatarUrl(e.target.value)} placeholder="https://..." className={INPUT_CLS} />
            </div>
          </div>

          <div className="space-y-1.5 pt-1">
            <label htmlFor="profile-system-prompt" className="text-xs font-medium text-gray-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-accent-soft" />
              <span>System Prompt personal</span>
            </label>
            <textarea id="profile-system-prompt" rows={3} value={systemPrompt} onChange={(e) => setSystemPrompt(e.target.value)} placeholder="Instrucciones personales para el estilo y contexto del asistente..." className={INPUT_CLS} />
          </div>

          <div className="flex justify-end">
            <button type="submit" disabled={busy} className="px-5 py-2.5 rounded-full bg-accent-muted hover:bg-accent disabled:opacity-50 text-white text-xs sm:text-sm font-medium flex items-center gap-2 transition-all duration-200 cursor-pointer">
              <Save className="w-4 h-4" />
              <span>Guardar perfil</span>
            </button>
          </div>
        </form>

        {hasCloud && (
          <form onSubmit={handleChangePassword} className={`${CARD_CLS} space-y-4`}>
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-accent-soft" />
              <span>Cambiar Contraseña</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input type="password" value={currPwd} onChange={(e) => setCurrPwd(e.target.value)} placeholder="Contraseña actual" className={INPUT_CLS} required />
              <input type="password" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} placeholder="Nueva contraseña" className={INPUT_CLS} required />
              <input type="password" value={confirmPwd} onChange={(e) => setConfirmPwd(e.target.value)} placeholder="Confirmar nueva" className={INPUT_CLS} required />
            </div>
            <div className="flex justify-end">
              <button type="submit" disabled={busy} className="px-4 py-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-xs font-medium text-white transition-all duration-200 cursor-pointer disabled:opacity-50">
                Actualizar contraseña
              </button>
            </div>
          </form>
        )}

        <UserProfilePrivacySection
          hasCloud={hasCloud}
          sessions={sessions}
          deletePwd={deletePwd}
          onDeletePwdChange={setDeletePwd}
          busy={busy}
          onLogoutAll={handleLogoutAll}
          onExportData={handleExportData}
          onDeleteAccount={handleDeleteAccount}
          inputCls={INPUT_CLS}
        />
      </div>
    </main>
  );
};

export default UserProfileView;
