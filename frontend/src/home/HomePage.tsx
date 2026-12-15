import React from 'react';
import { ArrowRight, Lock } from 'lucide-react';
import { HomePageSections } from './HomePageSections';
import { HERO_SPECS, HomeHeroPreview } from './HomeHeroPreview';

export interface HomePageProps {
  onLoginClick: () => void;
}

export const HomePage: React.FC<HomePageProps> = ({ onLoginClick }) => {
  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen w-full bg-relic-bg text-relic-text font-sans flex flex-col relative overflow-x-hidden">

      <header className="sticky top-0 z-20 border-b border-relic-border bg-relic-bg/85 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-3 sm:gap-6">
          <div className="flex items-center gap-2.5 min-w-0 shrink-0">
            <img src="/relic_mark.svg" alt="RELIC" className="w-8 h-8 object-contain shrink-0" />
            <div className="flex items-center gap-2.5 whitespace-nowrap">
              <span className="font-display font-semibold text-base tracking-tight text-relic-text">RELIC</span>
              <span className="hidden sm:inline-flex items-center text-xs font-medium px-2.5 py-0.5 rounded-badge bg-relic-surface-2 text-relic-text/90">Simple Domain</span>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-7 text-sm text-relic-muted">
            <button type="button" onClick={() => scrollToSection('capabilities')} className="hover:text-relic-text transition-all duration-200 cursor-pointer whitespace-nowrap">Capacidades</button>
            <button type="button" onClick={() => scrollToSection('architecture')} className="hover:text-relic-text transition-all duration-200 cursor-pointer whitespace-nowrap">Guía rápida</button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button type="button" onClick={onLoginClick} className="hidden sm:inline-flex px-4 py-2 text-sm font-medium text-relic-text bg-relic-surface-1 hover:bg-relic-surface-2 rounded-control transition-all duration-200 cursor-pointer whitespace-nowrap">Iniciar sesión</button>
            <button type="button" onClick={onLoginClick} className="px-4 sm:px-6 py-2 text-xs sm:text-sm font-medium bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg rounded-control transition-all duration-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap min-h-[40px]">
              <span>Ir a la consola</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-20 w-full animate-m3-enter">
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2.5 px-3 py-1 rounded-badge bg-relic-surface-2 text-xs font-medium text-relic-muted">
              <span className="w-2 h-2 rounded-full bg-relic-ok animate-pulse shrink-0" />
              <span>Plataforma de IA Privada · VPS, Local y Nube</span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-semibold text-relic-text tracking-tight leading-[1.08]">
              Tu IA soberana.
              <span className="block text-relic-muted">En VPS, Local o Nube.</span>
            </h1>

            <p className="text-sm sm:text-base text-relic-muted leading-relaxed max-w-xl">
              Conéctate por web a tu <span className="text-relic-text font-medium">Servidor VPS</span> sin descargar modelos en tu navegador, ejecuta en{' '}
              <span className="text-relic-text font-medium">Local</span> en tu propio equipo o conecta tus llaves{' '}
              <span className="text-relic-text font-medium">Cloud BYOK</span> (Gemini, Claude, OpenAI, Bedrock y Azure) con aislamiento por usuario.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button type="button" onClick={onLoginClick} className="px-6 py-3 bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg text-sm font-medium rounded-control transition-all duration-200 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap min-h-[44px]">
                <span>Entrar a la consola</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              {HERO_SPECS.map((spec) => (
                <span key={spec} className="px-3 py-1 rounded-badge bg-relic-surface-2 text-xs text-relic-muted whitespace-nowrap">{spec}</span>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5">
            <HomeHeroPreview />
          </div>
        </section>

        <HomePageSections onLoginClick={onLoginClick} />
      </main>

      <footer className="relative z-10 border-t border-relic-border bg-relic-bg/90 py-6 px-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-relic-muted">
          <div className="flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-relic-muted" />
            <span>RELIC · Simple Domain Control Plane</span>
          </div>
          <span>Control de acceso RBAC · Cifrado AES-256-GCM · Auditoría y Run Ledger</span>
        </div>
      </footer>
    </div>
  );
};

export default HomePage;
