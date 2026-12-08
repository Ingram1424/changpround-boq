/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eef5ff',
          100: '#dae9ff',
          200: '#bdd8ff',
          300: '#90bfff',
          400: '#5b9cff',
          500: '#2d79f6',
          600: '#0d62d6',
          700: '#0a4db0',
          800: '#083a85',
          900: '#07285c',
          950: '#04183a',
        },
      },
      fontFamily: {
        sans: ['Prompt', 'Sarabun', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
