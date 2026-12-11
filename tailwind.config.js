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
        'button-primary': scoped('buttonPrimary', '#0073EA'),
        'button-hover': scoped('buttonHover', '#0060B9'),
        'button-foreground': scoped('buttonForeground', '#FFFFFF'),
        'button-soft': scoped('buttonSoft', '#E5F1FD'),
        'button-border': scoped('buttonBorder', '#D0D4E4'),
        'button-text': scoped('buttonText', '#0073EA'),
        core: utilityColors,
        'festevent-bg': '#F6F7FB',
        'festevent-surface': '#FFFFFF',
        'festevent-primary': '#0073EA',
        'festevent-heading': '#181B34',
        'festevent-body': '#676879',
        'festevent-border': '#E6E9EF',
        'festevent-accent': '#579BFC',
        'festevent-accent-dim': '#E5F1FD',
        'monday-blue': '#0073EA',
        'monday-green': '#00C875',
        'monday-amber': '#FDAB3D',
        'monday-red': '#E2445C',
        'monday-sky': '#579BFC',
        'monday-purple': '#A25DDC',
        'error-container': '#FCE8EB',
        'on-error-container': '#C9324A',

        border: scoped('border', '#E6E9EF'),
        input: scoped('border', '#D0D4E4'),
        ring: scoped('primary', '#0073EA'),
        background: scoped('surface', '#FFFFFF'),
        foreground: scoped('text', '#181B34'),
        primary: {
          DEFAULT: scoped('primary', '#0073EA'),
          foreground: scoped('onPrimary', '#FFFFFF'),
        },
        secondary: {
          DEFAULT: scoped('surfaceMuted', '#ECEDF5'),
          foreground: scoped('text', '#181B34'),
        },
        destructive: {
          DEFAULT: scoped('dangerAction', '#E2445C'),
          foreground: scoped('onPrimary', '#FFFFFF'),
        },
        muted: {
          DEFAULT: scoped('surfaceMuted', '#ECEDF5'),
          foreground: scoped('textMuted', '#676879'),
        },
        accent: {
          DEFAULT: scoped('primarySoft', '#E5F1FD'),
          foreground: scoped('text', '#181B34'),
        },
        popover: {
          DEFAULT: scoped('surface', '#FFFFFF'),
          foreground: scoped('text', '#181B34'),
        },
        card: {
          DEFAULT: scoped('surface', '#FFFFFF'),
          foreground: scoped('text', '#181B34'),
        },
        sidebar: {
          DEFAULT: "#292F4C",
          foreground: "#E6E9F5",
          primary: "#0073EA",
          "primary-foreground": "#FFFFFF",
          accent: "#394063",
          "accent-foreground": "#FFFFFF",
          border: "#394063",
          ring: "#0073EA",
        },
        chart: {
          1: "#0073EA",
          2: "#00C875",
          3: "#FDAB3D",
          4: "#E2445C",
          5: "#A25DDC",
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
          gold: scoped('warning', '#FDAB3D'),
          bg: core.background,
          surface: core.surface,
          text: scoped('text', '#181B34'),
          "text-muted": core.textMuted,
        },
      },
      fontFamily: {
        outfit: ["Figtree", "Outfit_400Regular", "sans-serif"],
        poppins: ["Figtree", "Outfit_400Regular", "sans-serif"],
        "poppins-bold": ["Poppins", "Figtree", "Outfit_700Bold", "sans-serif"],
        "poppins-black": ["Poppins", "Figtree", "Outfit_700Bold", "sans-serif"],
        cooper: ["Poppins", "Outfit_700Bold", "sans-serif"],
        sans: ["Figtree", "Outfit", "sans-serif"],
        barabara: ["Barabara", "Poppins", "sans-serif"],
        "headline-lg": ["Poppins", "Figtree", "Outfit_700Bold", "sans-serif"],
        "display-xl": ["Poppins", "Figtree", "Outfit_700Bold", "sans-serif"],
        "headline-lg-mobile": ["Poppins", "Figtree", "Outfit_700Bold", "sans-serif"],
        "display-xl-mobile": ["Poppins", "Figtree", "Outfit_700Bold", "sans-serif"],
        "body-lg": ["Figtree", "Outfit_400Regular", "sans-serif"],
        "body-md": ["Figtree", "Outfit_400Regular", "sans-serif"],
        "title-md": ["Poppins", "Figtree", "Outfit_600SemiBold", "sans-serif"],
        "label-sm": ["Figtree", "Outfit_500Medium", "sans-serif"],
      },
      borderRadius: {
        lg: "0.5rem",
        md: "calc(0.5rem - 2px)",
        sm: "calc(0.5rem - 4px)",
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

