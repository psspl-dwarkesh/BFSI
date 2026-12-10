import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV !== 'production';

// React's dev build needs eval() to reconstruct stack traces; it never uses eval in production.
// Allow it only in development so the production CSP stays strict.
const scriptSrc = isDev ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'" : "script-src 'self' 'unsafe-inline'";

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(self)' },
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      scriptSrc,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self'",
      // Network finder map (src/app/c/network/NetworkMap.tsx): OpenFreeMap styles, tiles, fonts and sprites, and
      // MapLibre's worker, which it starts from a blob URL.
      "connect-src 'self' https://tiles.openfreemap.org",
      "worker-src 'self' blob:",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; '),
  },
];

// Document reading (src/server/adapters/ocr.ts) runs open-source OCR in a worker thread. The worker script, its
// WebAssembly core and the English model are loaded by path at run time, so the bundler must leave these packages
// alone and the deployment trace must carry their files.
const OCR_PACKAGES = ['tesseract.js', 'tesseract.js-core', '@tesseract.js-data/eng', 'unpdf', '@napi-rs/canvas'];
const OCR_FILES = [
  './node_modules/tesseract.js/**/*',
  './node_modules/tesseract.js-core/package.json',
  './node_modules/tesseract.js-core/index.js',
  // Each core is a loader (.js) that reads its WebAssembly (.wasm) from disk. tesseract.js 7 passes a boolean where its
  // Node loader expects an OEM value, so on Node it loads the full core that suits the CPU, not the LSTM-only one: ship
  // both, or reading fails on the deployment with "Cannot find module". The .wasm.js copies inline the same WebAssembly
  // for browsers and are left out, which keeps about 11 MB off every function.
  ...['', '-simd', '-relaxedsimd'].flatMap((cpu) => ['', '-lstm'].flatMap((model) =>
    ['js', 'wasm'].map((ext) => `./node_modules/tesseract.js-core/tesseract-core${cpu}${model}.${ext}`))),
  './node_modules/@tesseract.js-data/eng/package.json',
  './node_modules/@tesseract.js-data/eng/index.js',
  './node_modules/@tesseract.js-data/eng/4.0.0_best_int/**/*',
  ...['bmp-js', 'idb-keyval', 'is-url', 'node-fetch', 'regenerator-runtime', 'wasm-feature-detect', 'zlibjs', 'whatwg-url', 'tr46', 'webidl-conversions']
    .map((name) => `./node_modules/${name}/**/*`),
];

const config: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: OCR_PACKAGES,
  outputFileTracingIncludes: { '/c/claims/**': OCR_FILES },
  // forbidden() for role-gated pages inside a portal (src/server/portal.ts).
  experimental: { authInterrupts: true },
  headers() {
    return [
      {
        source: '/:path*',
        headers: securityHeaders,
      },
    ];
  },
};

export default config;
