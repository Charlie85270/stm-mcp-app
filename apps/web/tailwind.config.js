/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        // Backgrounds
        canvas:   'var(--bg-base)',
        surface:  'var(--bg-surface)',
        panel:    'var(--bg-panel)',
        elevated: 'var(--bg-elevated)',
        hover:    'var(--bg-hover)',
        // Text
        hi:    'var(--text-hi)',
        muted: 'var(--text-base)',
        dim:   'var(--text-dim)',
        ghost: 'var(--text-ghost)',
        // Accent
        accent: {
          DEFAULT: 'var(--accent)',
          dim:     'var(--accent-dim)',
          glow:    'var(--accent-glow)',
        },
        // Border colours (use with border utility, e.g. "border border-wire")
        wire: {
          DEFAULT: 'var(--border)',
          md:      'var(--border-md)',
          hi:      'var(--border-hi)',
        },
      },
      fontFamily: {
        syne:      ['var(--font-syne)', 'sans-serif'],
        'ibm-sans':  ['var(--font-ibm-sans)', 'sans-serif'],
        'ibm-mono':  ['var(--font-ibm-mono)', 'monospace'],
      },
      fontSize: {
        '9':  ['9px',  { lineHeight: '1.2' }],
        '10': ['10px', { lineHeight: '1.4' }],
        '11': ['11px', { lineHeight: '1.4' }],
        '13': ['13px', { lineHeight: '1.5' }],
      },
      width: { sidebar: '340px' },
    },
  },
  plugins: [],
};
