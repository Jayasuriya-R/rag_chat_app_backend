import fs from 'fs/promises';
import pdfParse from 'pdf-parse';

export interface ExtractedPage {
  pageNumber: number;
  text: string;
}

export interface ParsedPdfResult {
  pageCount: number;
  pages: ExtractedPage[];
}

/**
 * Extracts text per page while preserving line breaks and column spacing
 * so tabular rows stay intact for chunking and LLM reasoning.
 */
export async function extractPdfPages(filePath: string): Promise<ParsedPdfResult> {
  const dataBuffer = await fs.readFile(filePath);
  const pages: ExtractedPage[] = [];
  let pageCounter = 0;

  const parsed = await pdfParse(dataBuffer, {
    pagerender: async (pageData: {
      getTextContent: () => Promise<{
        items: Array<{ str: string; transform: number[]; width?: number }>;
      }>;
    }) => {
      pageCounter += 1;
      const textContent = await pageData.getTextContent();

      // Sort items top-to-bottom (descending Y), then left-to-right (ascending X)
      const items = [...textContent.items].sort((a, b) => {
        const yDiff = Math.abs(b.transform[5] - a.transform[5]);
        if (yDiff > 4) {
          return b.transform[5] - a.transform[5];
        }
        return a.transform[4] - b.transform[4];
      });

      const lines: string[] = [];
      let currentLine: string[] = [];
      let lastY: number | null = null;
      let lastX: number | null = null;

      for (const item of items) {
        const str = item.str.trim();
        if (!str) continue;

        const x = item.transform[4];
        const y = item.transform[5];

        if (lastY !== null && Math.abs(y - lastY) > 4) {
          lines.push(currentLine.join(' ').trim());
          currentLine = [str];
        } else {
          // Use pipe delimiter when horizontal gap indicates table columns
          if (lastX !== null && x - lastX > 28) {
            currentLine.push(`| ${str}`);
          } else {
            currentLine.push(str);
          }
        }
        lastY = y;
        lastX = x + (item.width || str.length * 4);
      }

      if (currentLine.length > 0) {
        lines.push(currentLine.join(' ').trim());
      }

      const pageText = lines.filter(Boolean).join('\n');
      pages.push({ pageNumber: pageCounter, text: pageText });
      return pageText;
    },
  });

  return {
    pageCount: parsed.numpages || pages.length,
    pages,
  };
}
