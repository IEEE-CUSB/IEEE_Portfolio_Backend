import { BadRequestException } from '@nestjs/common';
import decodeHeic from 'heic-decode';
import sharp, { Sharp } from 'sharp';

const HEIC_BRANDS = ['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx'];

// Decoded photos take 4 bytes per pixel in memory. iPhones go up to 48 MP.
const MAX_PIXELS = 64_000_000;

/** Detects HEIC by content: browsers often send no type for these files. */
export function isHeic(buffer: Buffer): boolean {
  if (buffer.length < 16 || buffer.toString('latin1', 4, 8) !== 'ftyp') {
    return false;
  }
  // Main brand at 8, then (after a 4-byte version) the compatible brands.
  const end = Math.min(buffer.readUInt32BE(0), buffer.length);
  for (let i = 8; i + 4 <= end; i += 4) {
    if (HEIC_BRANDS.includes(buffer.toString('latin1', i, i + 4))) return true;
  }
  return false;
}

/**
 * Opens a HEIC photo (iPhone) with sharp. sharp's own build cannot read HEIC,
 * so the pixels are decoded first.
 */
export async function heicToSharp(buffer: Buffer): Promise<Sharp> {
  let images: Awaited<ReturnType<typeof decodeHeic.all>> | undefined;
  try {
    images = await decodeHeic.all({ buffer });
    const photo = images[0];
    if (photo.width * photo.height > MAX_PIXELS) {
      throw new BadRequestException('This HEIC photo is too large.');
    }
    const { data, width, height } = await photo.decode();
    return sharp(data, { raw: { width, height, channels: 4 } });
  } catch (error) {
    if (error instanceof BadRequestException) throw error;
    throw new BadRequestException(
      'Could not read this HEIC photo. Try another photo, or save it as JPG.',
    );
  } finally {
    images?.dispose();
  }
}
