import { ExtractedPage } from './pdf.service';

export interface DocumentChunk {
  page: number;
  chunkIndex: number;
  text: string;
}

export function chunkPages(
  pages: ExtractedPage[],
  chunkSize = 1100,
  overlap = 200
): DocumentChunk[] {
  const results: DocumentChunk[] = [];
  let globalIndex = 0;

  for (const page of pages) {
    const cleanText = page.text.replace(/\r\n/g, '\n').trim();
    if (!cleanText) continue;

    let start = 0;
    while (start < cleanText.length) {
      let end = Math.min(start + chunkSize, cleanText.length);

      // Prefer breaking on newline so table rows aren't cut mid-row
      if (end < cleanText.length) {
        const lastNewline = cleanText.lastIndexOf('\n', end);
        if (lastNewline > start + Math.floor(chunkSize * 0.5)) {
          end = lastNewline;
        }
      }

      const slice = cleanText.slice(start, end).trim();
      if (slice) {
        results.push({
          page: page.pageNumber,
          chunkIndex: globalIndex++,
          text: slice,
        });
      }

      if (end >= cleanText.length) break;
      start = Math.max(0, end - overlap);
    }
  }

  return results;
}
