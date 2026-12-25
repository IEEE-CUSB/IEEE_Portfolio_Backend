import sharp from 'sharp';
import { loadVtoolsManifest, seedVtoolsEvents } from './vtools-events.seed';

describe('vtools-events.seed', () => {
  describe('loadVtoolsManifest', () => {
    it('loads all 48 cleaned vTools events matching backend and admin portal constraints', () => {
      const manifest = loadVtoolsManifest();
      expect(manifest).toHaveLength(48);

      const ids = new Set(manifest.map((e) => e.vtools_id));
      expect(ids.size).toBe(48);

      let withCover = 0;
      let totalGallery = 0;
      let totalSpeakers = 0;

      for (const item of manifest) {
        expect(item.title.length).toBeGreaterThanOrEqual(6);
        expect(item.title.length).toBeLessThanOrEqual(100);
        expect(item.description.length).toBeGreaterThanOrEqual(6);
        expect(item.description.length).toBeLessThanOrEqual(10000);
        expect(item.location.length).toBeGreaterThanOrEqual(3);
        expect(item.location.length).toBeLessThanOrEqual(100);
        expect(new Date(item.start_time).getTime()).toBeLessThan(
          new Date(item.end_time).getTime(),
        );
        expect(new Date(item.registration_deadline).getTime()).toBeLessThan(
          new Date(item.start_time).getTime(),
        );

        if (item.cover_image_url) {
          withCover++;
          expect(item.gallery_images.length).toBeGreaterThanOrEqual(1);
          expect(item.gallery_images[0].url).toBe(item.cover_image_url);
          expect(item.gallery_images[0].is_cover).toBe(true);
        }

        totalGallery += item.gallery_images.length;
        totalSpeakers += item.speakers.length;
      }

      expect(withCover).toBe(27);
      expect(totalGallery).toBe(75);
      expect(totalSpeakers).toBe(20);
    });
  });

  describe('seedVtoolsEvents', () => {
    it('short-circuits cleanly when all 48 vTools events already exist', async () => {
      const manifest = loadVtoolsManifest();
      const mockEventRepo = {
        find: jest
          .fn()
          .mockResolvedValue(
            manifest.map((m) => ({ id: `uuid-${m.vtools_id}`, vtools_id: m.vtools_id })),
          ),
      };
      const mockDataSource = {
        getRepository: jest.fn().mockReturnValue(mockEventRepo),
        transaction: jest.fn(),
      } as any;
      const mockMediaService = {
        uploadImage: jest.fn(),
      } as any;

      const result = await seedVtoolsEvents(mockDataSource, mockMediaService);

      expect(result).toEqual({ inserted: 0, skipped: 48, imagesUploaded: 0 });
      expect(mockMediaService.uploadImage).not.toHaveBeenCalled();
      expect(mockDataSource.transaction).not.toHaveBeenCalled();
    });

    it('supports dry-run mode without writing to DB or uploading images', async () => {
      const mockEventRepo = {
        find: jest.fn().mockResolvedValue([]),
      };
      const mockDataSource = {
        getRepository: jest.fn().mockReturnValue(mockEventRepo),
        transaction: jest.fn(),
      } as any;
      const mockMediaService = {
        uploadImage: jest.fn(),
      } as any;

      const result = await seedVtoolsEvents(mockDataSource, mockMediaService, {
        dryRun: true,
      });

      expect(result).toEqual({ inserted: 48, skipped: 0, imagesUploaded: 0 });
      expect(mockMediaService.uploadImage).not.toHaveBeenCalled();
      expect(mockDataSource.transaction).not.toHaveBeenCalled();
    });

    it('normalizes images with sharp, uploads cover to primary & gallery (sort_order 0), and saves event + speakers', async () => {
      const manifest = loadVtoolsManifest();
      // Mark 47 events as existing so only event 547835 (1 cover image, 2 speakers) runs
      const targetId = 547835;
      const existing = manifest
        .filter((m) => m.vtools_id !== targetId)
        .map((m) => ({ id: `uuid-${m.vtools_id}`, vtools_id: m.vtools_id }));

      const samplePng = await sharp({
        create: {
          width: 4,
          height: 4,
          channels: 3,
          background: { r: 0, g: 102, b: 153 },
        },
      })
        .png()
        .toBuffer();

      const originalFetch = global.fetch;
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        statusText: 'OK',
        headers: new Headers({ 'content-type': 'image/png' }),
        arrayBuffer: async () =>
          samplePng.buffer.slice(
            samplePng.byteOffset,
            samplePng.byteOffset + samplePng.byteLength,
          ),
      } as any);

      const savedEntities: any[] = [];
      const mockManager = {
        findOne: jest.fn().mockResolvedValue(null),
        create: jest.fn((_entity, data) => ({ ...data })),
        save: jest.fn(async (arg1, arg2) => {
          const payload = arg2 ?? arg1;
          savedEntities.push(payload);
          if (!Array.isArray(payload)) {
            return { ...payload, id: 'saved-event-uuid' };
          }
          return payload;
        }),
      };

      const mockEventRepo = {
        find: jest.fn().mockResolvedValue(existing),
      };
      const mockUserRepo = {
        findOne: jest.fn().mockResolvedValue({ id: 'admin-uuid' }),
      };
      const mockCategoryRepo = {
        findOne: jest
          .fn()
          .mockResolvedValue({ id: 'cat-professional-uuid', name: 'Professional' }),
      };

      const mockDataSource = {
        getRepository: jest.fn((entity) => {
          if (entity.name === 'Event') return mockEventRepo;
          if (entity.name === 'User') return mockUserRepo;
          if (entity.name === 'Category') return mockCategoryRepo;
          return {};
        }),
        transaction: jest.fn(async (cb) => cb(mockManager)),
      } as any;

      let uploadSeq = 0;
      const mockMediaService = {
        uploadImage: jest.fn(async (_file, folder) => {
          uploadSeq++;
          return {
            url: `https://storage.ieeecusb.org/ieee-storage/${folder}/img-${uploadSeq}.webp`,
            public_id: `${folder}/img-${uploadSeq}.webp`,
            bytes: 123,
            format: 'webp',
            width: 4,
            height: 4,
          };
        }),
      } as any;

      try {
        const result = await seedVtoolsEvents(mockDataSource, mockMediaService);

        expect(result).toEqual({ inserted: 1, skipped: 47, imagesUploaded: 2 });
        // Downloaded once, uploaded twice with distinct keys: primary + gallery[0]
        expect(global.fetch).toHaveBeenCalledTimes(1);
        expect(mockMediaService.uploadImage).toHaveBeenCalledTimes(2);
        expect(mockMediaService.uploadImage.mock.calls[0][1]).toBe('events-primary');
        expect(mockMediaService.uploadImage.mock.calls[1][1]).toBe('events');

        const savedEvent = savedEntities[0];
        const savedGallery = savedEntities[1];
        const savedSpeakers = savedEntities[2];

        expect(savedEvent.vtools_id).toBe(547835);
        expect(savedEvent.image_public_id).toBe('events-primary/img-1.webp');
        expect(savedGallery).toHaveLength(1);
        expect(savedGallery[0].sort_order).toBe(0);
        expect(savedGallery[0].image_public_id).toBe('events/img-2.webp');
        expect(savedSpeakers).toHaveLength(2);
        expect(savedSpeakers[0].name).toBe('Haneen Magdy');
        expect(savedSpeakers[1].name).toBe('Khadija Zakaria');
      } finally {
        global.fetch = originalFetch;
      }
    });
  });
});
