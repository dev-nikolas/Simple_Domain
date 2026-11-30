import React from 'react';
import { ControlPlaneUser } from '../services/controlPlaneService';
import { HomePage } from './HomePage';
import { AuthView } from './AuthView';
import { PlansView } from '../admin/views/PlansView';

export type PublicViewMode = 'landing' | 'login' | 'register' | 'plans';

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

  if (mode === 'plans') {
    return (
      <PlansView
        currentUser={null}
        onBack={() => onModeChange('landing')}
        onRequireAuth={() => onModeChange('login')}
      />
    );
  }

  return (
    <HomePage
      onLoginClick={() => onModeChange('login')}
      onRegisterClick={() => onModeChange('register')}
      onPlansClick={() => onModeChange('plans')}
    />
  );
};

export default PublicHomeRouter;
