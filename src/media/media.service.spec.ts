import { BadRequestException } from '@nestjs/common';
import { readFileSync } from 'fs';
import { join } from 'path';
import sharp from 'sharp';
import { StorageService } from '../storage/storage.service';
import { MediaService } from './media.service';

// 64x48 iPhone-style (HEVC) photo: left half red, right half blue
const heic = readFileSync(join(__dirname, '../../test/fixtures/sample.heic'));

describe('MediaService.uploadImage', () => {
  const uploadFile = jest.fn();
  const service = new MediaService({
    uploadFile,
  } as unknown as StorageService);
  const previousCloudinary = process.env.USE_CLOUDINARY;

  beforeEach(() => {
    process.env.USE_CLOUDINARY = 'false';
    uploadFile.mockReset();
    uploadFile.mockResolvedValue({ fileUrl: 'url', fileKey: 'key' });
  });

  afterAll(() => {
    if (previousCloudinary === undefined) delete process.env.USE_CLOUDINARY;
    else process.env.USE_CLOUDINARY = previousCloudinary;
  });

  const uploaded = () =>
    (
      uploadFile.mock.calls as [{ fileName: string; fileBuffer: Buffer }][]
    )[0][0];

  it('converts a HEIC photo to WebP, keeping its size and colours', async () => {
    await service.uploadImage(
      { buffer: heic, originalname: 'IMG_0001.HEIC' },
      'events',
    );

    const { fileName, fileBuffer } = uploaded();
    expect(fileName).toBe('IMG_0001.webp');
    const meta = await sharp(fileBuffer).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(['webp', 64, 48]);

    const { data, info } = await sharp(fileBuffer)
      .raw()
      .toBuffer({ resolveWithObject: true });
    const pixel = (x: number) =>
      data.subarray((24 * 64 + x) * info.channels).subarray(0, 3);
    expect(pixel(8)[0]).toBeGreaterThan(200); // red on the left
    expect(pixel(8)[2]).toBeLessThan(60);
    expect(pixel(56)[2]).toBeGreaterThan(200); // blue on the right
    expect(pixel(56)[0]).toBeLessThan(60);
  });

  it('refuses a damaged HEIC photo with a clear message', async () => {
    await expect(
      service.uploadImage(
        { buffer: heic.subarray(0, 60), originalname: 'broken.heic' },
        'events',
      ),
    ).rejects.toThrow(BadRequestException);
    expect(uploadFile).not.toHaveBeenCalled();
  });

  it.each(['png', 'jpeg', 'avif'] as const)('still converts %s', async (f) => {
    const buffer = await sharp({
      create: { width: 10, height: 6, channels: 3, background: 'red' },
    })
      .toFormat(f)
      .toBuffer();
    await service.uploadImage({ buffer, originalname: `a.${f}` }, 'events');
    const meta = await sharp(uploaded().fileBuffer).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(['webp', 10, 6]);
  });
});
