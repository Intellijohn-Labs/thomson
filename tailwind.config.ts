import type { Config } from 'tailwindcss';

// Single accent: deep green #146C43. The `emerald` scale is remapped to it so every page shares one look.
const green = {
  50: '#EAF4EE', 100: '#D3E8DB', 200: '#A9D2B9', 300: '#7ABA97', 400: '#3F9468',
  500: '#1F7D52', 600: '#146C43', 700: '#0F5634', 800: '#0B4228', 900: '#08301D',
};

export default {
  content: ['./app/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: '#146C43', dark: '#0F5634', light: '#D3E8DB', 50: '#EAF4EE', 100: '#D3E8DB' },
        emerald: green,
        ink: '#1F2933',
        page: '#F4F6F8',
      },
      fontFamily: { sans: ['system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'] },
    },
  },
  plugins: [],
} satisfies Config;
