import { BadRequestException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { QuestionType } from 'src/recruitment/entities/vacancy-question.entity';
import { VacancyQuestionDto } from 'src/admin/recruitment/dto/create-vacancy.dto';

export async function syncQuestions<T extends { id: string }>(
  repo: Repository<T>,
  fk: 'event_id' | 'workshop_id' | 'vacancy_id',
  parentId: string,
  dtos: VacancyQuestionDto[],
): Promise<void> {
  // 1. Validate the whole payload before touching the DB.
  for (const d of dtos) {
    if (
      d.type === QuestionType.MULTIPLE_CHOICE &&
      (!d.options || d.options.length < 2)
    ) {
      throw new BadRequestException(
        `"${d.question_text}": multiple choice needs at least 2 options`,
      );
    }
  }

  const existing = await repo.find({
    where: { [fk]: parentId } as any,
  });

  const existingIds = new Set(existing.map((q) => q.id));

  // 2. IDs must belong to this parent.
  for (const d of dtos) {
    if (d.id && !existingIds.has(d.id)) {
      throw new BadRequestException(`Unknown question id: ${d.id}`);
    }
  }

  // 3. Delete questions omitted from the payload.
  const keep = new Set(dtos.filter((d) => d.id).map((d) => d.id));
  const toDelete = existing.filter((q) => !keep.has(q.id));

  if (toDelete.length) {
    await repo.remove(toDelete);
  }

  // 4. Create new questions and update existing ones.
  const entities: T[] = dtos.map((d) => {
    const entity = repo.create();

    Object.assign(entity, {
      ...d,
      options: d.type === QuestionType.MULTIPLE_CHOICE ? d.options : null,
      [fk]: parentId,
    });

    return entity;
  });

  await repo.save(entities);
}
