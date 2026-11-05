/** Shared TRUVEXA Tailwind preset (Tailwind v3). */
const defaultTheme = require("tailwindcss/defaultTheme");

/** @type {import('tailwindcss').Config} */
module.exports = {
  theme: {
    extend: {
      colors: {
        navy: {
          50: "#f3f6fb",
          100: "#e6ecf5",
          200: "#c7d3e6",
          300: "#9db0cf",
          400: "#6b83ab",
          500: "#4a6189",
          600: "#364b6e",
          700: "#273a58",
          800: "#182a45",
          900: "#0b1f3a",
          950: "#071426",
        },
      },
      fontFamily: {
        sans: ["ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", ...defaultTheme.fontFamily.sans],
      },
      boxShadow: {
        card: "0 1px 2px rgba(11,31,58,0.04), 0 8px 24px -8px rgba(11,31,58,0.10)",
        glow: "0 20px 60px -20px rgba(13,148,136,0.35)",
      },
      borderRadius: { "2xl": "1rem", "3xl": "1.5rem" },
      keyframes: {
        "fade-up": { "0%": { opacity: "0", transform: "translateY(8px)" }, "100%": { opacity: "1", transform: "translateY(0)" } },
      },
      animation: { "fade-up": "fade-up 0.4s ease-out both" },
    },
  },
  plugins: [],
};
