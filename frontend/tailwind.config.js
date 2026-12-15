/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        /* Tokens RELIC v2 (fuente de verdad en src/styles/tokens.css) */
        relic: {
          bg: 'rgb(var(--bg-rgb) / <alpha-value>)',
          'surface-1': 'rgb(var(--surface-1-rgb) / <alpha-value>)',
          'surface-2': 'rgb(var(--surface-2-rgb) / <alpha-value>)',
          'surface-hover': 'rgb(var(--surface-hover-rgb) / <alpha-value>)',
          border: 'var(--border)',
          'border-strong': 'var(--border-strong)',
          text: 'rgb(var(--text-rgb) / <alpha-value>)',
          muted: 'rgb(var(--text-muted-rgb) / <alpha-value>)',
          accent: 'rgb(var(--accent-rgb) / <alpha-value>)',
          'accent-hover': 'rgb(var(--accent-hover-rgb) / <alpha-value>)',
          'accent-fg': 'rgb(var(--accent-fg-rgb) / <alpha-value>)',
          'accent-subtle': 'var(--accent-subtle)',
          ok: 'rgb(var(--ok-rgb) / <alpha-value>)',
          'ok-subtle': 'var(--ok-subtle)',
          warn: 'rgb(var(--warn-rgb) / <alpha-value>)',
          'warn-subtle': 'var(--warn-subtle)',
          danger: 'rgb(var(--danger-rgb) / <alpha-value>)',
          'danger-subtle': 'var(--danger-subtle)',
          'danger-fg': 'var(--danger-fg)',
        },

        /* Compatibilidad legacy (referencia a variables en tokens.css; sin hex sueltos) */
        canvas: {
          DEFAULT: 'var(--legacy-canvas)',
          deep: 'var(--legacy-canvas-deep)',
        },
        surface: {
          DEFAULT: 'var(--legacy-surface)',
          alt: 'var(--legacy-surface-alt)',
          alt2: 'var(--legacy-surface-alt2)',
          elevated: 'var(--legacy-surface-elevated)',
          raised: 'var(--legacy-surface-raised)',
          hover: 'var(--legacy-surface-hover)',
        },
        line: {
          subtle: 'var(--legacy-line-subtle)',
          muted: 'var(--legacy-line-muted)',
          strong: 'var(--legacy-accent)',
        },
        ink: {
          primary: 'var(--legacy-ink-primary)',
          secondary: 'var(--legacy-ink-secondary)',
          muted: 'var(--legacy-ink-muted)',
          inverse: 'var(--legacy-ink-inverse)',
        },
        accent: {
          DEFAULT: 'rgb(var(--accent-rgb) / <alpha-value>)',
          hover: 'rgb(var(--accent-hover-rgb) / <alpha-value>)',
          muted: 'var(--legacy-accent-muted)',
          soft: 'var(--legacy-accent-soft)',
        },
        success: 'var(--legacy-success)',
        info: 'var(--legacy-info)',
        danger: {
          DEFAULT: 'var(--legacy-danger)',
          soft: 'var(--legacy-danger-soft)',
          bg: 'var(--legacy-danger-bg)',
        },
        warning: {
          DEFAULT: 'var(--legacy-warning)',
          soft: 'var(--legacy-warning-soft)',
          bg: 'var(--legacy-warning-bg)',
        },
        focus: 'var(--focus-ring)',

        cyber: {
          bg: 'var(--legacy-canvas)',
          surface: 'var(--legacy-surface-alt)',
          card: 'var(--legacy-surface)',
          panel: 'var(--legacy-surface-elevated)',
          border: 'var(--legacy-line-subtle)',
          'border-red': 'var(--legacy-border-red)',
          red: 'var(--legacy-accent)',
          'red-bright': 'var(--legacy-accent-hover)',
          'red-dim': 'var(--legacy-accent-muted)',
          'red-dark': 'var(--legacy-accent-dark)',
          'red-crimson': 'var(--legacy-accent-crimson)',
          'red-glow': 'var(--legacy-red-glow)',
          'red-glow-subtle': 'var(--legacy-red-glow-subtle)',
          text: 'var(--legacy-ink-primary)',
          muted: 'var(--legacy-ink-secondary)',
        },
      },
      fontFamily: {
        sans: ['"Inter"', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', '"Inter"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
        tech: ['"Inter"', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        'cyber-panel': '0 1px 2px rgba(0, 0, 0, 0.35), 0 8px 24px rgba(0, 0, 0, 0.42)',
      },
      borderRadius: {
        control: 'var(--radius-control)',
        card: 'var(--radius-card)',
        badge: 'var(--radius-badge)',
        'sm-ui': 'var(--radius-control)',
        'md-ui': 'var(--radius-card)',
        'lg-ui': 'var(--radius-card)',
      },
      transitionDuration: {
        fast: 'var(--transition-fast)',
        base: 'var(--transition-base)',
        slow: 'var(--transition-slow)',
      },
      transitionTimingFunction: {
        m3: 'var(--ease-emphasized)',
        emphasized: 'var(--ease-emphasized)',
        standard: 'var(--ease-standard)',
      },
      animation: {
        'pulse-subtle': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'm3-enter': 'm3Enter 180ms var(--ease-standard) both',
        'm3-fade-up': 'm3FadeUp 180ms var(--ease-standard) both',
        'm3-scale-in': 'm3ScaleIn 160ms var(--ease-standard) both',
        'm3-dialog-in': 'm3DialogIn 160ms var(--ease-standard) both',
        'm3-slide-right': 'm3SlideRight 160ms var(--ease-standard) both',
      },
      keyframes: {
        m3Enter: {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        m3FadeUp: {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        m3ScaleIn: {
          '0%': { opacity: '0', transform: 'scale(0.97)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        m3DialogIn: {
          '0%': { opacity: '0', transform: 'scale(0.97) translateY(6px)' },
          '100%': { opacity: '1', transform: 'scale(1) translateY(0)' },
        },
        m3SlideRight: {
          '0%': { opacity: '0', transform: 'translateX(-8px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
      },
    },
  },
  plugins: [],
};
