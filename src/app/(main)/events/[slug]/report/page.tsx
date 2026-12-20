import { db } from '@/lib/db';
import { readDatabase } from '@/lib/db-read';
import ReportClient from './ReportClient';

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const row = await readDatabase('event-report', () => db.eventReport.findFirst({
    where: { event: { slug } },
    select: { id: true, title: true, coverImage: true, content: true, createdAt: true,
      event: { select: { id: true, title: true } },
      author: { select: { name: true, username: true, profilePhoto: true } } },
  })).catch(() => null);
  return <ReportClient key={slug} initial={row && { ...row, createdAt: row.createdAt.toISOString() }} />;
}
