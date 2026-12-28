import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OrgUnit, OrgUnitType } from './entities/org-unit.entity';
// import type { Instructor } from '../workshops/entities/instructor.entity';

type OwnedResource = 'event' | 'workshop' | 'vacancy' | 'award';

const OWNER_TYPES: Record<OwnedResource, readonly OrgUnitType[]> = {
  event: [OrgUnitType.BRANCH, OrgUnitType.SOCIETY, OrgUnitType.COMMITTEE],
  workshop: [OrgUnitType.BRANCH, OrgUnitType.SOCIETY, OrgUnitType.COMMITTEE],
  vacancy: [OrgUnitType.BRANCH, OrgUnitType.SOCIETY],
  award: [OrgUnitType.BRANCH, OrgUnitType.SOCIETY, OrgUnitType.COMMITTEE],
  // instructor: [OrgUnitType.BRANCH, OrgUnitType.SOCIETY, OrgUnitType.COMMITTEE],
};

@Injectable()
export class OrgUnitOwnershipService {
  constructor(
    @InjectRepository(OrgUnit)
    private readonly orgUnitsRepository: Repository<OrgUnit>,
  ) {}

  // wether the org unit exists or not
  async assertOrgUnitExists(orgUnitId?: string | null): Promise<void> {
    if (orgUnitId == null) return;

    const orgUnit = await this.orgUnitsRepository.findOne({
      where: { id: orgUnitId },
    });

    if (!orgUnit) {
      throw new BadRequestException('Organization unit does not exist');
    }
  }

  // checks wether this unit can be owned by this organizational unit
  // ex. can an event be owned by a committee? or is it only a society based thing?
  // For now we would not use it but would be added when needed
  async assertOwnerType(
    orgUnitId: string | null | undefined,
    resource: OwnedResource,
  ): Promise<void> {
    if (orgUnitId == null) return;

    const orgUnit = await this.orgUnitsRepository.findOne({
      where: { id: orgUnitId },
    });

    if (!orgUnit) {
      throw new BadRequestException('Organization unit does not exist');
    }

    if (!OWNER_TYPES[resource].includes(orgUnit.type)) {
      throw new BadRequestException(
        `Organization unit type is not allowed for ${resource}`,
      );
    }
  }

  async getBranchOrgUnitId(): Promise<string> {
    const branches = await this.orgUnitsRepository.find({
      where: { type: OrgUnitType.BRANCH },
      select: { id: true },
    });

    if (branches.length !== 1) {
      throw new InternalServerErrorException(
        `Expected exactly one branch, found ${branches.length}`,
      );
    }

    return branches[0].id;
  }

  // assertInstructorWorkshopScopes(
  //   instructors: Pick<Instructor, 'org_unit_id'>[],
  //   workshopOrgUnitId: string | null,
  // ): void {
  //   for (const instructor of instructors) {
  //     const instructorOrgUnitId = instructor.org_unit_id;

  //     if (
  //       instructorOrgUnitId !== workshopOrgUnitId &&
  //       (instructorOrgUnitId !== null || workshopOrgUnitId !== null)
  //     ) {
  //       throw new BadRequestException(
  //         'Instructor and workshop must have the same organization unit',
  //       );
  //     }
  //   }
  // }
}
