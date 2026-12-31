/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui'],
      },
      colors: {
        // Moss & Olive Charcoal Palette
        moss: {
          obsidian: '#0F1F17',
          pine: '#1E3A2E',
          olive: '#3E5A3F',
          sage: '#6B7F67',
          cream: '#C7CBB8',
          charcoal: '#3D4337',
        },
        // Backwards-compatible aliases
        forest: {
          abyss: '#0F1F17',
          pine: '#1E3A2E',
          slate: '#3D4337',
          emerald: '#3E5A3F',
          sage: '#6B7F67',
          mint: '#C7CBB8',
        },
        ocean: {
          abyss: '#0F1F17',
          deep: '#1E3A2E',
          core: '#3E5A3F',
          aqua: '#6B7F67',
          mist: '#C7CBB8',
          ice: '#F1F3EB',
        },
        // Dark theme tokens
        obsidian: {
          bg: '#162B22',
          surface: '#0F1F17',
          card: '#1E3A2E',
          border: '#3D4337',
          textPrimary: '#F1F3EB',
          textSecondary: '#C7CBB8',
          textMuted: '#95A690',
        },
        // Light theme tokens
        slateTheme: {
          bg: '#F4F5EF',
          surface: '#C7CBB8',
          card: '#FFFFFF',
          border: '#C7CBB8',
          textPrimary: '#0F1F17',
          textSecondary: '#3D4337',
          textMuted: '#5A6B56',
        },
        darkBg: '#162B22',
        cardBg: '#1E3A2E',
        cardBorder: '#3D4337',
        neonLime: '#C7CBB8',
      },
      boxShadow: {
        'glow-indigo': '0 0 25px -5px rgba(62, 90, 63, 0.45)',
        'glow-purple': '0 0 30px -5px rgba(107, 127, 103, 0.35)',
        'glow-teal': '0 0 28px -5px rgba(62, 90, 63, 0.45)',
        'glow-aqua': '0 0 26px -5px rgba(199, 203, 184, 0.30)',
        'glow-pink': '0 0 25px -5px rgba(107, 127, 103, 0.30)',
        'glow-orange': '0 0 30px -5px rgba(249, 115, 22, 0.35)',
        'glow-emerald': '0 0 25px -5px rgba(62, 90, 63, 0.45)',
      },
      keyframes: {
        floatSlow: {
          '0%,100%': { transform: 'translateY(0px) rotate(0deg)' },
          '50%': { transform: 'translateY(-12px) rotate(1deg)' },
        },
        floatBadge: {
          '0%,100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        pulseGlow: {
          '0%,100%': { opacity: 0.42, transform: 'scale(1)' },
          '50%': { opacity: 0.8, transform: 'scale(1.05)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
      animation: {
        float: 'floatSlow 5s ease-in-out infinite',
        floatSlow: 'floatBadge 4s ease-in-out infinite',
        glow: 'pulseGlow 4s ease-in-out infinite',
        shimmer: 'shimmer 1.6s linear infinite',
      },
    },
  },
  plugins: [],
};