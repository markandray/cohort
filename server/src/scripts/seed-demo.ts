import 'dotenv/config';
import bcrypt from 'bcrypt';
import { createHash, randomBytes } from 'crypto';
import type { Role } from '@prisma/client';

const accounts: { name: string; email: string; role: Role }[] = [
  { name: 'Cohort Demo Admin', email: 'admin@example.com', role: 'ADMIN' },
  { name: 'Dr. Anita Rao', email: 'anita.rao@example.com', role: 'TEACHER' },
  { name: 'Mr. Vikram Shah', email: 'vikram.shah@example.com', role: 'TEACHER' },
  ...[
    'Priya Nair', 'Arjun Mehta', 'Maya Das', 'Ishaan Sen',
    'Leela Patel', 'Rohan Iyer', 'Nina Kapoor', 'Dev Menon',
  ].map((name) => ({
    name,
    email: `${name.toLowerCase().replace(' ', '.')}@example.com`,
    role: 'STUDENT' as const,
  })),
];

function checkDatabase() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed with NODE_ENV=production.');
  }
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL must be set.');

  let url: URL;
  let databaseName: string;
  try {
    url = new URL(connectionString);
    databaseName = decodeURIComponent(url.pathname.slice(1));
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL URL.');
  }
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) {
    throw new Error('DATABASE_URL must be a PostgreSQL URL.');
  }
  if (!['localhost', '127.0.0.1'].includes(url.hostname)) {
    throw new Error('DATABASE_URL must use localhost or 127.0.0.1.');
  }
  // The pg adapter accepts endpoint overrides in URL parameters.
  for (const key of url.searchParams.keys()) {
    if (!['schema', 'sslmode'].includes(key)) {
      throw new Error('DATABASE_URL may only use schema and sslmode URL parameters.');
    }
  }
  if (!databaseName || databaseName.toLowerCase().includes('test')) {
    throw new Error('DATABASE_URL must name a non-test database.');
  }
}

// Models without a natural unique key use stable, namespaced primary keys.
function demoId(key: string) {
  const hex = createHash('sha256').update(`cohort:seed-demo:${key}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

async function main() {
  checkDatabase();
  const { prisma } = await import('../config/database');
  try {
    const { hashInviteCode } = await import('../services/invite.service');
    const passwordHash = await bcrypt.hash(process.env.SEED_PASSWORD ?? 'demo-password-123', 10);
    const now = Date.now();
    const daysFromNow = (days: number) => new Date(now + days * 86_400_000);
    const summary = await prisma.$transaction(async (db) => {
      const counts: Record<string, { created: number; existing: number }> = {};
      function record(model: string, total: number, { count }: { count: number }) {
        counts[model] = { created: count, existing: total - count };
      }

      record('Users', accounts.length, await db.user.createMany({
        data: accounts.map((account) => ({ ...account, password_hash: passwordHash })),
        skipDuplicates: true,
      }));
      const users = await Promise.all(accounts.map(async (account) => {
        const user = await db.user.findUniqueOrThrow({ where: { email: account.email } });
        if (user.role !== account.role || user.name !== account.name ||
            !(await bcrypt.compare(process.env.SEED_PASSWORD ?? 'demo-password-123', user.password_hash))) {
          throw new Error(`Existing account ${account.email} does not match the demo account or SEED_PASSWORD.`);
        }
        return user;
      }));
      const [admin, anita, vikram, ...students] = users;
      const classData = [
        { class_code: 'DM8ART', name: 'Visual Communication', teacher_id: anita.id },
        { class_code: 'DM7WEB', name: 'Web Foundations', teacher_id: anita.id },
        { class_code: 'DM9DAT', name: 'Data Literacy', teacher_id: vikram.id },
      ];
      record('Classes', classData.length, await db.class.createMany({
        data: classData,
        skipDuplicates: true,
      }));
      const classes = await Promise.all(classData.map(async (data) => {
        const classroom = await db.class.findUniqueOrThrow({ where: { class_code: data.class_code } });
        if (classroom.teacher_id !== data.teacher_id || classroom.name !== data.name) {
          throw new Error(`Class code ${data.class_code} belongs to a different class.`);
        }
        return classroom;
      }));
      const [visual, web, data] = classes;

      const enrollments = [[0], [0, 1], [0, 1, 2], [0, 2], [1], [1, 2], [2], [0, 2]]
        .flatMap((classIndexes, index) => classIndexes.map((classIndex) => ({
          student_id: students[index].id,
          class_id: classes[classIndex].id,
        })));
      record('Enrollments', enrollments.length, await db.enrollment.createMany({
        data: enrollments,
        skipDuplicates: true,
      }));

      const assignments = [
        { key: 'poster', class_id: visual.id, title: 'Poster Critique', days: -4 },
        { key: 'type', class_id: visual.id, title: 'Typography Sketchbook', days: -1 },
        { key: 'color', class_id: visual.id, title: 'Color Palette Study', days: 6 },
        { key: 'layout', class_id: web.id, title: 'Responsive Layout', days: 2 },
        { key: 'accessibility', class_id: web.id, title: 'Accessibility Review', days: 14 },
        { key: 'charts', class_id: data.id, title: 'Reading Charts', days: -2 },
        { key: 'sampling', class_id: data.id, title: 'Sampling Exercise', days: 18 },
      ];
      record('Assignments', assignments.length, await db.assignment.createMany({
        data: assignments.map(({ key, days, ...assignment }) => ({
          id: demoId(key),
          due_date: daysFromNow(days),
          ...assignment,
        })),
        skipDuplicates: true,
      }));

      const submissions = [
        {
          assignment_id: demoId('poster'), student_id: students[0].id,
          content: 'I traced how the headline, date, and venue guide the eye across the poster.',
          grade: 94, feedback: 'Clear analysis of hierarchy. Add an example of how spacing supports it.',
          submitted_at: daysFromNow(-6),
        },
        {
          assignment_id: demoId('poster'), student_id: students[1].id,
          content: 'My critique compares the two type sizes and explains where the layout loses contrast.',
          submitted_at: daysFromNow(-5),
        },
        {
          assignment_id: demoId('poster'), student_id: students[2].id,
          content: 'I compared the reading order in both layouts.',
          grade: 88, feedback: 'Good comparison. Point to a specific detail in each layout.',
          submitted_at: daysFromNow(-4),
        },
        {
          assignment_id: demoId('charts'), student_id: students[3].id,
          content: 'I annotated the axes and compared the monthly totals.',
          submitted_at: daysFromNow(-3),
        },
      ];
      record('Submissions', submissions.length, await db.submission.createMany({
        data: submissions,
        skipDuplicates: true,
      }));

      const groups = [
        { id: demoId('critique-circle'), class_id: visual.id, name: 'Critique Circle', created_by: students[0].id },
        { id: demoId('layout-lab'), class_id: web.id, name: 'Layout Lab', created_by: students[1].id },
      ];
      record('Study groups', groups.length, await db.studyGroup.createMany({
        data: groups,
        skipDuplicates: true,
      }));
      const members = [[0, 1, 2], [1, 2, 4]].flatMap((indexes, groupIndex) =>
        indexes.map((index) => ({ group_id: groups[groupIndex].id, student_id: students[index].id })),
      );
      record('Group members', members.length, await db.groupMember.createMany({
        data: members,
        skipDuplicates: true,
      }));

      const notes = [
        {
          id: demoId('palette-note'), user_id: students[0].id, class_id: visual.id,
          title: 'Palette ideas', content: 'Try one accent color and compare the contrast on white.',
        },
        {
          id: demoId('review-note'), user_id: students[0].id,
          title: 'Friday review', content: 'Bring printed thumbnails and mark the reading order.',
        },
        {
          id: demoId('layout-note'), user_id: students[1].id, class_id: web.id,
          title: 'Layout checklist', content: 'Check the layout at narrow and wide widths.',
        },
      ];
      record('Notes', notes.length, await db.note.createMany({ data: notes, skipDuplicates: true }));

      const invites = [
        { id: demoId('pending-invite'), expires_at: daysFromNow(30), created_at: daysFromNow(0) },
        {
          id: demoId('used-invite'), expires_at: daysFromNow(10), created_at: daysFromNow(-1),
          used_at: daysFromNow(0), used_by: vikram.id,
        },
        { id: demoId('expired-invite'), expires_at: daysFromNow(-1), created_at: daysFromNow(-3) },
      ];
      record('Invites', invites.length, await db.invite.createMany({
        data: invites.map((invite) => ({
          ...invite,
          role: 'TEACHER',
          created_by: admin.id,
          token_hash: hashInviteCode(randomBytes(32).toString('base64url')),
        })),
        skipDuplicates: true,
      }));
      return counts;
    }, { timeout: 30_000 });

    for (const [model, { created, existing }] of Object.entries(summary)) {
      console.log(`${model}: ${created} created, ${existing} already existing`);
    }
    console.log(accounts.map(({ email }) => email).join('\n'));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  // Prisma connection errors can include URL details. Keep the failure specific
  // without printing connection strings, passwords, or invite tokens.
  const message = error instanceof Error && !error.name.startsWith('Prisma')
    ? error.message
    : 'Database operation failed. Check the local database connection and migrations.';
  console.error(`[seed-demo] ${message}`);
  process.exitCode = 1;
});
