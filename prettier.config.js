import baseConfig from "@ostermann/prettier-config";

/**
 * @type {import("prettier").Config &
 *   import("prettier-plugin-jsdoc").Options}
 */
const config = {
  ...baseConfig,
  /** Plugins */
  plugins: [
    "prettier-plugin-ignored",
    "prettier-plugin-jsdoc",
    "prettier-plugin-packagejson",
  ],
  // Jsdoc setup
  jsdocCapitalizeDescription: false,
  jsdocSeparateReturnsFromParam: true,
};

export default config;
