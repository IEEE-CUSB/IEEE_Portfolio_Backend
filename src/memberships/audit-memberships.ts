/**
 * M-2: report on board and committee_members. Changes nothing.
 * Run from the repo root:
 *   npx ts-node -r tsconfig-paths/register src/org-units/audits/audit-memberships.ts
 */
import { mkdirSync, writeFileSync } from 'fs';
import dataSource from 'src/databases/data-source';

interface Row {
  source: 'board' | 'committee_members';
  id: string;
  name: string;
  email: string;
  role: string;
  unit: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PLACEHOLDER = /^(tbd|tba|n\/?a|none|test|dummy|unknown|-+)?$/i;
const norm = (v: string | null) => (v ?? '').trim().toLowerCase();

const cell = (v: unknown) =>
  String(v ?? '')
    .replace(/\|/g, '\\|')
    .replace(/\s+/g, ' ');

function table(title: string, head: string[], rows: unknown[][]): string {
  if (!rows.length) return `## ${title} (0)\n\nNone.\n`;
  return [
    `## ${title} (${rows.length})`,
    '',
    `| ${head.join(' | ')} |`,
    `|${head.map(() => '---').join('|')}|`,
    ...rows.map((r) => `| ${r.map(cell).join(' | ')} |`),
    '',
  ].join('\n');
}

async function main() {
  await dataSource.initialize();
  const runner = dataSource.createQueryRunner();
  try {
    await runner.connect();
    await runner.startTransaction();
    // The database itself rejects any write from here on.
    await runner.query('SET TRANSACTION READ ONLY');

    const rows: Row[] = await runner.query(`
      SELECT 'board' AS source, id, name, email, role, 'Board' AS unit FROM board
      UNION ALL
      SELECT 'committee_members', m.id, m.name, m.email, m.role::text, c.name
        FROM committee_members m JOIN committees c ON c.id = m.committee_id
      ORDER BY source, unit, name`);
    const users: { id: string; email: string; name: string }[] =
      await runner.query('SELECT id, email, name FROM users');

    const usersByEmail = new Map<string, typeof users>();
    for (const u of users) {
      const key = norm(u.email);
      usersByEmail.set(key, [...(usersByEmail.get(key) ?? []), u]);
    }

    const byEmail = new Map<string, Row[]>();
    for (const r of rows) {
      const key = norm(r.email);
      if (key) byEmail.set(key, [...(byEmail.get(key) ?? []), r]);
    }

    const head = ['table', 'id', 'unit', 'name', 'email', 'role'];
    const line = (r: Row) => [r.source, r.id, r.unit, r.name, r.email, r.role];

    const blank = rows.filter((r) => !norm(r.email));
    const invalid = rows.filter(
      (r) => norm(r.email) && !EMAIL.test(norm(r.email)),
    );
    const duplicates = [...byEmail.values()].filter((g) => g.length > 1).flat();
    const placeholders = rows.filter((r) => PLACEHOLDER.test(norm(r.name)));
    const matched = rows.filter((r) => usersByEmail.has(norm(r.email)));
    const unmatched = rows.filter(
      (r) => EMAIL.test(norm(r.email)) && !usersByEmail.has(norm(r.email)),
    );
    const clashingUsers = [...usersByEmail.entries()].filter(
      ([, g]) => g.length > 1,
    );

    const report = [
      `# Membership data audit (${new Date().toISOString()})`,
      '',
      table(
        'Row counts',
        ['table', 'rows'],
        [
          ['board', rows.filter((r) => r.source === 'board').length],
          [
            'committee_members',
            rows.filter((r) => r.source === 'committee_members').length,
          ],
          ['users', users.length],
        ],
      ),
      table('Blank emails', head, blank.map(line)),
      table('Invalid emails', head, invalid.map(line)),
      table('Rows sharing an email (case ignored)', head, duplicates.map(line)),
      table('Placeholder rows', head, placeholders.map(line)),
      table(
        'Rows matching a user account',
        [...head, 'user id', 'user name'],
        matched.flatMap((r) =>
          usersByEmail
            .get(norm(r.email))!
            .map((u) => [...line(r), u.id, u.name]),
        ),
      ),
      table('Valid email but no account', head, unmatched.map(line)),
      table(
        'User accounts differing only by email case or spaces',
        ['email', 'user ids'],
        clashingUsers.map(([email, g]) => [
          email,
          g.map((u) => u.id).join(', '),
        ]),
      ),
    ].join('\n');

    mkdirSync('reports', { recursive: true });
    writeFileSync('reports/membership-audit.md', report);
    console.log('Wrote reports/membership-audit.md');
  } finally {
    if (runner.isTransactionActive) await runner.rollbackTransaction();
    await runner.release();
    await dataSource.destroy();
  }
}

main().catch((error) => {
  console.error('[Audit] Failed:', error.message);
  process.exit(1);
});
