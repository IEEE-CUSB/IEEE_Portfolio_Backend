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
import { RbacService } from 'src/rbac/rbac.service';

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
    private readonly rbacService: RbacService,
  ) {}

  async create(createAwardDto: CreateAwardDto, userId: string) {
    await this.orgUnitOwnershipService.assertOwnerType(
      createAwardDto.org_unit_id,
      'award',
    );

    await this.rbacService.assertCan(
      userId,
      'award:create',
      createAwardDto.org_unit_id,
    );

    const award = this.awardsRepository.create({
      ...createAwardDto,
      image_url: null,
      image_public_id: null,
    });

    return this.awardsRepository.save(award);
  }

  async update(id: string, updateAwardDto: UpdateAwardDto, userId: string) {
    const award = await this.getAwardOrFail(id);

    const { org_unit_id, ...awardFields } = updateAwardDto;

    // Always authorize against the current owner.
    await this.rbacService.assertCan(userId, 'award:update', award.org_unit_id);

    // If ownership is changing, validate and authorize the destination.
    if (org_unit_id !== undefined && org_unit_id !== award.org_unit_id) {
      await this.orgUnitOwnershipService.assertOwnerType(org_unit_id, 'award');

      await this.rbacService.assertCan(userId, 'award:update', org_unit_id);

      award.org_unit_id = org_unit_id;
    }

    Object.assign(award, awardFields);

    return this.awardsRepository.save(award);
  }

  async uploadImage(id: string, image: any, userId: string) {
    const award = await this.getAwardOrFail(id);

    await this.rbacService.assertCan(userId, 'award:update', award.org_unit_id);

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

  async removeImage(id: string, userId: string) {
    const award = await this.getAwardOrFail(id);

    await this.rbacService.assertCan(userId, 'award:update', award.org_unit_id);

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

  async remove(id: string, userId: string) {
    const award = await this.getAwardOrFail(id);

    await this.rbacService.assertCan(userId, 'award:delete', award.org_unit_id);

    await this.awardsRepository.remove(award);

    if (award.image_public_id) {
      await this.mediaService.deleteImage(award.image_public_id);
    }

    return {
      message: 'Award deleted successfully',
    };
  }

  private async getAwardOrFail(id: string) {
    const award = await this.awardsRepository.findById(id);

    if (!award) {
      throw new NotFoundException(ERROR_MESSAGES.AWARD_NOT_FOUND);
    }

    return award;
  }
}
