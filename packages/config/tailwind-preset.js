/** Shared Truveliq Tailwind preset (Tailwind v3). */
const defaultTheme = require("tailwindcss/defaultTheme");

/** @type {import('tailwindcss').Config} */
module.exports = {
  theme: {
    extend: {
      colors: {
        // Truveliq brand tokens (exact brand values)
        brand: { navy: "#0B1F3B", teal: "#00A88E", emerald: "#16A34A", blue: "#2563EB", amber: "#F59E0B", red: "#DC2626", surface: "#F8FAFC", ink: "#0F172A" },
        // teal-600 is the exact brand teal. White text on it is ~3:1, so buttons and small text use teal-700 or darker (>= 5:1).
        teal: { 50: "#ecfdf9", 100: "#d0f7ee", 200: "#a3ecdc", 300: "#66dcc6", 400: "#2cc5ab", 500: "#00B398", 600: "#00A88E", 700: "#007A68", 800: "#00604F", 900: "#0B3D3A", 950: "#062624" },
        emerald: { 50: "#f0fdf4", 100: "#dcfce7", 200: "#bbf7d0", 300: "#86efac", 400: "#4ade80", 500: "#22c55e", 600: "#16A34A", 700: "#15803d", 800: "#166534", 900: "#14532d", 950: "#052e16" },
        navy: {
          50: "#F8FAFC",
          100: "#e6ecf5",
          200: "#c7d3e6",
          300: "#9db0cf",
          400: "#6b83ab",
          500: "#4a6189",
          600: "#364b6e",
          700: "#273a58",
          800: "#182a45",
          900: "#0B1F3B",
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
