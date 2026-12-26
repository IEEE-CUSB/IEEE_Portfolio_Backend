import * as ExcelJS from 'exceljs';
import { formatAnswer, safeCell } from 'src/common/forms/excel-cells';
import {
  GuestApplicantColumns,
  resolveApplicant,
} from 'src/common/registrations/guest-applicant';

export interface ExportQuestion {
  id: string;
  question_text: string;
  order: number;
}

export interface ExportRegistration extends Partial<GuestApplicantColumns> {
  id: string;
  user_id?: string | null;
  status: string;
  created_at: Date;
  updated_at: Date;
  answers: Record<string, unknown> | null;
  user?: {
    name?: string;
    username?: string;
    email?: string;
    phone?: string | null;
    university?: string | null;
    faculty?: string | null;
    major?: string | null;
    academic_year?: number | null;
    cv_file_key?: string | null;
  } | null;
}

const fmtDate = (d: Date) =>
  new Date(d).toISOString().replace('T', ' ').slice(0, 19);

/** One row per registration, with a column per registration question. */
export async function buildRegistrationsWorkbook(
  title: string,
  kind: 'event' | 'workshop',
  questions: ExportQuestion[],
  registrations: ExportRegistration[],
  cvUrl: (registration: ExportRegistration) => string,
): Promise<{ fileBuffer: Buffer; fileName: string }> {
  const sorted = [...questions].sort((a, b) => a.order - b.order);
  const usedHeaders = new Set<string>();
  const questionColumns = sorted.map((q, i) => {
    let header = q.question_text.trim() || `Question ${i + 1}`;
    if (usedHeaders.has(header)) header = `${header} (#${i + 1})`;
    usedHeaders.add(header);
    return { question: q, header, key: `q_${q.id}` };
  });

  const workbook = new ExcelJS.Workbook();
  workbook.created = new Date();
  const sheet = workbook.addWorksheet('Registrations');

  sheet.columns = [
    { header: 'Status', key: 'status', width: 12 },
    { header: 'Registered At', key: 'created_at', width: 20 },
    { header: 'Name', key: 'name', width: 28 },
    { header: 'Username', key: 'username', width: 22 },
    { header: 'Email', key: 'email', width: 32 },
    { header: 'Phone', key: 'phone', width: 18 },
    { header: 'University', key: 'university', width: 26 },
    { header: 'Faculty', key: 'faculty', width: 26 },
    { header: 'Major', key: 'major', width: 24 },
    { header: 'Academic Year', key: 'academic_year', width: 14 },
    { header: 'CV Link', key: 'cv', width: 16 },
    ...questionColumns.map((c) => ({
      header: c.header,
      key: c.key,
      width: 36,
    })),
  ];

  for (const reg of registrations) {
    const answers = reg.answers ?? {};
    const u = resolveApplicant(reg);
    const row: Record<string, unknown> = {
      status: reg.status,
      created_at: fmtDate(reg.created_at),
      name: safeCell(u.name),
      username: safeCell(u.username),
      email: safeCell(u.email),
      phone: safeCell(u.phone),
      university: safeCell(u.university),
      faculty: safeCell(u.faculty),
      major: safeCell(u.major),
      academic_year: u.academic_year ?? '',
      cv: u.cv_file_key ? { text: 'View CV', hyperlink: cvUrl(reg) } : '',
    };
    for (const c of questionColumns) {
      row[c.key] = safeCell(formatAnswer(answers[c.question.id]));
    }
    sheet.addRow(row);
  }

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF00529B' },
  };
  headerRow.alignment = { vertical: 'middle', wrapText: true };
  headerRow.height = 24;
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: sheet.columnCount },
  };
  sheet.eachRow((r, i) => {
    if (i > 1) r.alignment = { vertical: 'top', wrapText: true };
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const safeTitle =
    title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || kind;

  return {
    fileBuffer: Buffer.from(buffer as ArrayBuffer),
    fileName: `registrations-${safeTitle}-${new Date().toISOString().split('T')[0]}.xlsx`,
  };
}
