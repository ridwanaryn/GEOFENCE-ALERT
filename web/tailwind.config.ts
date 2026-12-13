import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#F4F5F7',
        panel: '#FFFFFF',
        elevated: '#F1F5F4',
        borderline: '#E2E6EC',
        command: '#18181B',
        commandElev: '#27272A',
        commandBorder: '#3F3F46',
        accent: '#0D9488',
        accentLight: '#14B8A6',
        hazard: {
          normal: '#059669',
          advisory: '#D97706',
          siaga: '#EA580C',
          critical: '#DC2626',
          quake: '#7C3AED',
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
