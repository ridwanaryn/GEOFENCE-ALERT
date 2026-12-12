import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#090D16',
        panel: '#111827',
        elevated: '#1E293B',
        borderline: '#263248',
        accent: '#38BDF8',
        hazard: {
          normal: '#10B981',
          advisory: '#F59E0B',
          siaga: '#F97316',
          critical: '#DC2626',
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
