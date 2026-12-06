/** @type {import('tailwindcss').Config} */
export default {
  future: {
    hoverOnlyWhenSupported: true,
  },
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Surface scale — maps to new warm-dark design tokens
        surface: {
          0: '#151412', // --bg
          1: '#1C1B19', // --surface
          2: '#1F1E1B', // --surface-hover
          3: '#2A2926', // --raised
          4: '#3A3835', // one step above raised
        },
        border: {
          subtle:    'rgba(236, 233, 228, 0.08)',
          DEFAULT:   'rgba(236, 233, 228, 0.12)',
          highlight: 'rgba(236, 233, 228, 0.22)',
        },
        brand: {
          acc:    'var(--acc)',
          dim:    'var(--acc-dim)',
          glow:   'var(--acc-glow)',
          border: 'var(--acc-border)',
        },
        // Token-aware utility colours
        token: {
          bg:          'var(--bg)',
          sidebar:     'var(--bg-sidebar)',
          titlebar:    'var(--bg-titlebar)',
          surface:     'var(--surface)',
          hover:       'var(--surface-hover)',
          raised:      'var(--raised)',
          text:        'var(--text)',
          'text-2':    'var(--text-2)',
          'text-3':    'var(--text-3)',
          accent:      'var(--accent)',
          'on-accent': 'var(--on-accent)',
          danger:      'var(--danger)',
        },
      },
      fontFamily: {
        sans: ['Geist', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['"Geist Mono"', 'monospace'],
      },
      boxShadow: {
        // No colored box-shadows per spec; keeping neutral elevation shadow only
        glass: '0 8px 32px 0 rgba(0, 0, 0, 0.37)',
        // 'glow' kept so existing className references don't break — now neutral
        glow: '0 2px 12px -2px rgba(0, 0, 0, 0.5)',
      },
      animation: {
        'fade-in': 'fadeIn 180ms cubic-bezier(0.23, 1, 0.32, 1) forwards',
        'scale-in': 'scaleIn 180ms cubic-bezier(0.23, 1, 0.32, 1) forwards',
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0', transform: 'translateY(4px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        scaleIn: {
          '0%': { opacity: '0', transform: 'scale(0.97)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
      }
    },
  },
  plugins: [],
}
