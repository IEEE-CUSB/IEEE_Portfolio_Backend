import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AwardsRepository } from 'src/awards/awards.repository';
import { CreateAwardDto } from './dto/create-award.dto';
import { UpdateAwardDto } from './dto/update-award.dto';
import { ERROR_MESSAGES } from 'src/constants/swagger-messages';
import { MediaService } from 'src/media/media.service';
import { resolveMediaFolder } from 'src/media/media.utils';
import { OrgUnitOwnershipService } from 'src/org-units/org-unit-ownership.service';

const AWARDS_MEDIA_FOLDER = resolveMediaFolder(
  'AWARDS_IMAGES_FILE_NAME',
  'awards',
);

@Injectable()
export class AdminAwardsService {
  constructor(
    private readonly awardsRepository: AwardsRepository,
    private readonly mediaService: MediaService,
    private readonly orgUnitOwnershipService: OrgUnitOwnershipService,
  ) {}

  async create(createAwardDto: CreateAwardDto) {
    await this.orgUnitOwnershipService.assertOwnerType(
      createAwardDto.org_unit_id,
      'award',
    );

    const award = this.awardsRepository.create({
      ...createAwardDto,
      image_url: null,
      image_public_id: null,
    });

    return await this.awardsRepository.save(award);
  }

  async update(id: string, updateAwardDto: UpdateAwardDto) {
    const award = await this.getAwardOrFail(id);
    const { org_unit_id, ...awardFields } = updateAwardDto;

    await this.orgUnitOwnershipService.assertOwnerType(org_unit_id, 'award');

    Object.assign(award, awardFields);
    if (org_unit_id !== undefined) award.org_unit_id = org_unit_id;

    return this.awardsRepository.save(award);
  }

  async uploadImage(id: string, image: any) {
    const award = await this.getAwardOrFail(id);

    if (!image) {
      throw new BadRequestException(ERROR_MESSAGES.IMAGE_IS_REQUIRED);
    }

    const previousPublicId = award.image_public_id;
    const uploadedImage = await this.mediaService.uploadImage(
      image,
      AWARDS_MEDIA_FOLDER,
    );

    award.image_url = uploadedImage.url;
    award.image_public_id = uploadedImage.public_id;

    const savedAward = await this.awardsRepository.save(award);
    if (previousPublicId) {
      await this.mediaService.deleteImage(previousPublicId);
    }

    return savedAward;
  }

  async removeImage(id: string) {
    const award = await this.getAwardOrFail(id);

    if (!award.image_public_id) {
      throw new NotFoundException(ERROR_MESSAGES.IMAGE_NOT_FOUND);
    }

    const publicId = award.image_public_id;
    award.image_url = null;
    award.image_public_id = null;

    await this.awardsRepository.save(award);
    await this.mediaService.deleteImage(publicId);

    return award;
  }

  async remove(id: string) {
    const award = await this.getAwardOrFail(id);

    await this.awardsRepository.remove(award);

    if (award.image_public_id) {
      await this.mediaService.deleteImage(award.image_public_id);
    }

    return { message: 'Award deleted successfully' };
  }

  private async getAwardOrFail(id: string) {
    const award = await this.awardsRepository.findById(id);

    if (!award) {
      throw new NotFoundException(ERROR_MESSAGES.AWARD_NOT_FOUND);
    }

    return award;
  }
}
