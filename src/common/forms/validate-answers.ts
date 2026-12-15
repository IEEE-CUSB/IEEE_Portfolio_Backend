import { BadRequestException } from '@nestjs/common';
import { QuestionType } from 'src/recruitment/entities/vacancy-question.entity';

export interface FormQuestion {
  id: string;
  question_text: string;
  type: QuestionType;
  options: string[] | null;
  is_required: boolean;
  allow_multiple_selection: boolean;
}
export type AnswerSnapshot = Record<
  string,
  { question: string; type: QuestionType; answer: string | string[] }
>;

export const FORM_FILE_PREFIX = 'applications/'; // matches RecruitmentService.uploadApplicationFile
const MAX_TEXT = 500;
const MAX_LONG_TEXT = 5000;

export function validateAnswers(
  questions: FormQuestion[],
  answers: Record<string, any> = {},
): AnswerSnapshot {
  const byId = new Map(questions.map((q) => [q.id, q]));
  for (const key of Object.keys(answers)) {
    if (!byId.has(key))
      throw new BadRequestException(`Unknown question: ${key}`);
  }

  const snapshot: AnswerSnapshot = {};
  for (const q of questions) {
    const raw = answers[q.id];
    const empty =
      raw == null || raw === '' || (Array.isArray(raw) && raw.length === 0);
    if (empty) {
      if (q.is_required)
        throw new BadRequestException(`Required: ${q.question_text}`);
      continue;
    }

    let value: string | string[];
    switch (q.type) {
      case QuestionType.TEXT:
      case QuestionType.LONG_TEXT: {
        const max = q.type === QuestionType.TEXT ? MAX_TEXT : MAX_LONG_TEXT;
        if (typeof raw !== 'string' || raw.trim().length > max)
          throw new BadRequestException(
            `Invalid answer (text, max ${max}): ${q.question_text}`,
          );
        value = raw.trim();
        break;
      }
      case QuestionType.MULTIPLE_CHOICE: {
        const picked = Array.isArray(raw) ? raw : [raw];
        if (
          !picked.every((v) => typeof v === 'string' && q.options?.includes(v))
        )
          throw new BadRequestException(`Invalid option: ${q.question_text}`);
        if (!q.allow_multiple_selection && picked.length > 1)
          throw new BadRequestException(
            `Only one option allowed: ${q.question_text}`,
          );
        value = q.allow_multiple_selection ? picked : picked[0];
        break;
      }
      case QuestionType.FILE: {
        if (
          typeof raw !== 'string' ||
          !raw.startsWith(FORM_FILE_PREFIX) ||
          raw.includes('..')
        )
          throw new BadRequestException(`Invalid file: ${q.question_text}`);
        value = raw;
        break;
      }
    }
    snapshot[q.id] = { question: q.question_text, type: q.type, answer: value };
  }
  return snapshot;
}
