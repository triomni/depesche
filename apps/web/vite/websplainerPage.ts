import { build, type Plugin } from "vite-plus";

const ID = "virtual:websplainer-page";
const ENTRY = `${import.meta.dirname}/../src/depesche/websplainer/page/main.ts`;

/**
 * Bundles the product page renderer into one script, as text. The page runs in a frame without an
 * origin, which could not load a module of the app, so its document carries the script itself.
 */
export function websplainerPagePlugin(): Plugin {
  return {
    name: "t3code:websplainer-page",
    resolveId: (id) => (id === ID ? `\0${ID}` : undefined),
    async load(id) {
      if (id !== `\0${ID}`) return;
      const result = await build({
        configFile: false,
        envFile: false,
        publicDir: false,
        logLevel: "error",
        build: {
          write: false,
          target: "chrome130",
          lib: { entry: ENTRY, formats: ["iife"], name: "websplainerPage" },
        },
      });
      const [output] = Array.isArray(result) ? result : [result];
      if (!output || !("output" in output)) this.error("The product page renderer was not built.");
      const chunk = output.output[0];
      for (const file of Object.keys(chunk.modules)) {
        if (!file.startsWith("\0")) this.addWatchFile(file);
      }
      return `export default ${JSON.stringify(chunk.code)};`;
    },
  };
}
