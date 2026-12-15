/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        cad: {
          bg: '#090d16',
          panel: '#0f1624',
          border: '#1e293b',
          accent: '#f59e0b',
          cyan: '#06b6d4',
        },
      },
    },
  },
  plugins: [],
};
