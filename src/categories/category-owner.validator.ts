import { BadRequestException } from '@nestjs/common';
import type { CategoriesRepository } from './categories.repository';
import { CategoryType } from './entities/category.entity';
import { ERROR_MESSAGES } from 'src/constants/swagger-messages';

export async function assertCategoryOwnerType(
  categoriesRepository: Pick<CategoriesRepository, 'findById'>,
  categoryId: string,
  ownerType: CategoryType,
): Promise<void> {
  const category = await categoriesRepository.findById(categoryId);

  if (!category) {
    throw new BadRequestException(ERROR_MESSAGES.CATEGORY_NOT_FOUND);
  }

  if (category.type !== ownerType) {
    throw new BadRequestException(ERROR_MESSAGES.CATEGORY_OWNER_TYPE_MISMATCH);
  }
}
