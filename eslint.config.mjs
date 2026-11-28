import { FlatCompat } from "@eslint/eslintrc";
const compat = new FlatCompat({ baseDirectory: import.meta.dirname });
const config = [
  { ignores: [".next/**", ".next-verify/**", "next-env.d.ts", "node_modules/**", "supabase/functions/**", "public/vendor/**"] },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  { rules: { "@next/next/no-img-element": "off", "@typescript-eslint/no-explicit-any": "warn" } },
];
export default config;
