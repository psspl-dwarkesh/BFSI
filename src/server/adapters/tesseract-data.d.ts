// The English OCR model package ships plain CommonJS with no types: { code, gzip, langPath }.
declare module '@tesseract.js-data/eng' {
  const data: { code: string; gzip: boolean; langPath: string };
  export default data;
  export const langPath: string;
}
