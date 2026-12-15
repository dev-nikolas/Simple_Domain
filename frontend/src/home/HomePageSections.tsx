import React from 'react';
import {
  ArrowRight,
  Cpu,
  KeyRound,
  Layers,
  Network,
  ShieldCheck,
  Terminal,
} from 'lucide-react';

interface HomePageSectionsProps {
  onLoginClick: () => void;
}

const CAPABILITY_CARDS = [
  {
    id: 'Chat y Conocimiento Privado',
    title: 'Conversaciones y cartuchos bajo tu control',
    description:
      'Opera chats privados sobre tus documentos y repositorios con memoria persistente por proyecto, sin exponer datos fuera de tu red.',
    tags: ['Chat privado', 'Cartuchos BM25', 'Historial propio'],
    accent: 'text-relic-muted',
    span: 'lg:col-span-6',
    Icon: ShieldCheck,
  },
  {
    id: 'Modelos VPS, Local y Cloud BYOK',
    title: 'Elige dónde corre cada modelo',
    description:
      'Usa por web los modelos instalados en la VPS (0 MB en tu PC), ejecuta modelos descargados en tu equipo Local o agrega tus propias API Keys Cloud de forma independiente.',
    tags: ['Servidor VPS', 'Equipo Local', 'Cloud Administrado / BYOK'],
    accent: 'text-relic-ok',
    span: 'lg:col-span-6',
    Icon: Cpu,
  },
];

const QUICK_GUIDE_STEPS = [
  {
    step: '01',
    title: 'Despliega o conéctate en red local / VPS + SSH',
    description:
      'Inicia tu instancia en Docker local, red interna o mediante dominio en VPS con túnel SSH seguro sin subir llaves privadas.',
    Icon: Network,
  },
  {
    step: '02',
    title: 'Obtén tu API Key de acceso al servidor',
    description:
      'Genera una llave personal de acceso (rlk_gw_*) desde tu perfil para conectar clientes locales o scripts, revisando idioma y modo de red.',
    Icon: KeyRound,
  },
  {
    step: '03',
    title: 'Elige y activa un modelo compatible',
    description:
      'Selecciona un modelo Local, de tu VPS o Cloud según la memoria disponible y las credenciales autorizadas en tu instancia.',
    Icon: Layers,
  },
  {
    step: '04',
    title: 'Opera con herramientas y cartuchos con límites',
    description:
      'Conecta tus carpetas autorizadas, cartuchos de conocimiento y herramientas agénticas con cuotas de tokens y auditoría activa.',
    Icon: Terminal,
  },
];

export const HomePageSections: React.FC<HomePageSectionsProps> = ({
  onLoginClick,
}) => {
  return (
    <>
      <section id="capabilities" className="mt-20 sm:mt-24 space-y-7">
        <div className="space-y-2">
          <span className="text-xs font-medium tracking-wide text-relic-muted">
            Capacidades clave
          </span>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-relic-text tracking-tight">
            Plataforma de IA privada lista para tu equipo
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {CAPABILITY_CARDS.map((card) => {
            const Icon = card.Icon;
            return (
              <div
                key={card.id}
                className={`${card.span} p-7 rounded-card bg-relic-surface-1 hover:bg-relic-surface-2 hover:border-relic-border-strong m3-card-interactive flex flex-col justify-between gap-6`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-medium ${card.accent}`}>{card.id}</span>
                    <Icon className={`w-4 h-4 ${card.accent}`} />
                  </div>
                  <h3 className="font-display font-semibold text-base sm:text-2xl text-relic-text tracking-tight">
                    {card.title}
                  </h3>
                  <p className="text-sm text-relic-muted leading-relaxed">{card.description}</p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {card.tags.map((tag) => (
                    <span
                      key={tag}
                      className="px-3 py-1 rounded-control bg-relic-bg text-xs text-relic-muted"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section id="architecture" className="mt-16 sm:mt-20 space-y-7">
        <div className="space-y-2">
          <span className="text-xs font-medium tracking-wide text-relic-muted">
            Primeros pasos
          </span>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-relic-text tracking-tight">
            Cómo empezar en cuatro pasos
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {QUICK_GUIDE_STEPS.map((item) => {
            const Icon = item.Icon;
            return (
              <div
                key={item.step}
                className="p-6 rounded-card bg-relic-surface-1 hover:bg-relic-surface-2 hover:border-relic-border-strong m3-card-interactive flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-relic-muted tabular-nums">
                      Paso {item.step}
                    </span>
                    <Icon className="w-4 h-4 text-relic-muted" />
                  </div>
                  <h3 className="font-display font-semibold text-base text-relic-text leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-xs text-relic-muted leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="mt-16 sm:mt-20">
        <div className="relative overflow-hidden rounded-card p-8 sm:p-10 bg-relic-surface-1 border border-relic-border flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="pointer-events-none absolute -bottom-24 -left-24 w-72 h-72 " />

          <div className="relative space-y-1.5">
            <h2 className="font-semibold text-2xl sm:text-3xl text-relic-text tracking-tight">
              Listo para operar tu instancia
            </h2>
            <p className="text-sm text-relic-muted">
              Accede a la consola para iniciar la configuración inicial, conectar tu red local/VPS o abrir el chat.
            </p>
          </div>

          <div className="relative flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onLoginClick}
              className="px-6 py-3 rounded-control bg-relic-accent hover:bg-relic-accent-hover text-relic-accent-fg text-sm font-medium inline-flex items-center gap-2 transition-all duration-200 cursor-pointer"
            >
              <span>Ir a la consola</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>
    </>
  );
};
