declare module 'jschardet' {
  export interface DetectResult {
    encoding: string;
    confidence: number;
  }
  export function detect(
    str: string,
    opts?: { minimumThreshold?: number; returnAbsoluteConfidence?: boolean },
  ): DetectResult | null;
  const jschardet: { detect: typeof detect };
  export default jschardet;
}

declare module 'html-to-docx' {
  const htmlToDocx: (
    html: string,
    headerHtml?: string | null,
    config?: Record<string, unknown>,
  ) => Promise<Buffer>;
  export default htmlToDocx;
}

declare module 'mammoth' {
  export interface MammothResult {
    value: string;
    messages: Array<{ type: string; message: string }>;
  }
  export function convertToHtml(input: {
    buffer: Buffer;
  }): Promise<MammothResult>;
  export function extractRawText(input: {
    buffer: Buffer;
  }): Promise<MammothResult>;
}
