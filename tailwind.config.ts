import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
      },
      colors: {
        canvas: '#f6f7f9',
        raised: '#f1f2f5',
        line: '#e4e6eb',
        ink: { DEFAULT: '#171a21', 2: '#4a505c', 3: '#69707d' },
        nav: { DEFAULT: '#12151c', raised: '#232833', muted: '#a6adba' },
        brand: { DEFAULT: '#d4262f', dark: '#b51d26', soft: '#fdf1f1' },
        good: { DEFAULT: '#15803d', soft: '#eef8f1' },
      },
      boxShadow: {
        card: '0 1px 2px rgba(18, 21, 28, 0.05)',
        float: '0 8px 24px rgba(18, 21, 28, 0.12)',
      },
      transitionTimingFunction: {
        DEFAULT: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
  },
  plugins: [],
};

export default config;
