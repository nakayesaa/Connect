import { BadRequestException, Injectable, Logger, NotFoundException, PayloadTooLargeException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

export const MAX_COVER_BYTES = 5 * 1024 * 1024;
export type CoverFile = { buffer: Buffer; size: number; mimetype: string };

@Injectable()
export class PlanCoverService {
  private readonly root = resolve(process.env.UPLOAD_DIR || 'uploads', 'plans');
  private readonly logger = new Logger(PlanCoverService.name);

  // Validates the generated filename before resolving its storage path.
  private filePath(filename: string) {
    if (!/^[a-f0-9-]+\.(jpg|png|webp)$/.test(filename)) throw new NotFoundException('Cover image not found');
    return resolve(this.root, filename);
  }

  // Validates image size, MIME type, and file signature before saving the cover.
  async store(file: CoverFile | undefined) {
    if (!file || !file.buffer.length) throw new BadRequestException('A cover image is required');
    if (file.size > MAX_COVER_BYTES) throw new PayloadTooLargeException('Cover image must be 5 MB or smaller');
    const buffer = file.buffer;
    const isJpeg = buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
    const isPng = buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const isWebp = buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP';
    const extension = isJpeg && file.mimetype === 'image/jpeg' ? 'jpg'
      : isPng && file.mimetype === 'image/png' ? 'png'
        : isWebp && file.mimetype === 'image/webp' ? 'webp' : null;
    if (!extension) throw new BadRequestException('Cover must be a JPEG, PNG, or WebP image');
    const filename = `${randomUUID()}.${extension}`;
    await mkdir(this.root, { recursive: true });
    await writeFile(this.filePath(filename), buffer, { flag: 'wx' });
    return filename;
  }

  // Reads the stored cover and determines its response MIME type.
  async read(filename: string) {
    try {
      const buffer = await readFile(this.filePath(filename));
      return { buffer, type: filename.endsWith('.jpg') ? 'image/jpeg' : filename.endsWith('.png') ? 'image/png' : 'image/webp' };
    } catch {
      throw new NotFoundException('Cover image not found');
    }
  }

  // Removes an obsolete cover file from local storage.
  async remove(filename: string | null) {
    if (!filename) return;
    try {
      await unlink(this.filePath(filename));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') this.logger.warn('Unable to remove plan cover');
    }
  }
}
