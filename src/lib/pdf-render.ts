import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import type { ReactElement } from "react";

export async function renderPdfWithRetry(
  element: ReactElement<DocumentProps>,
  maxAttempts = 3
): Promise<Buffer> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await renderToBuffer(element);
    } catch (err) {
      lastErr = err;
      if (attempt < maxAttempts) {
        const backoff = 500 * Math.pow(2, attempt - 1);
        await new Promise((r) => setTimeout(r, backoff));
      }
    }
  }
  throw lastErr instanceof Error
    ? lastErr
    : new Error(`PDF render failed: ${String(lastErr)}`);
}
