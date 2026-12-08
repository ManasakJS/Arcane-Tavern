/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        tavern: {
          bg: '#120d0a',
          wood: '#231710',
          'wood-light': '#352318',
          felt: '#1c2b22',
          'felt-dark': '#111b15',
          gold: '#d4a84f',
          'gold-bright': '#f4cf75',
          'gold-dim': '#8c6b2d',
          parchment: '#f3e7cf',
          ink: '#2a1d14',
          crimson: '#b92b27',
          arcane: '#4f7df3',
          emerald: '#2ea86b',
          frost: '#59b7e8',
        },
      },
      fontFamily: {
        display: ['"Cinzel"', '"Noto Sans Thai"', '"Sarabun"', 'serif'],
        sans: ['"Sarabun"', '"Noto Sans Thai"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        'tavern-card': '0 10px 24px -6px rgba(0, 0, 0, 0.75), inset 0 1px 0 rgba(255, 232, 179, 0.18)',
        'tavern-glow': '0 0 18px rgba(212, 168, 79, 0.45)',
        'arcane-glow': '0 0 18px rgba(79, 125, 243, 0.5)',
      },
    },
  },
  plugins: [],
};
