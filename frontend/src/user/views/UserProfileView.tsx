import React from 'react';
import { ArrowLeft, KeyRound, Save, Sparkles, User } from 'lucide-react';
import { UserProfilePrivacySection } from './UserProfilePrivacySection';
import { CARD_CLS, INPUT_CLS, UserProfileViewProps, getInitials, useUserProfile } from './useUserProfile';

export const UserProfileView: React.FC<UserProfileViewProps> = ({ currentUser, isLocalMode, onUpdateUser, onBackToChat, onLogout }) => {
  const vm = useUserProfile({ currentUser, isLocalMode, onUpdateUser, onLogout });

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
            {isLocalMode ? 'Modo Local' : vm.emailVerified ? 'Correo verificado' : 'Modo Nube'}
          </span>
        </div>

        {vm.statusMsg && (
          <div role="alert" className={`p-4 rounded-2xl border text-xs sm:text-sm ${vm.statusMsg.type === 'ok' ? 'bg-emerald-950/30 border-emerald-500/30 text-emerald-200' : 'bg-red-950/40 border-red-500/40 text-red-200'}`}>
            {vm.statusMsg.text}
          </div>
        )}

        <form onSubmit={vm.handleSaveProfile} className={`${CARD_CLS} space-y-5`}>
          <div className="flex items-center gap-4 pb-4 border-b border-white/10">
            {vm.avatarUrl ? (
              <img src={vm.avatarUrl} alt={vm.name || currentUser.email} className="w-14 h-14 rounded-full object-cover border border-white/15 shrink-0" />
            ) : (
              <div className="w-14 h-14 rounded-full bg-gradient-to-br from-accent-muted to-red-950 border border-white/15 flex items-center justify-center text-lg font-semibold text-white shrink-0">
                {getInitials(vm.name, currentUser.email)}
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-white truncate">{vm.name || currentUser.name}</h2>
              <p className="text-xs font-mono text-gray-400 truncate">{currentUser.email}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">Nombre</label>
              <input type="text" value={vm.name} onChange={(e) => vm.setName(e.target.value)} className={INPUT_CLS} required />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">Idioma</label>
              <select value={vm.language} onChange={(e) => vm.setLanguage(e.target.value)} className={INPUT_CLS}>
                <option value="es">Español (es)</option>
                <option value="en">English (en)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">URL de Avatar</label>
              <input type="url" value={vm.avatarUrl} onChange={(e) => vm.setAvatarUrl(e.target.value)} placeholder="https://..." className={INPUT_CLS} />
            </div>
          </div>

          <div className="space-y-1.5 pt-1">
            <label htmlFor="profile-system-prompt" className="text-xs font-medium text-gray-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-accent-soft" />
              <span>System Prompt personal</span>
            </label>
            <textarea id="profile-system-prompt" rows={3} value={vm.systemPrompt} onChange={(e) => vm.setSystemPrompt(e.target.value)} placeholder="Instrucciones personales para el estilo y contexto del asistente..." className={INPUT_CLS} />
          </div>

          <div className="flex justify-end">
            <button type="submit" disabled={vm.busy} className="px-5 py-2.5 rounded-full bg-accent-muted hover:bg-accent disabled:opacity-50 text-white text-xs sm:text-sm font-medium flex items-center gap-2 transition-all duration-200 cursor-pointer">
              <Save className="w-4 h-4" />
              <span>Guardar perfil</span>
            </button>
          </div>
        </form>

        {vm.hasCloud && (
          <form onSubmit={vm.handleChangePassword} className={`${CARD_CLS} space-y-4`}>
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-accent-soft" />
              <span>Cambiar Contraseña</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input type="password" value={vm.currPwd} onChange={(e) => vm.setCurrPwd(e.target.value)} placeholder="Contraseña actual" className={INPUT_CLS} required />
              <input type="password" value={vm.newPwd} onChange={(e) => vm.setNewPwd(e.target.value)} placeholder="Nueva contraseña" className={INPUT_CLS} required />
              <input type="password" value={vm.confirmPwd} onChange={(e) => vm.setConfirmPwd(e.target.value)} placeholder="Confirmar nueva" className={INPUT_CLS} required />
            </div>
            <div className="flex justify-end">
              <button type="submit" disabled={vm.busy} className="px-4 py-2 rounded-full bg-surface-elevated hover:bg-surface-hover border border-white/10 text-xs font-medium text-white transition-all duration-200 cursor-pointer disabled:opacity-50">
                Actualizar contraseña
              </button>
            </div>
          </form>
        )}

        <UserProfilePrivacySection
          hasCloud={vm.hasCloud}
          sessions={vm.sessions}
          deletePwd={vm.deletePwd}
          onDeletePwdChange={vm.setDeletePwd}
          busy={vm.busy}
          onLogoutAll={vm.handleLogoutAll}
          onExportData={vm.handleExportData}
          onDeleteAccount={vm.handleDeleteAccount}
          inputCls={INPUT_CLS}
        />
      </div>
    </main>
  );
};

export default UserProfileView;
