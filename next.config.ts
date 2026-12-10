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
  './node_modules/tesseract.js-core/tesseract-core-*lstm*',
  // tesseract.js 7 passes a boolean where its Node core loader expects an OEM value, so on Node it always loads the
  // full (non-LSTM) core that suits the CPU. Ship those too, or reading fails on the deployment with "Cannot find module".
  ...['tesseract-core', 'tesseract-core-simd', 'tesseract-core-relaxedsimd']
    .flatMap((core) => [`./node_modules/tesseract.js-core/${core}.js`, `./node_modules/tesseract.js-core/${core}.wasm`]),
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
