import type { Config } from 'tailwindcss';
export default {
  content: ['./app/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: { extend: { colors: { brand: { DEFAULT: '#0f766e', dark: '#115e59', light: '#ccfbf1' } } } },
  plugins: [],
} satisfies Config;
