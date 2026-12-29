/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // MW4 / Warzone Tactical Palette (Zero AI Slop)
        tactical: {
          canvas: '#070B0A',        // Deep tactical canvas
          panel: '#0E1513',         // Elevated command panels
          surface: '#121E1B',       // Subtle muted surface
          structure: '#1B3B31',     // MW4 dark olive/pine structure
          border: '#223830',        // Crisp structural borders (1px)
          'sonar-teal': '#2DD4BF',  // Warzone NVG / Naval Sonar Teal accent
        },
        // Operational Status (never decorative)
        status: {
          nominal: '#34D399',       // Operational green
          caution: '#F59E0B',       // HITL hold / caution
          critical: '#EF4444',      // Abort / critical
        },
        // High-contrast text
        text: {
          primary: '#E6F1EE',       // High contrast primary
          secondary: '#8BA39C',     // Secondary telemetry
          muted: '#5A6B65',         // Muted labels
        },
      },
      fontFamily: {
        sans: ['Geist', 'system-ui', 'sans-serif'],
        mono: ['Geist Mono', 'monospace'],
        display: ['"Barlow Condensed"', 'Geist', 'sans-serif'],
      },
      boxShadow: {
        'tactical': '0 2px 8px rgba(0, 0, 0, 0.5)',
        'tactical-lg': '0 4px 16px rgba(0, 0, 0, 0.6)',
        'sonar': '0 0 12px rgba(45, 212, 191, 0.4)',
      },
      animation: {
        'pulse-sonar': 'pulseSonar 2s ease-in-out infinite',
        'fade-in': 'fadeIn 0.3s ease-out',
        'slide-up': 'slideUp 0.3s ease-out',
      },
      keyframes: {
        pulseSonar: {
          '0%, 100%': { opacity: '0.6', borderColor: 'rgba(45, 212, 191, 0.4)' },
          '50%': { opacity: '1', borderColor: 'rgba(45, 212, 191, 0.8)' },
        },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      transitionDuration: {
        '250': '250ms',
        '350': '350ms',
      },
    },
  },
  plugins: [],
}
