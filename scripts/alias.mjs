// Lets plain Node run the app's TypeScript by resolving the "@/" path alias.
import { registerHooks } from "node:module";

const src = new URL("../src/", import.meta.url);

registerHooks({
  resolve(specifier, context, next) {
    if (!specifier.startsWith("@/")) return next(specifier, context);
    const path = specifier.slice(2);
    return next(new URL(/\.\w+$/.test(path) ? path : `${path}.ts`, src).href, context);
  },
});
