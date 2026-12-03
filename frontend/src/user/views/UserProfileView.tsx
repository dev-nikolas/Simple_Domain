import React, { useEffect, useState } from 'react';
import { ArrowLeft, KeyRound, Save, User } from 'lucide-react';
import {
  ActiveSessionDevice,
  ControlPlaneUser,
  controlPlaneService,
  getStoredToken,
} from '../../services/controlPlaneService';
import { UserProfilePrivacySection } from './UserProfilePrivacySection';

const LOCAL_PROFILE_KEY = 'relic_local_profile';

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
      const p = JSON.parse(raw) as { name?: string; language?: string; avatarUrl?: string };
      return { name: p.name || fallback.name, language: p.language || 'es', avatarUrl: p.avatarUrl || '' };
    }
  } catch {}
  return { name: fallback.name, language: fallback.language || 'es', avatarUrl: fallback.avatarUrl || '' };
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

export const UserProfileView: React.FC<UserProfileViewProps> = ({
  currentUser,
  isLocalMode,
  onUpdateUser,
  onBackToChat,
  onLogout,
}) => {
  const initial = isLocalMode
    ? loadLocalProfile(currentUser)
    : { name: currentUser.name, language: currentUser.language || 'es', avatarUrl: currentUser.avatarUrl || '' };
  const [name, setName] = useState(initial.name);
  const [language, setLanguage] = useState(initial.language);
  const [avatarUrl, setAvatarUrl] = useState(initial.avatarUrl);
  const [emailVerified, setEmailVerified] = useState<boolean>(Boolean(currentUser.emailVerified));
  const [sessions, setSessions] = useState<ActiveSessionDevice[]>([]);
  const [sub, setSub] = useState<Awaited<ReturnType<typeof controlPlaneService.getMySubscription>> | null>(null);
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
    controlPlaneService.getMySubscription().then(setSub).catch(() => setSub(null));
  }, [hasCloud, currentUser.name]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    if (isLocalMode) {
      localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify({ name, language, avatarUrl }));
      onUpdateUser?.({ ...currentUser, name, language, avatarUrl: avatarUrl || null });
      setStatusMsg({ type: 'ok', text: 'Perfil guardado localmente en este dispositivo.' });
      return;
    }
    setBusy(true);
    try {
      const updated = await controlPlaneService.updateUserProfile({ name, language, avatarUrl: avatarUrl || null });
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
    if (newPwd !== confirmPwd) {
      setStatusMsg({ type: 'err', text: 'Las contraseñas nuevas no coinciden.' });
      return;
    }
    setBusy(true);
    setStatusMsg(null);
    try {
      const updated = await controlPlaneService.changePassword(currPwd, newPwd);
      onUpdateUser?.(updated);
      setCurrPwd('');
      setNewPwd('');
      setConfirmPwd('');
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
        profile: { name, language, avatarUrl, email: currentUser.email },
        sessionsBackup: JSON.parse(localStorage.getItem('relic_sessions_backup') || '[]'),
      });
      setStatusMsg({ type: 'ok', text: 'Datos locales exportados en JSON.' });
      return;
    }
    setBusy(true);
    try {
      const data = await controlPlaneService.exportMyData();
      downloadJson('relic-mis-datos.json', data);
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
      onLogout();
      return;
    }
    if (!deletePwd.trim()) {
      setStatusMsg({ type: 'err', text: 'Ingresa tu contraseña para confirmar la eliminación.' });
      return;
    }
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

  const inputCls = 'w-full bg-[#07090f] border border-[#232736] focus:border-cyber-red outline-none px-3 py-2 text-xs text-gray-100';

  return (
    <main className="flex-1 overflow-y-auto bg-[#050508] text-gray-200 p-4 sm:p-8 font-mono">
      <div className="max-w-4xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#232736] pb-4">
          <div className="flex items-center gap-3">
            <button type="button" onClick={onBackToChat} className="px-3 py-1.5 bg-[#0b0d14] hover:bg-[#141826] border border-[#232736] hover:border-cyber-red text-xs text-gray-200 flex items-center gap-1.5 cursor-pointer">
              <ArrowLeft className="w-3.5 h-3.5 text-cyber-red" /><span>VOLVER AL CHAT</span>
            </button>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-white flex items-center gap-2"><User className="w-4 h-4 text-cyber-red" /><span>Mi Perfil y Privacidad</span></h1>
              <p className="text-xs text-gray-400 font-sans">Datos personales, sesiones y derechos Ley 1581 de 2012 (Habeas Data).</p>
            </div>
          </div>
          <span className="px-2.5 py-1 text-[11px] border border-[#232736] bg-[#0b0d14] text-gray-300">
            {isLocalMode ? 'MODO LOCAL' : emailVerified ? 'CORREO VERIFICADO' : 'MODO NUBE'}
          </span>
        </div>

        {statusMsg && (
          <div role="alert" className={`p-3 border text-xs ${statusMsg.type === 'ok' ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-200' : 'bg-red-950/40 border-cyber-red text-red-200'}`}>
            {statusMsg.text}
          </div>
        )}

        <form onSubmit={handleSaveProfile} className="border border-[#232736] bg-[#0b0d14] p-4 space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-white">Datos del Perfil ({currentUser.email})</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div><label className="block text-[11px] text-gray-400 mb-1">Nombre</label><input type="text" value={name} onChange={(e) => setName(e.target.value)} className={inputCls} required /></div>
            <div><label className="block text-[11px] text-gray-400 mb-1">Idioma</label>
              <select value={language} onChange={(e) => setLanguage(e.target.value)} className={inputCls}><option value="es">Español (es)</option><option value="en">English (en)</option></select>
            </div>
            <div><label className="block text-[11px] text-gray-400 mb-1">URL de Avatar</label><input type="url" value={avatarUrl} onChange={(e) => setAvatarUrl(e.target.value)} placeholder="https://..." className={inputCls} /></div>
          </div>
          <div className="flex justify-end"><button type="submit" disabled={busy} className="px-4 py-2 bg-cyber-red hover:bg-cyber-red-bright disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"><Save className="w-3.5 h-3.5" /><span>Guardar perfil</span></button></div>
        </form>

        <section className="border border-[#232736] bg-[#0b0d14] p-4 space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-white">Plan y Cuota</h2>
          {isLocalMode ? (
            <p className="text-xs text-gray-400 font-sans">Plan Local Gratuito — ejecución en este dispositivo sin límites ni cuota en la nube.</p>
          ) : sub ? (
            <div className="text-xs text-gray-300 flex flex-wrap justify-between gap-2">
              <span>Plan: <strong className="text-white uppercase">{sub.plan}</strong> ({sub.status})</span>
              <span>{sub.exempt ? 'Sin límite de tokens' : `${sub.used.toLocaleString()} / ${sub.limit.toLocaleString()} tokens (${sub.pctUsed}%)`}</span>
            </div>
          ) : (
            <p className="text-xs text-gray-400 font-sans">Plan actual: <strong className="text-white uppercase">{currentUser.plan || 'none'}</strong></p>
          )}
        </section>

        {hasCloud && (
          <form onSubmit={handleChangePassword} className="border border-[#232736] bg-[#0b0d14] p-4 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-2"><KeyRound className="w-3.5 h-3.5 text-cyber-red" /><span>Cambiar Contraseña</span></h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input type="password" value={currPwd} onChange={(e) => setCurrPwd(e.target.value)} placeholder="Contraseña actual" className={inputCls} required />
              <input type="password" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} placeholder="Nueva contraseña" className={inputCls} required />
              <input type="password" value={confirmPwd} onChange={(e) => setConfirmPwd(e.target.value)} placeholder="Confirmar nueva" className={inputCls} required />
            </div>
            <div className="flex justify-end"><button type="submit" disabled={busy} className="px-3 py-1.5 bg-[#121521] hover:border-cyber-red border border-[#232736] text-xs font-bold cursor-pointer">Actualizar contraseña</button></div>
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
          inputCls={inputCls}
        />
      </div>
    </main>
  );
};

export default UserProfileView;
