// Cell helpers shared by the Excel exports of form answers.

/** Prevent CSV/Excel formula injection from user-supplied text. */
export function safeCell(value: unknown): string | number {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return value;
  const text = String(value);
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

/** Turns any stored answer shape into readable text. */
export function formatAnswer(value: unknown): string {
  if (value === null || value === undefined || value === '') return '';
  if (Array.isArray(value)) {
    return value.map(formatAnswer).filter(Boolean).join(', ');
  }
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    // Answer snapshot: { question, type, answer }
    if ('answer' in obj) {
      if (typeof obj.url === 'string') return obj.url; // FILE answers
      return formatAnswer(obj.answer);
    }
    if (typeof obj.url === 'string') return obj.url; // FILE answers
    return JSON.stringify(obj);
  }
  return String(value);
}
