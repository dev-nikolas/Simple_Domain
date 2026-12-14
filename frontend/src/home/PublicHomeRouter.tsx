import React from 'react';
import { ControlPlaneUser } from '../services/controlPlaneService';
import { HomePage } from './HomePage';
import { AuthView } from './AuthView';
import { SetupWizardView } from './setup/SetupWizardView';

export type PublicViewMode = 'landing' | 'login' | 'register' | 'setup';

interface PublicHomeRouterProps {
  mode: PublicViewMode;
  onModeChange: (mode: PublicViewMode) => void;
  onAuthSuccess: (user: ControlPlaneUser) => void;
}

export const PublicHomeRouter: React.FC<PublicHomeRouterProps> = ({
  mode,
  onModeChange,
  onAuthSuccess,
}) => {
  if (mode === 'setup') {
    return (
      <SetupWizardView
        onBackToHome={() => onModeChange('landing')}
        onSetupComplete={onAuthSuccess}
      />
    );
  }

  if (mode === 'login' || mode === 'register') {
    return (
      <AuthView
        initialMode={mode}
        onBackToLanding={() => onModeChange('landing')}
        onOpenSetup={() => onModeChange('setup')}
        onAuthSuccess={onAuthSuccess}
      />
    );
  }

  return (
    <HomePage
      onLoginClick={() => onModeChange('login')}
    />
  );
};

export default PublicHomeRouter;
