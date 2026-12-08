// Lets plain Node run the app's TypeScript by resolving the "@/" path alias.
import { registerHooks } from "node:module";

const src = new URL("../src/", import.meta.url);

registerHooks({
  resolve(specifier, context, next) {
    if (!specifier.startsWith("@/")) return next(specifier, context);
    const path = specifier.slice(2);
    if (path.endsWith(".json")) {
      // Node wants JSON imports marked as such; the bundler does not.
      return { url: new URL(path, src).href, format: "json", importAttributes: { type: "json" }, shortCircuit: true };
    }
    return next(new URL(`${path}.ts`, src).href, context);
  },
});
