import { useEffect, useState } from 'react';
import { ActiveSessionDevice, ControlPlaneUser, controlPlaneService, getStoredToken } from '../../services/controlPlaneService';
import { loadSessionsBackup } from '../../services/sessionStorage';
import { confirmDialog } from '../../components/ui/confirmDialog';

export const LOCAL_PROFILE_KEY = 'relic_local_profile';
export const CARD_CLS = 'rounded-2xl bg-surface border border-white/10 hover:border-white/20 transition-all duration-200 p-5 sm:p-6';
export const INPUT_CLS = 'w-full rounded-xl bg-canvas border border-white/10 focus:border-relic-accent outline-none px-3.5 py-2.5 text-sm text-gray-100 placeholder-gray-500 transition-colors';

export interface UserProfileViewProps {
  currentUser: ControlPlaneUser;
  isLocalMode: boolean;
  onUpdateUser?: (user: ControlPlaneUser) => void;
  onBackToChat: () => void;
  onLogout: () => void;
}

export function loadLocalProfile(fallback: ControlPlaneUser) {
  try {
    const raw = localStorage.getItem(LOCAL_PROFILE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as { name?: string; language?: string; avatarUrl?: string; systemPrompt?: string };
      return { name: p.name || fallback.name, language: p.language || 'es', avatarUrl: p.avatarUrl || '', systemPrompt: p.systemPrompt || '' };
    }
  } catch { /* fallback */ }
  return { name: fallback.name, language: fallback.language || 'es', avatarUrl: fallback.avatarUrl || '', systemPrompt: '' };
}

export function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function getInitials(name: string, email: string): string {
  const src = (name || email || 'U').trim();
  const parts = src.split(/\s+/).filter(Boolean);
  return parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}`.toUpperCase() : src.slice(0, 2).toUpperCase();
}

export function useUserProfile({ currentUser, isLocalMode, onUpdateUser, onLogout }: Pick<UserProfileViewProps, 'currentUser' | 'isLocalMode' | 'onUpdateUser' | 'onLogout'>) {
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
        exportedAt: new Date().toISOString(), mode: 'local',
        profile: { name, language, avatarUrl, systemPrompt, email: currentUser.email },
        sessionsBackup: loadSessionsBackup(),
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
      const confirmed = await confirmDialog({
        title: 'Eliminar perfil local',
        message: '¿Eliminar tu perfil local y salir de este dispositivo?',
        confirmLabel: 'Eliminar',
        tone: 'danger',
      });
      if (!confirmed) return;
      localStorage.removeItem(LOCAL_PROFILE_KEY);
      return onLogout();
    }
    if (!deletePwd.trim()) return setStatusMsg({ type: 'err', text: 'Ingresa tu contraseña para confirmar la eliminación.' });
    const confirmed = await confirmDialog({
      title: 'Eliminar cuenta',
      message: 'Esta acción eliminará permanentemente tu cuenta y datos. ¿Continuar?',
      confirmLabel: 'Eliminar cuenta',
      tone: 'danger',
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      await controlPlaneService.deleteMyAccount(deletePwd);
      onLogout();
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'No se pudo eliminar la cuenta.' });
      setBusy(false);
    }
  };

  return {
    name, setName, language, setLanguage, avatarUrl, setAvatarUrl, systemPrompt, setSystemPrompt,
    emailVerified, sessions, currPwd, setCurrPwd, newPwd, setNewPwd, confirmPwd, setConfirmPwd,
    deletePwd, setDeletePwd, busy, statusMsg, hasCloud,
    handleSaveProfile, handleChangePassword, handleLogoutAll, handleExportData, handleDeleteAccount,
  };
}
