/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: 'rgb(var(--c-canvas) / <alpha-value>)',
        surface: 'rgb(var(--c-surface) / <alpha-value>)',
        elevated: 'rgb(var(--c-elevated) / <alpha-value>)',
        ink: 'rgb(var(--c-ink) / <alpha-value>)',
        muted: 'rgb(var(--c-muted) / <alpha-value>)',
        line: 'rgb(var(--c-line) / <alpha-value>)',
        rosefx: 'rgb(var(--c-rose) / <alpha-value>)',
        violetfx: 'rgb(var(--c-violet) / <alpha-value>)',
        peachfx: 'rgb(var(--c-peach) / <alpha-value>)',
        mintfx: 'rgb(var(--c-mint) / <alpha-value>)'
      },
      fontFamily: {
        display: ['Outfit', 'Vazirmatn', 'system-ui', 'sans-serif'],
        editorial: ['"Cormorant Garamond"', 'Georgia', 'Vazirmatn', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'Vazirmatn', 'system-ui', 'sans-serif'],
        fa: ['Vazirmatn', '"Plus Jakarta Sans"', 'system-ui', 'sans-serif']
      },
      boxShadow: {
        glass: 'var(--shadow-glass)',
        glow: 'var(--shadow-glow)',
        card: 'var(--shadow-card)'
      },
      transitionTimingFunction: {
        spatial: 'cubic-bezier(0.16, 1, 0.3, 1)'
      }
    }
  },
  plugins: []
};
