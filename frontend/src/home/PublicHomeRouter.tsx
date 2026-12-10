import React from 'react';
import { ControlPlaneUser } from '../services/controlPlaneService';
import { HomePage } from './HomePage';
import { AuthView } from './AuthView';

export type PublicViewMode = 'landing' | 'login' | 'register';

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
  if (mode === 'login' || mode === 'register') {
    return (
      <AuthView
        initialMode={mode}
        onBackToLanding={() => onModeChange('landing')}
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
