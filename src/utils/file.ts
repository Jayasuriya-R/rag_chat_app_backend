import fs from 'fs/promises';
import { logger } from '../config/logger';

/** Deletes a file and never throws; a missing file is not an error. */
export async function safeUnlink(filePath: string | undefined | null): Promise<void> {
  if (!filePath) return;
  try {
    await fs.unlink(filePath);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      logger.warn('Failed to delete file', {
        filePath,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
}

/** True when the file starts with the "%PDF-" magic bytes. */
export async function hasPdfSignature(filePath: string): Promise<boolean> {
  const handle = await fs.open(filePath, 'r');
  try {
    const buf = Buffer.alloc(5);
    await handle.read(buf, 0, 5, 0);
    return buf.toString('latin1') === '%PDF-';
  } finally {
    await handle.close();
  }
}
