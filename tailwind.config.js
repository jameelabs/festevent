const { utilityColors, semantic: core, scoped } = require('./scripts/core-theme-colors.cjs');
/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ["class"],
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      animation: {
        marquee: 'marquee 25s linear infinite',
      },
      keyframes: {
        marquee: {
          '0%': { transform: 'translateX(0%)' },
          '100%': { transform: 'translateX(-50%)' },
        }
      },
      fontSize: {
        "headline-lg": ["40px", { "lineHeight": "1.2", "fontWeight": "700" }],
        "display-xl": ["80px", { "lineHeight": "1.1", "letterSpacing": "-0.04em", "fontWeight": "800" }],
        "headline-lg-mobile": ["32px", { "lineHeight": "1.2", "fontWeight": "700" }],
        "body-lg": ["18px", { "lineHeight": "1.6", "fontWeight": "400" }],
        "body-md": ["16px", { "lineHeight": "1.6", "fontWeight": "400" }],
        "display-xl-mobile": ["48px", { "lineHeight": "1.1", "letterSpacing": "-0.02em", "fontWeight": "800" }],
        "title-md": ["20px", { "lineHeight": "1.4", "fontWeight": "600" }],
        "label-sm": ["12px", { "lineHeight": "1", "letterSpacing": "0.1em", "fontWeight": "600" }]
      },

      spacing: {
        'unit': '4px',
        'gutter': '24px',
        'margin-mobile': '16px',
        'margin-desktop': '64px',
        'container-max': '1280px',
        'section-gap': '64px'
      },

      aspectRatio: {
        auto: 'auto',
        square: '1 / 1',
        video: '16 / 9',
      },
      colors: {
        'button-primary': scoped('buttonPrimary', '#007AFF'),
        'button-hover': scoped('buttonHover', '#0062CC'),
        'button-foreground': scoped('buttonForeground', '#FFFFFF'),
        'button-soft': scoped('buttonSoft', '#E8F2FF'),
        'button-border': scoped('buttonBorder', '#D1D1D6'),
        'button-text': scoped('buttonText', '#007AFF'),
        core: utilityColors,
        'festevent-bg': '#F5F5F7',
        'festevent-paper': '#ECE7E8',
        'festevent-surface': '#FFFFFF',
        'festevent-primary': '#007AFF',
        'festevent-heading': '#1D1D1F',
        'festevent-body': '#6E6E73',
        'festevent-border': '#E5E5EA',
        'festevent-accent': '#0B70B8',
        'festevent-accent-dim': '#E8F2FF',
        'bauhaus-blue': '#0B70B8',
        'bauhaus-teal': '#0C8B69',
        'bauhaus-amber': '#F2A723',
        'bauhaus-coral': '#E85A28',
        'bauhaus-pink': '#F3B5C2',
        'monday-blue': '#007AFF',
        'monday-green': '#0C8B69',
        'monday-amber': '#F2A723',
        'monday-red': '#E85A28',
        'monday-sky': '#0B70B8',
        'monday-purple': '#6E38B8',
        'error-container': '#FDECE6',
        'on-error-container': '#C83E14',

        border: scoped('border', '#E5E5EA'),
        input: scoped('border', '#D1D1D6'),
        ring: scoped('primary', '#007AFF'),
        background: scoped('surface', '#FFFFFF'),
        foreground: scoped('text', '#1D1D1F'),
        primary: {
          DEFAULT: scoped('primary', '#007AFF'),
          foreground: scoped('onPrimary', '#FFFFFF'),
        },
        secondary: {
          DEFAULT: scoped('surfaceMuted', '#EFEFF4'),
          foreground: scoped('text', '#1D1D1F'),
        },
        destructive: {
          DEFAULT: scoped('dangerAction', '#C83E14'),
          foreground: scoped('onPrimary', '#FFFFFF'),
        },
        muted: {
          DEFAULT: scoped('surfaceMuted', '#EFEFF4'),
          foreground: scoped('textMuted', '#6E6E73'),
        },
        accent: {
          DEFAULT: scoped('primarySoft', '#E8F2FF'),
          foreground: scoped('text', '#1D1D1F'),
        },
        popover: {
          DEFAULT: scoped('surface', '#FFFFFF'),
          foreground: scoped('text', '#1D1D1F'),
        },
        card: {
          DEFAULT: scoped('surface', '#FFFFFF'),
          foreground: scoped('text', '#1D1D1F'),
        },
        sidebar: {
          DEFAULT: "#1D1E20",
          foreground: "#F5F5F7",
          primary: "#007AFF",
          "primary-foreground": "#FFFFFF",
          accent: "#2C2D30",
          "accent-foreground": "#FFFFFF",
          border: "#2C2D30",
          ring: "#007AFF",
        },
        chart: {
          1: "#007AFF",
          2: "#0C8B69",
          3: "#F2A723",
          4: "#E85A28",
          5: "#0B70B8",
        },
        ui: {
          bg: core.background,
          surface: core.surface,
          muted: core.surfaceMuted,
          border: core.border,
          text: core.text,
          'text-muted': core.textMuted,
          primary: core.primary,
          'primary-text': core.primaryText,
          'on-primary': core.onPrimary,
          'primary-soft': core.primarySoft,
        },
        ssf: {
          primary: core.primary,
          gold: scoped('warning', '#F2A723'),
          bg: core.background,
          surface: core.surface,
          text: scoped('text', '#1D1D1F'),
          "text-muted": core.textMuted,
        },
      },
      fontFamily: {
        outfit: ["-apple-system", "BlinkMacSystemFont", "SF Pro Text", "Plus Jakarta Sans", "Inter Variable", "sans-serif"],
        poppins: ["-apple-system", "BlinkMacSystemFont", "SF Pro Text", "Plus Jakarta Sans", "Inter Variable", "sans-serif"],
        "poppins-bold": ["-apple-system", "BlinkMacSystemFont", "SF Pro Display", "Plus Jakarta Sans", "sans-serif"],
        "poppins-black": ["-apple-system", "BlinkMacSystemFont", "SF Pro Display", "Plus Jakarta Sans", "sans-serif"],
        cooper: ["-apple-system", "BlinkMacSystemFont", "SF Pro Display", "Plus Jakarta Sans", "sans-serif"],
        sans: ["-apple-system", "BlinkMacSystemFont", "SF Pro Text", "Plus Jakarta Sans", "Inter Variable", "sans-serif"],
        barabara: ["Barabara", "Plus Jakarta Sans", "sans-serif"],
        "headline-lg": ["-apple-system", "BlinkMacSystemFont", "SF Pro Display", "Plus Jakarta Sans", "sans-serif"],
        "display-xl": ["-apple-system", "BlinkMacSystemFont", "SF Pro Display", "Plus Jakarta Sans", "sans-serif"],
        "headline-lg-mobile": ["-apple-system", "BlinkMacSystemFont", "SF Pro Display", "Plus Jakarta Sans", "sans-serif"],
        "display-xl-mobile": ["-apple-system", "BlinkMacSystemFont", "SF Pro Display", "Plus Jakarta Sans", "sans-serif"],
        "body-lg": ["-apple-system", "BlinkMacSystemFont", "SF Pro Text", "Plus Jakarta Sans", "sans-serif"],
        "body-md": ["-apple-system", "BlinkMacSystemFont", "SF Pro Text", "Plus Jakarta Sans", "sans-serif"],
        "title-md": ["-apple-system", "BlinkMacSystemFont", "SF Pro Display", "Plus Jakarta Sans", "sans-serif"],
        "label-sm": ["-apple-system", "BlinkMacSystemFont", "SF Pro Text", "Plus Jakarta Sans", "sans-serif"],
      },
      borderRadius: {
        lg: "0.75rem",
        md: "calc(0.75rem - 2px)",
        sm: "calc(0.75rem - 4px)",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
      },
    },
  },
  plugins: [],
}

