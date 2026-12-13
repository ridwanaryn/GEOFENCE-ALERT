import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        canvas: 'var(--canvas)',
        panel: 'var(--panel)',
        elevated: 'var(--elevated)',
        borderline: 'var(--borderline)',
        accent: '#0D9488',
        accentLight: '#14B8A6',
        hazard: {
          normal: '#10B981',
          advisory: '#F59E0B',
          siaga: '#F97316',
          critical: '#EF4444',
          quake: '#8B5CF6',
          sos: '#FF1E42',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;
