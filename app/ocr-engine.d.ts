// Tesseract's browser build (vite.config.js alias '@ocr-engine'), as much as app/ocr.js uses:
// its one export is the library object.
type OcrWorker = {
  recognize(image: Blob): Promise<{ data: { text: string } }>,
  terminate(): Promise<unknown>,
};
declare const tesseract: {
  createWorker(langs: string, oem: number, options: { workerPath: string, corePath: string, langPath: string, workerBlobURL: boolean }): Promise<OcrWorker>,
};
export default tesseract;
