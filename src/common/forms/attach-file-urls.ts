import { QuestionType } from 'src/recruitment/entities/vacancy-question.entity';

/**
 * Returns a copy of saved answers where each FILE answer snapshot
 * ({ question, type: 'FILE', answer: '<file key>' }) also carries `url`,
 * the file's address, so readers can link to it. Other answers, and answers
 * saved in the old format (plain values keyed by question text), are kept
 * as they are.
 */
export function attachFileUrls(
  answers: Record<string, any> | null | undefined,
  toUrl: (fileKey: string) => string,
): Record<string, any> | null {
  if (!answers) return answers ?? null;
  const out: Record<string, any> = {};
  for (const [key, value] of Object.entries(answers)) {
    if (
      value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      value.type === QuestionType.FILE &&
      typeof value.answer === 'string'
    ) {
      out[key] = { ...value, url: toUrl(value.answer) };
    } else {
      out[key] = value;
    }
  }
  return out;
}
