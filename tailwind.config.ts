import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        forest: '#1B4D3E',
        moss: '#2E7D32',
        leaf: '#2E7D32',
        sage: '#C8E6C9',
        mist: '#E8F5E9',
        cream: '#FFFFFF',
        soil: '#78350F',
        sunrise: '#D97706',
        apple: '#DC2626',
        ink: '#1B4D3E',
      },
      fontFamily: {
        sans: ['var(--font-body)', 'Arial', 'sans-serif'],
        display: ['var(--font-display)', 'Georgia', 'serif'],
      },
      backgroundColor: {
        'surface-variant': '#F1F8F2',
        'surface-container': '#F8FAF8',
        'surface-container-low': '#FAFAFA',
        'surface-container-high': '#F0F4F1',
        'surface-container-highest': '#E2E8E3',
      },
      textColor: {
        'on-surface-variant': '#4B5563',
      },
      borderColor: {
        'outline-variant': '#E5E7EB',
      },
      boxShadow: {
        soft: '0 20px 60px rgba(27, 77, 62, .11)',
      },
    },
  },
  plugins: [],
}

export default config
