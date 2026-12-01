/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        'netacad-green': '#007B3D',
        'netacad-emerald': '#1D9A58',
        'netacad-bright': '#00B55E',
        'netacad-navy': '#0B253A',
        'netacad-blue': '#005073',
        'netacad-sky': '#049FD9',
        'netacad-bg': '#F4F7FA',
        'cyber-green': '#007B3D',
        'cyber-cyan': '#049FD9',
        'cyber-red': '#DC2626',
        'cyber-yellow': '#D97706',
        'dark-bg': '#F4F7FA',
        'dark-card': '#FFFFFF',
        'dark-border': '#E2E8F0',
        'dark-hover': '#F8FAFC',
      },
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'Consolas', 'monospace'],
      },
      boxShadow: {
        'academy-sm': '0 1px 3px rgba(15, 23, 42, 0.06), 0 1px 2px rgba(15, 23, 42, 0.04)',
        'academy-md': '0 4px 16px rgba(15, 23, 42, 0.07), 0 1px 4px rgba(15, 23, 42, 0.04)',
        'academy-lg': '0 12px 32px rgba(11, 37, 58, 0.12)',
        'cyber': '0 4px 14px rgba(0, 123, 61, 0.18)',
        'cyber-cyan': '0 4px 14px rgba(4, 159, 217, 0.18)',
        'cyber-red': '0 4px 14px rgba(220, 38, 38, 0.18)',
      },
    },
  },
  plugins: [],
};
