import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        obsidian: {
          DEFAULT: "#0b0d13",
          surface: "#111520",
          elevated: "#161b29",
        },
        amber: {
          beacon: "#f59e0b",
          glow: "#fbbf24",
        },
        frost: {
          50: "#f0f7ff",
          100: "#e0effe",
          200: "#bae0fd",
          400: "#38bdf8",
          500: "#0ea5e9",
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains)", "monospace"],
      },
      boxShadow: {
        glass: "0 24px 60px -15px rgba(0, 0, 0, 0.72), inset 0 1px 0 0 rgba(255, 255, 255, 0.08)",
        "glow-blue": "0 0 40px -10px rgba(56, 189, 248, 0.25)",
        "glow-amber": "0 0 36px -8px rgba(245, 158, 11, 0.28)",
      },
    },
  },
  plugins: [],
};

export default config;
