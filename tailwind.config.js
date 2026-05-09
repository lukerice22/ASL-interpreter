/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Google-palette primaries
        brand: {
          50:  '#E8F0FE',
          100: '#D2E3FC',
          200: '#AECBFA',
          300: '#7BAAF7',
          400: '#4285F4',   // Google Blue
          500: '#1A73E8',
          600: '#1557B0',
        },
        gsuccess: {
          50:  '#E6F4EA',
          400: '#34A853',   // Google Green
          500: '#1E8E3E',
        },
        gwarning: {
          50:  '#FEF9E7',
          400: '#FBBC05',   // Google Yellow
          500: '#F29900',
        },
        gdanger: {
          50:  '#FCE8E6',
          400: '#EA4335',   // Google Red
          500: '#C5221F',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
      boxShadow: {
        card:   '0 1px 3px 0 rgba(60,64,67,.15), 0 1px 2px 0 rgba(60,64,67,.3)',
        'card-hover': '0 1px 3px 0 rgba(60,64,67,.2), 0 4px 8px 3px rgba(60,64,67,.15)',
        'card-lg': '0 2px 6px 2px rgba(60,64,67,.15)',
      },
    },
  },
  plugins: [],
};
