const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  {
    // Data-loading effects intentionally set state after async work / on mount.
    rules: { "react-hooks/set-state-in-effect": "off" },
  },
  { ignores: ["dist/*", ".expo/*", "node_modules/*"] },
]);
