/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        spa: {
          cream: '#FFFBF9',
          card: '#FFFFFF',
          border: '#F3E8E2',
          rose: '#B76E79',
          'rose-deep': '#9D4E5D',
          'rose-soft': '#FDF2F4',
          plum: '#2D2327',
          muted: '#6E5D64',
        },
      },
      fontFamily: {
        sans: ['"Be Vietnam Pro"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 2px 12px -2px rgba(157, 78, 93, 0.08)',
        card: '0 4px 20px -4px rgba(45, 35, 39, 0.06)',
      },
    },
  },
  plugins: [],
};
