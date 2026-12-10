/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        cyber: {
          bg: '#0d0e11',
          surface: '#111318',
          card: '#14161c',
          panel: '#1a1d24',
          border: '#242731',
          'border-red': '#4d1d26',
          red: '#b83244',
          'red-bright': '#cf475a',
          'red-dim': '#9e2a3b',
          'red-dark': '#5e1722',
          'red-crimson': '#a82d3e',
          'red-glow': 'rgba(184, 50, 68, 0.22)',
          'red-glow-subtle': 'rgba(184, 50, 68, 0.10)',
          yellow: '#b83244',
          'yellow-dim': '#9e2a3b',
          'yellow-glow': 'rgba(184, 50, 68, 0.18)',
          cyan: '#8ab4f8',
          'cyan-dim': '#669df6',
          'cyan-glow': 'rgba(138, 180, 248, 0.18)',
          text: '#e8eaed',
          muted: '#9aa0a6',
        }
      },
      fontFamily: {
        sans: ['"Inter"', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
        tech: ['"Inter"', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        'cyber-red': '0 4px 20px rgba(158, 42, 59, 0.28)',
        'cyber-red-sm': '0 2px 10px rgba(158, 42, 59, 0.18)',
        'cyber-yellow': '0 4px 20px rgba(158, 42, 59, 0.22)',
        'cyber-cyan': '0 4px 20px rgba(138, 180, 248, 0.18)',
        'cyber-panel': '0 1px 2px rgba(0, 0, 0, 0.35), 0 8px 28px rgba(0, 0, 0, 0.45)',
      },
      transitionTimingFunction: {
        'm3': 'cubic-bezier(0.2, 0, 0, 1)',
      },
      animation: {
        'pulse-subtle': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'm3-enter': 'm3Enter 220ms cubic-bezier(0.2, 0, 0, 1) both',
        'm3-slide-right': 'm3SlideRight 200ms cubic-bezier(0.2, 0, 0, 1) both',
      },
      keyframes: {
        m3Enter: {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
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
