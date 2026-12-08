// import { VacancyQuestionDto } from 'src/admin/recruitment/dto/create-vacancy.dto';

export async function syncQuestions<T extends { id: string }>(
  repo: Repository<T>,
  fk: 'event_id' | 'workshop_id',
  parentId: string,
  dtos: VacancyQuestionDto[],
) {
  const existing = await repo.find({ where: { [fk]: parentId } as any });
  const existingIds = new Set(existing.map((q) => q.id));
  for (const d of dtos)
    if (d.id && !existingIds.has(d.id))
      throw new BadRequestException(`Unknown question id: ${d.id}`);
  const keep = new Set(dtos.filter((d) => d.id).map((d) => d.id));
  const toDelete = existing.filter((q) => !keep.has(q.id));
  if (toDelete.length) await repo.remove(toDelete);
  await repo.save(
    dtos.map((d) => repo.create({ ...d, [fk]: parentId } as any)),
  );
}
