import { defineConfig, type Options } from 'tsup';

type Plugin = NonNullable<Options['plugins']>[number];

// With bundle: false, esbuild leaves import paths as written, so the CommonJS files would
// require('./icons/x.js'), the ESM build. Point their relative requires at the .cjs siblings.
const cjsRelativeRequires: Plugin = {
  name: 'cjs-relative-requires',
  renderChunk(code) {
    if (this.format !== 'cjs') return;
    return { code: code.replace(/require\("(\.\.?\/[^"]+)\.js"\)/g, 'require("$1.cjs")') };
  },
};

// bundle: false keeps one output file per icon. Bundlers drop whole unused modules,
// and the /* @__PURE__ */ annotations cover anyone who bundles the package themselves.
// ESM (.js) is for bundlers and Node import; CommonJS (.cjs) is for require() and default Jest.
export default defineConfig({
  entry: ['src/**/*.ts'],
  format: ['esm', 'cjs'],
  bundle: false,
  dts: { entry: 'src/index.ts' },
  clean: true,
  outDir: 'dist',
  external: ['react'],
  plugins: [cjsRelativeRequires],
});
