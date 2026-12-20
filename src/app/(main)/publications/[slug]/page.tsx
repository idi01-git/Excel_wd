import { articlePage } from '@/lib/detail-data';
import ArticleClient from './ArticleClient';

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const initial = await articlePage(slug).catch(() => null);
  return <ArticleClient key={slug} initial={initial} />;
}
