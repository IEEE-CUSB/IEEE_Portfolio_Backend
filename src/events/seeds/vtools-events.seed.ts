import { NestFactory } from '@nestjs/core';
import { createHash } from 'crypto';
import { existsSync, readFileSync } from 'fs';
import { resolve } from 'path';
import sharp from 'sharp';
import { DataSource, In } from 'typeorm';
import { AppModule } from '../../app.module';
import {
  Category,
  CategoryType,
} from '../../categories/entities/category.entity';
import { MediaService } from '../../media/media.service';
import { resolveMediaFolder } from '../../media/media.utils';
import { User } from '../../users/entities/user.entity';
import { EventImage } from '../entities/event-image.entity';
import { EventSpeaker } from '../entities/event-speaker.entity';
import { Event, EventLocationType } from '../entities/event.entity';

interface SeedGalleryImage {
  url: string;
  caption: string | null;
  is_cover: boolean;
}

interface SeedSpeaker {
  name: string;
  affiliation: string | null;
  topic: string | null;
  topic_description: string | null;
  bio: string | null;
  profile_url: string | null;
  image_url: string | null;
  sort_order: number;
}

export interface SeedVtoolsEvent {
  vtools_id: number;
  vtools_url: string;
  title: string;
  description: string;
  category_name: string;
  sub_category: string | null;
  location: string;
  location_type: EventLocationType;
  map_url: string | null;
  start_time: string;
  end_time: string;
  registration_deadline: string;
  capacity: number;
  attendees_count: number;
  ieee_members_count: number;
  hosts: string[];
  cosponsors: string[] | null;
  tags: string[];
  is_published: boolean;
  cover_image_url: string | null;
  gallery_images: SeedGalleryImage[];
  speakers: SeedSpeaker[];
}

const MAX_IMAGE_SIDE_PX = 2560;
const DOWNLOAD_TIMEOUT_MS = 25_000;
const DOWNLOAD_RETRIES = 3;
const UPLOAD_RETRIES = 5;

const EVENTS_PRIMARY_MEDIA_FOLDER = resolveMediaFolder(
  'EVENTS_PRIMARY_IMAGES_FILE_NAME',
  'events-primary',
);
const EVENTS_GALLERY_MEDIA_FOLDER = resolveMediaFolder(
  'EVENTS_IMAGES_FILE_NAME',
  'events',
);

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export function loadVtoolsManifest(): SeedVtoolsEvent[] {
  const candidates = [
    resolve(__dirname, 'vtools-events.data.json'),
    resolve(process.cwd(), 'src/events/seeds/vtools-events.data.json'),
  ];

  const filePath = candidates.find((p) => existsSync(p));
  if (!filePath) {
    throw new Error(
      `vtools-events.data.json not found. Checked: ${candidates.join(', ')}`,
    );
  }

  const raw = readFileSync(filePath, 'utf-8');
  return JSON.parse(raw) as SeedVtoolsEvent[];
}

async function downloadImageBuffer(url: string): Promise<Buffer> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= DOWNLOAD_RETRIES; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS);
    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': 'IEEE-CUSB-Seeder/1.0' },
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`);
      }
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.toLowerCase().startsWith('image/')) {
        throw new Error(`Unexpected content-type: ${contentType}`);
      }
      const arrayBuf = await response.arrayBuffer();
      const buf = Buffer.from(arrayBuf);
      if (buf.length === 0) {
        throw new Error('Downloaded empty buffer');
      }
      return buf;
    } catch (err) {
      lastError = err;
      if (attempt < DOWNLOAD_RETRIES) {
        await sleep(800 * attempt);
      }
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}

/**
 * Matches the portal's max-2560px downscale + auto EXIF orientation before
 * handing the buffer to MediaService (which converts to WebP quality 80 and
 * uploads to MinIO/R2 or Cloudinary).
 */
async function normalizeImageBuffer(raw: Buffer): Promise<Buffer> {
  return sharp(raw)
    .rotate()
    .resize({
      width: MAX_IMAGE_SIDE_PX,
      height: MAX_IMAGE_SIDE_PX,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .toBuffer();
}

async function uploadWebpWithRetry(
  mediaService: MediaService,
  buffer: Buffer,
  fileName: string,
  folder: string,
) {
  let lastError: unknown;
  for (let attempt = 1; attempt <= UPLOAD_RETRIES; attempt++) {
    try {
      return await mediaService.uploadImage(
        { buffer, originalname: fileName },
        folder,
      );
    } catch (err) {
      lastError = err;
      if (attempt < UPLOAD_RETRIES) {
        // Handles transient MinIO startup / bucket creation races on fresh deploys
        await sleep(2000 * attempt);
      }
    }
  }
  throw lastError;
}

async function resolveCreatorUserId(dataSource: DataSource): Promise<string> {
  const userRepo = dataSource.getRepository(User);

  const superAdmin = await userRepo.findOne({
    where: { email: 'admin@ieeecusb.org' },
  });
  if (superAdmin) return superAdmin.id;

  const anyAdmin = await userRepo
    .createQueryBuilder('u')
    .leftJoin('u.role', 'r')
    .where('r.name IN (:...roles)', { roles: ['Super Admin', 'Admin'] })
    .orderBy('u.created_at', 'ASC')
    .getOne();
  if (anyAdmin) return anyAdmin.id;

  const firstUser = await userRepo.findOne({
    where: {},
    order: { created_at: 'ASC' },
  });
  if (firstUser) return firstUser.id;

  throw new Error(
    'No user found in the database to assign as events.created_by. Run migrations first.',
  );
}

async function ensureEventCategories(
  dataSource: DataSource,
  categoryNames: string[],
): Promise<Map<string, string>> {
  const categoryRepo = dataSource.getRepository(Category);
  const uniqueNames = Array.from(new Set(categoryNames));
  const map = new Map<string, string>();

  for (const name of uniqueNames) {
    let category = await categoryRepo.findOne({
      where: { name, type: CategoryType.EVENT },
    });

    if (!category) {
      category = categoryRepo.create({
        name,
        type: CategoryType.EVENT,
      });
      category = await categoryRepo.save(category);
      console.log(`[Seed:vTools] Created EVENT category: ${name}`);
    }

    map.set(name, category.id);
  }

  return map;
}

export async function seedVtoolsEvents(
  dataSource: DataSource,
  mediaService: MediaService,
  options: { dryRun?: boolean } = {},
): Promise<{ inserted: number; skipped: number; imagesUploaded: number }> {
  const manifest = loadVtoolsManifest();
  const allVtoolsIds = manifest.map((e) => e.vtools_id);

  const eventRepo = dataSource.getRepository(Event);
  const existingRows = await eventRepo.find({
    select: ['id', 'vtools_id'],
    where: { vtools_id: In(allVtoolsIds) },
  });
  const existingSet = new Set(
    existingRows
      .map((r) => r.vtools_id)
      .filter((id): id is number => typeof id === 'number'),
  );

  const pending = manifest.filter((e) => !existingSet.has(e.vtools_id));
  if (pending.length === 0) {
    console.log(
      `[Seed:vTools] All ${manifest.length} vTools events already present — skipping.`,
    );
    return { inserted: 0, skipped: manifest.length, imagesUploaded: 0 };
  }

  if (options.dryRun) {
    const totalGallery = pending.reduce(
      (sum, e) => sum + e.gallery_images.length,
      0,
    );
    const totalSpeakers = pending.reduce(
      (sum, e) => sum + e.speakers.length,
      0,
    );
    console.log(
      `[Seed:vTools] DRY RUN: Would insert ${pending.length} events (${existingSet.size} already present), ${totalGallery} gallery images (+ cover copies), and ${totalSpeakers} speakers.`,
    );
    return {
      inserted: pending.length,
      skipped: existingSet.size,
      imagesUploaded: 0,
    };
  }

  const creatorId = await resolveCreatorUserId(dataSource);
  const categoryMap = await ensureEventCategories(
    dataSource,
    pending.map((e) => e.category_name),
  );

  let inserted = 0;
  let imagesUploaded = 0;

  console.log(
    `[Seed:vTools] Importing ${pending.length} new vTools events (${existingSet.size} already present)...`,
  );

  for (const item of pending) {
    // Download each unique remote URL once per event, normalize to <=2560px,
    // and upload via MediaService (converts to WebP quality 80 -> MinIO/R2).
    const bufferCache = new Map<string, Buffer>();
    const fetchNormalized = async (url: string): Promise<Buffer | null> => {
      if (bufferCache.has(url)) return bufferCache.get(url)!;
      try {
        const raw = await downloadImageBuffer(url);
        const normalized = await normalizeImageBuffer(raw);
        bufferCache.set(url, normalized);
        return normalized;
      } catch (err) {
        console.warn(
          `[Seed:vTools] [${item.vtools_id}] Failed to download image ${url}: ${err instanceof Error ? err.message : String(err)}`,
        );
        return null;
      }
    };

    // 1. Primary cover image (uploaded into events-primary/)
    let primaryUrl: string | null = null;
    let primaryPublicId: string | null = null;

    if (item.cover_image_url) {
      const coverBuf = await fetchNormalized(item.cover_image_url);
      if (coverBuf) {
        try {
          const uploaded = await uploadWebpWithRetry(
            mediaService,
            coverBuf,
            `vtools-${item.vtools_id}-cover.webp`,
            EVENTS_PRIMARY_MEDIA_FOLDER,
          );
          primaryUrl = uploaded.url;
          primaryPublicId = uploaded.public_id;
          imagesUploaded++;
        } catch (err) {
          console.warn(
            `[Seed:vTools] [${item.vtools_id}] Failed to upload cover image: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }
    }

    // 2. Gallery images (uploaded into events/, including cover at sort_order 0
    // with its own MinIO key so deleting a gallery image won't break the cover)
    const uploadedGallery: Array<{
      image_url: string;
      image_public_id: string;
      caption: string | null;
      sort_order: number;
    }> = [];
    const seenGalleryHashes = new Map<string, number>();

    for (let idx = 0; idx < item.gallery_images.length; idx++) {
      const gImg = item.gallery_images[idx];
      const buf = await fetchNormalized(gImg.url);
      if (!buf) continue;

      const hash = createHash('sha256').update(buf).digest('hex');
      if (seenGalleryHashes.has(hash)) {
        // Same photo appeared as both cover and a media attachment: keep once and preserve its caption if missing
        const existingIdx = seenGalleryHashes.get(hash)!;
        if (!uploadedGallery[existingIdx].caption && gImg.caption) {
          uploadedGallery[existingIdx].caption = gImg.caption;
        }
        continue;
      }

      try {
        const uploaded = await uploadWebpWithRetry(
          mediaService,
          buf,
          `vtools-${item.vtools_id}-gallery-${idx}.webp`,
          EVENTS_GALLERY_MEDIA_FOLDER,
        );
        seenGalleryHashes.set(hash, uploadedGallery.length);
        uploadedGallery.push({
          image_url: uploaded.url,
          image_public_id: uploaded.public_id,
          caption: gImg.caption,
          sort_order: uploadedGallery.length,
        });
        imagesUploaded++;
      } catch (err) {
        console.warn(
          `[Seed:vTools] [${item.vtools_id}] Failed to upload gallery image #${idx}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    // 3. Speaker images (if any speaker has a photo)
    const preparedSpeakers: Array<{
      speaker: SeedSpeaker;
      image_url: string | null;
      image_public_id: string | null;
    }> = [];

    for (const spk of item.speakers) {
      let spkImgUrl: string | null = null;
      let spkImgPublicId: string | null = null;
      if (spk.image_url) {
        const buf = await fetchNormalized(spk.image_url);
        if (buf) {
          try {
            const uploaded = await uploadWebpWithRetry(
              mediaService,
              buf,
              `vtools-${item.vtools_id}-speaker-${spk.sort_order}.webp`,
              EVENTS_GALLERY_MEDIA_FOLDER,
            );
            spkImgUrl = uploaded.url;
            spkImgPublicId = uploaded.public_id;
            imagesUploaded++;
          } catch (err) {
            console.warn(
              `[Seed:vTools] [${item.vtools_id}] Failed to upload speaker image (${spk.name}): ${err instanceof Error ? err.message : String(err)}`,
            );
          }
        }
      }
      preparedSpeakers.push({
        speaker: spk,
        image_url: spkImgUrl,
        image_public_id: spkImgPublicId,
      });
    }

    // 4. Persist event + gallery + speakers atomically
    await dataSource.transaction(async (manager) => {
      const alreadyThere = await manager.findOne(Event, {
        where: { vtools_id: item.vtools_id },
      });
      if (alreadyThere) return;

      const savedEvent = await manager.save(
        manager.create(Event, {
          vtools_id: item.vtools_id,
          vtools_url: item.vtools_url,
          title: item.title,
          description: item.description,
          category_id: categoryMap.get(item.category_name) ?? null,
          sub_category: item.sub_category,
          location: item.location,
          location_type: item.location_type,
          map_url: item.map_url,
          start_time: new Date(item.start_time),
          end_time: new Date(item.end_time),
          registration_deadline: new Date(item.registration_deadline),
          capacity: item.capacity,
          attendees_count: item.attendees_count,
          ieee_members_count: item.ieee_members_count,
          hosts: item.hosts,
          cosponsors: item.cosponsors,
          tags: item.tags,
          image_url: primaryUrl,
          image_public_id: primaryPublicId,
          created_by: creatorId,
          is_published: item.is_published,
          requires_approval: false,
          requires_cv: false,
        }),
      );

      if (uploadedGallery.length > 0) {
        const imgEntities = uploadedGallery.map((img) =>
          manager.create(EventImage, {
            event_id: savedEvent.id,
            image_url: img.image_url,
            image_public_id: img.image_public_id,
            caption: img.caption,
            sort_order: img.sort_order,
          }),
        );
        await manager.save(EventImage, imgEntities);
      }

      if (preparedSpeakers.length > 0) {
        const spkEntities = preparedSpeakers.map(
          ({ speaker, image_url, image_public_id }) =>
            manager.create(EventSpeaker, {
              event_id: savedEvent.id,
              name: speaker.name,
              affiliation: speaker.affiliation,
              topic: speaker.topic,
              topic_description: speaker.topic_description,
              bio: speaker.bio,
              profile_url: speaker.profile_url,
              image_url,
              image_public_id,
              sort_order: speaker.sort_order,
            }),
        );
        await manager.save(EventSpeaker, spkEntities);
      }
    });

    inserted++;
    console.log(
      `[Seed:vTools] (${inserted}/${pending.length}) Imported [${item.vtools_id}] "${item.title}" ` +
        `(cover=${Boolean(primaryUrl)}, gallery=${uploadedGallery.length}, speakers=${preparedSpeakers.length})`,
    );
  }

  console.log(
    `[Seed:vTools] Done! Inserted=${inserted}, Skipped=${existingSet.size}, WebP images uploaded=${imagesUploaded}.`,
  );
  return { inserted, skipped: existingSet.size, imagesUploaded };
}

async function bootstrap() {
  const args = new Set(process.argv.slice(2));
  const dryRun = args.has('--dry-run');
  const nonFatal =
    args.has('--non-fatal') || process.env.SEED_NON_FATAL === 'true';

  if (dryRun && args.has('--manifest-only')) {
    const manifest = loadVtoolsManifest();
    const withCover = manifest.filter((e) => e.cover_image_url).length;
    const totalGallery = manifest.reduce(
      (sum, e) => sum + e.gallery_images.length,
      0,
    );
    const totalSpeakers = manifest.reduce(
      (sum, e) => sum + e.speakers.length,
      0,
    );
    console.log(
      `[Seed:vTools] Manifest OK: ${manifest.length} events, ${withCover} with cover+gallery, ${totalGallery} gallery images, ${totalSpeakers} speakers.`,
    );
    return;
  }

  let app: Awaited<ReturnType<typeof NestFactory.createApplicationContext>> | null =
    null;
  try {
    app = await NestFactory.createApplicationContext(AppModule, {
      logger: ['error', 'warn'],
    });
    const dataSource = app.get(DataSource);
    const mediaService = app.get(MediaService);
    await seedVtoolsEvents(dataSource, mediaService, { dryRun });
  } catch (err) {
    console.error('[Seed:vTools] Seed failed:', err);
    if (!nonFatal) {
      process.exitCode = 1;
    } else {
      console.warn(
        '[Seed:vTools] SEED_NON_FATAL is enabled — allowing server startup to continue.',
      );
    }
  } finally {
    if (app) {
      await app.close();
    }
  }
}

if (require.main === module) {
  void bootstrap();
}
