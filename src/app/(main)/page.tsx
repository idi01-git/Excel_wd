// src/app/(main)/page.tsx
import Script from 'next/script';
import { db } from '@/lib/db';
import HomeClientWrapper from '@/components/home/HomeClientWrapper';
import type { HeroCardInput } from '@/components/sections/cardwall/Cardwall';
import { itemToBookData } from '@/lib/editors-shelf-helper';
import type { BookData } from '@/components/sections/hardback/hardback-data';
import type { GalleryItem } from '@/components/home/GalleryStrip';

export const revalidate = 86400;

const KEYS = ['home.eventsStrip', 'home.testimonials', 'home.heroCards', 'home.shelfSnapshots'] as const;

type HomePageData = {
  heroCards: HeroCardInput[];
  eventsItems: any[] | undefined;
  testimonialsItems: any[] | undefined;
  shelfBooks: BookData[] | undefined;
  shelfSnapshots: Record<string, string> | undefined;
  totalLibraryCount: number;
  galleryItems: GalleryItem[];
};

const globalForHomeDevCache = globalThis as unknown as {
  __excelsiorDevHomeCache?: { data: HomePageData; expiresAt: number };
};

async function loadHomePageData(): Promise<HomePageData> {
  if (
    process.env.NODE_ENV === 'development' &&
    globalForHomeDevCache.__excelsiorDevHomeCache &&
    Date.now() < globalForHomeDevCache.__excelsiorDevHomeCache.expiresAt
  ) {
    return globalForHomeDevCache.__excelsiorDevHomeCache.data;
  }

  let heroCards: HeroCardInput[] = [];
  let eventsItems: any[] | undefined = undefined;
  let testimonialsItems: any[] | undefined = undefined;
  let shelfBooks: BookData[] | undefined = undefined;
  let shelfSnapshots: Record<string, string> | undefined = undefined;
  let totalLibraryCount: number = 62;
  let galleryItems: GalleryItem[] = [];

  try {
    const [rows, shelfItems, libraryCount, featuredGallery] = await Promise.all([
      db.siteSetting.findMany({ where: { key: { in: [...KEYS] } } }).catch(() => []),
      db.editorShelfItem.findMany({ orderBy: { displayOrder: 'asc' } }).catch(() => []),
      db.book.count().catch(() => 62),
      db.galleryItem.findMany({ where: { isFeaturedOnHome: true }, orderBy: { createdAt: 'desc' } }).catch(() => []),
    ]);

    totalLibraryCount = libraryCount || 62;
    galleryItems = featuredGallery.map((item) => ({
      id: item.id,
      type: item.type,
      url: item.url,
      caption: item.caption,
      createdAt: item.createdAt.toISOString(),
    }));

    if (shelfItems && shelfItems.length > 0) {
      shelfBooks = shelfItems.map(itemToBookData);
    }

    const settings = Object.fromEntries(rows.map((row) => [row.key, row.value]));

    const rawSnapshots = (settings['home.shelfSnapshots'] as { snapshots?: Record<string, string> } | undefined)?.snapshots;
    if (rawSnapshots && typeof rawSnapshots === 'object') {
      shelfSnapshots = rawSnapshots;
    }

    const cards = (settings['home.heroCards'] as any)?.cards;
    if (Array.isArray(cards) && cards.length > 0) {
      heroCards = cards;
    }

    const configuredStrip = settings['home.eventsStrip'] as { items?: any[] } | undefined;
    let events = configuredStrip?.items;

    // Only fallback to DB events if the admin has never saved an event strip setting
    if (configuredStrip === undefined) {
      const dbEvents = await db.event
        .findMany({
          where: { status: { not: 'CANCELLED' } },
          orderBy: { date: 'desc' },
          take: 8,
        })
        .catch(() => []);

      if (dbEvents.length > 0) {
        events = dbEvents.map((e) => ({
          title: e.title,
          kind: e.isCompetition ? 'Competition' : 'Event',
          date: new Date(e.date).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
          venue: e.venue,
          image: e.coverImage || e.posterImage || null,
          href: `/events/${e.slug}`,
          enabled: true,
        }));
      }
    }

    if (Array.isArray(events) && events.length > 0) {
      eventsItems = events
        .filter((item: any) => item && item.enabled !== false)
        .slice(0, 12)
        .map((item: any, index: number) => ({
          index: String(index + 1).padStart(2, '0'),
          title: item.title,
          kind: item.kind,
          date: item.date,
          venue: item.venue,
          image: item.image && typeof item.image === 'string' && item.image.trim() !== '' ? item.image.trim() : null,
          href: item.href || '/events',
        }));
    } else {
      eventsItems = [];
    }

    const testimonial = settings['home.testimonials'] as { mode?: string; pinnedIds?: string[]; items?: any[] } | undefined;
    if (testimonial?.mode === 'RANDOM' || testimonial?.mode === 'CURATED') {
      const where = testimonial.mode === 'CURATED' ? { id: { in: testimonial.pinnedIds || [] }, message: { not: null } } : { message: { not: null } };
      const alumni = await db.alumniProfile.findMany({ where, orderBy: { createdAt: 'asc' } }).catch(() => []);
      if (testimonial.mode === 'RANDOM') {
        for (let index = alumni.length - 1; index > 0; index -= 1) {
          const swapIndex = Math.floor(Math.random() * (index + 1));
          [alumni[index], alumni[swapIndex]] = [alumni[swapIndex], alumni[index]];
        }
      }
      testimonialsItems = alumni.slice(0, 4).map((item) => ({
        quote: item.message,
        name: item.name,
        role: [item.batch, item.currentPosition].filter(Boolean).join(' · '),
      }));
    } else if (Array.isArray(testimonial?.items) && testimonial.items.length > 0) {
      testimonialsItems = testimonial.items;
    }
  } catch (error) {
    console.error('Error loading initial site data on server:', error);
  }

  const data: HomePageData = {
    heroCards,
    eventsItems,
    testimonialsItems,
    shelfBooks,
    shelfSnapshots,
    totalLibraryCount,
    galleryItems,
  };

  if (process.env.NODE_ENV === 'development') {
    globalForHomeDevCache.__excelsiorDevHomeCache = {
      data,
      expiresAt: Date.now() + 60_000,
    };
  }

  return data;
}

export default async function RootPage() {
  const {
    heroCards,
    eventsItems,
    testimonialsItems,
    shelfBooks,
    shelfSnapshots,
    totalLibraryCount,
    galleryItems,
  } = await loadHomePageData();

  return (
    <>
      <Script id="home-scroll-reset" strategy="beforeInteractive">
        {`if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; window.scrollTo(0, 0);`}
      </Script>
      <HomeClientWrapper
        initialHeroCards={heroCards}
        initialEvents={eventsItems}
        initialTestimonials={testimonialsItems}
        initialShelfBooks={shelfBooks}
        initialShelfSnapshots={shelfSnapshots}
        initialLibraryCount={totalLibraryCount}
        initialGalleryItems={galleryItems}
      />
    </>
  );
}
