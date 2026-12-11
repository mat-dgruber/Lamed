/** @type {import('tailwindcss').Config} */
export default {
  future: { hoverOnlyWhenSupported: true },
  content: ['./src/**/*.{html,ts}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"caecilia"', 'Georgia', 'serif'],
        serif: ['"caecilia"', 'Georgia', 'serif'],
        mono: [
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'Monaco',
          'Consolas',
          'monospace',
        ],
      },
      colors: {
        canvas: 'var(--bg-canvas)',
        surface: 'var(--bg-surface)',
        sculpt: 'var(--bg-sculpt)',
        'brand-action': 'var(--brand-action)',
        'brand-accent': 'var(--brand-accent)',
      },
    },
  },
  plugins: [],
};
