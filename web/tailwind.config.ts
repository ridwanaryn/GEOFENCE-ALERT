import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        canvas: 'rgb(var(--canvas) / <alpha-value>)',
        panel: 'rgb(var(--panel) / <alpha-value>)',
        elevated: 'rgb(var(--elevated) / <alpha-value>)',
        borderline: 'rgb(var(--borderline) / <alpha-value>)',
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
