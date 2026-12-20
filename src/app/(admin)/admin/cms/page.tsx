'use client';

import { getResponsiveImageProps } from '@/lib/image-optimization';

import { useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ImagePlus,
  Plus,
  Save,
  Trash2,
  ArrowLeft,
  BookOpen,
  Layers,
  Type,
  Clock,
  FileText,
  Eye,
  EyeOff,
  ArrowUp,
  ArrowDown,
  Sparkles,
  ExternalLink,
  Check,
  Calendar,
  MapPin,
  UploadCloud,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import { uploadImageBlob, deleteUploadedImage } from '@/lib/upload';
import { validateUploadFile, ACCEPT_MAP } from '@/lib/file-validation';

type Card = {
  title: string;
  writer: string;
  category?: string;
  readTime?: string;
  words?: string;
  description: string;
  href: string;
  image?: string;
  accent?: string;
};

type Strip = {
  eventId?: string;
  title: string;
  kind: string;
  date: string;
  venue: string;
  image: string;
  href: string;
  enabled?: boolean;
};
type AssetEvent = {
  id: string;
  title: string;
  date: string;
  time?: string | null;
  venue: string;
  posterImage?: string | null;
  coverImage?: string | null;
  slug: string;
  isCompetition?: boolean;
  status?: string;
};
type AssetPublication = {
  id: string;
  title: string;
  coverImage?: string | null;
  slug: string;
  category?: string;
  readingTime?: number;
  authorName?: string | null;
  authorNote?: string | null;
  content?: string | null;
  excerpt?: string | null;
  alumniProfile?: { name: string; batch: string } | null;
  author: { name: string };
};
type AssetBook = { id: string; title: string; author: string; coverImage?: string | null; slug: string; excerpt?: string | null; synopsis?: string | null; genre?: string[] };
type AssetLibraryBook = { id: string; title: string; author: string; coverImage?: string | null; description?: string | null; genre?: string[]; pageCount?: number | null; publishedYear?: number | null };
type AssetAlumnus = { id: string; name: string; batch: string; currentPosition?: string | null; message?: string | null };

type Assets = {
  events: AssetEvent[];
  publications: AssetPublication[];
  books: AssetBook[];
  libraryBooks: AssetLibraryBook[];
  alumni: AssetAlumnus[];
};

const blankCard = (): Card => ({
  title: '',
  writer: '',
  category: 'ARTICLE',
  readTime: '5 min read',
  words: '1,200',
  description: '',
  href: '/publications',
  image: '',
  accent: '#f3e8d2',
});

const blankStrip = (): Strip => ({
  title: '',
  kind: 'Event',
  date: '',
  venue: '',
  image: '',
  href: '/events',
  enabled: true,
});

function HomepageCmsContent({ initialTab }: { initialTab?: 'cards' | 'events' | 'voices' }) {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get('tab') as 'cards' | 'events' | 'voices' | null;
  const [tab, setTab] = useState<'cards' | 'events' | 'voices'>(tabParam || initialTab || 'cards');
  const [assets, setAssets] = useState<Assets>({
    events: [],
    publications: [],
    books: [],
    libraryBooks: [],
    alumni: [],
  });
  const [cards, setCards] = useState<Card[]>([]);
  const [items, setItems] = useState<Strip[]>([]);
  const [mode, setMode] = useState<'RANDOM' | 'CURATED'>('RANDOM');
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [eventUploadingIndex, setEventUploadingIndex] = useState<number | null>(null);
  const [previewHoverIndex, setPreviewHoverIndex] = useState<number | null>(null);

  useEffect(() => {
    void Promise.all([
      fetch('/api/admin/homepage/assets').then((r) => r.json()),
      fetch('/api/admin/cms').then((r) => r.json()),
    ])
      .then(([assetData, cmsData]) => {
        if (assetData.success) {
          setAssets({
            events: assetData.events || [],
            publications: assetData.publications || [],
            books: assetData.books || [],
            libraryBooks: assetData.libraryBooks || [],
            alumni: assetData.alumni || [],
          });
        }
        const settings = cmsData.settings || {};
        setCards(settings['home.heroCards']?.cards || []);
        setItems(settings['home.eventsStrip']?.items || []);
        setMode(settings['home.testimonials']?.mode || 'RANDOM');
        setPinnedIds(settings['home.testimonials']?.pinnedIds || []);
      })
      .catch(() => setNotice('Could not load CMS data.'));
  }, []);

  const save = async () => {
    const key = tab === 'cards' ? 'home.heroCards' : tab === 'events' ? 'home.eventsStrip' : 'home.testimonials';
    const value = tab === 'cards' ? { cards } : tab === 'events' ? { items } : { mode, pinnedIds };
    setSaving(true);
    try {
      const response = await fetch(`/api/admin/homepage/${key}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not save');
      setNotice('Saved successfully. Refresh the homepage to see the updated cardwall.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  const upload = async (file: File | undefined, index: number) => {
    if (!file) return;

    const validation = validateUploadFile(file, 'MEDIA');
    if (!validation.valid) {
      setNotice(validation.error || 'Please upload an image with size less than 10MB.');
      return;
    }

    try {
      const oldImage = cards[index]?.image;
      if (oldImage && oldImage.includes('cloudinary.com')) {
        await deleteUploadedImage(oldImage);
      }
      const url = await uploadImageBlob(file, 'homepage-cards', file.name);
      setCards((all) => all.map((card, i) => (i === index ? { ...card, image: url } : card)));
      setNotice('Image attached successfully.');
    } catch (err: any) {
      setNotice(err.message || 'Image upload failed. Please upload an image with size less than 10MB.');
    }
  };

  const cleanSnippet = (text?: string | null, maxLen = 175): string => {
    if (!text) return '';
    const clean = text
      .replace(/<[^>]*>/g, ' ')
      .replace(/[#*`_~>[\]()]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!clean) return '';
    if (clean.length <= maxLen) return clean;
    return clean.slice(0, maxLen).trim().replace(/[.,;:!\s]+$/, '') + '...';
  };

  const chooseCardSource = (index: number, source: string) => {
    if (!source) return;
    const [kind, id] = source.split(':');

    if (kind === 'publication') {
      const item = assets.publications.find((x) => x.id === id);
      if (!item) return;
      const snippet =
        cleanSnippet(item.excerpt || item.content || item.authorNote) ||
        'An original literary piece published by the Excelsior Literary Society.';

      setCards((all) =>
        all.map((card, i) =>
          i === index
            ? {
                ...card,
                title: item.title,
                writer: item.authorName || item.alumniProfile?.name || item.author.name,
                category: item.category || 'ARTICLE',
                readTime: `${item.readingTime || 4} min read`,
                words: `${(item.readingTime || 4) * 250}`,
                description: snippet,
                image: item.coverImage || '',
                href: `/publications/${item.slug}`,
              }
            : card
        )
      );
    } else if (kind === 'book') {
      const item = assets.books.find((x) => x.id === id);
      if (!item) return;
      const snippet =
        cleanSnippet(item.synopsis || item.excerpt) ||
        `Curated hardback edition featured in the Excelsior Editor's Shelf.`;

      setCards((all) =>
        all.map((card, i) =>
          i === index
            ? {
                ...card,
                title: item.title,
                writer: item.author,
                category: item.genre?.[0]?.toUpperCase() || "EDITOR'S PICK",
                readTime: 'Hardback Volume',
                words: 'Curated Edition',
                description: snippet,
                image: item.coverImage || '',
                href: `/editors-shelf/${item.slug}`,
              }
            : card
        )
      );
    } else if (kind === 'library') {
      const item = assets.libraryBooks.find((x) => x.id === id);
      if (!item) return;
      const snippet =
        cleanSnippet(item.description) ||
        `Available in the Excelsior Club Library for borrowing. Category: ${item.genre?.join(', ') || 'Literature'}.`;

      setCards((all) =>
        all.map((card, i) =>
          i === index
            ? {
                ...card,
                title: item.title,
                writer: item.author || 'Society Library',
                category: item.genre?.[0]?.toUpperCase() || 'LIBRARY BOOK',
                readTime: item.pageCount ? `${item.pageCount} pages` : 'Club Library',
                words: item.pageCount ? `${item.pageCount} pages` : (item.publishedYear ? `Pub. ${item.publishedYear}` : 'Society Volume'),
                description: snippet,
                image: item.coverImage || '',
                href: `/community/library/${item.id}`,
                accent: '#d4af37',
              }
            : card
        )
      );
    }
  };

  const chooseEvent = (index: number, id: string) => {
    const event = assets.events.find((x) => x.id === id);
    if (!event) return;
    const formattedDate = new Date(event.date).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    const defaultImage = event.posterImage || event.coverImage || '';
    setItems((all) =>
      all.map((item, i) =>
        i === index
          ? {
              ...item,
              eventId: id,
              title: event.title,
              kind: event.isCompetition ? 'Competition' : (item.kind && item.kind !== 'Event' ? item.kind : 'Event'),
              date: formattedDate,
              venue: event.venue,
              image: item.image || defaultImage,
              href: `/events/${event.slug}`,
              enabled: item.enabled !== false,
            }
          : item
      )
    );
  };

  const addEventFromRoster = (event: AssetEvent) => {
    if (items.length >= 16) {
      setNotice('Maximum 16 events can be configured in the strip.');
      return;
    }
    const formattedDate = new Date(event.date).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    const defaultImage = event.posterImage || event.coverImage || '';
    const newStripItem: Strip = {
      eventId: event.id,
      title: event.title,
      kind: event.isCompetition ? 'Competition' : 'Event',
      date: formattedDate,
      venue: event.venue,
      image: defaultImage,
      href: `/events/${event.slug}`,
      enabled: true,
    };
    setItems((all) => [...all, newStripItem]);
    setNotice(`Added "${event.title}" to homepage strip.`);
  };

  const toggleEventEnabled = (index: number) => {
    setItems((all) =>
      all.map((item, i) => (i === index ? { ...item, enabled: item.enabled === false } : item))
    );
  };

  const moveEvent = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    setItems((all) => {
      const copy = [...all];
      const temp = copy[index];
      copy[index] = copy[target];
      copy[target] = temp;
      return copy;
    });
  };

  const uploadEventHover = async (file: File | undefined, index: number) => {
    if (!file) return;

    const validation = validateUploadFile(file, 'MEDIA');
    if (!validation.valid) {
      setNotice(validation.error || 'Please upload an image with size less than 10MB.');
      return;
    }

    setEventUploadingIndex(index);
    try {
      const oldImage = items[index]?.image;
      if (oldImage && oldImage.includes('cloudinary.com')) {
        await deleteUploadedImage(oldImage);
      }
      const url = await uploadImageBlob(file, 'homepage-events', file.name);
      setItems((all) => all.map((x, i) => (i === index ? { ...x, image: url } : x)));
      setNotice('Event hover image uploaded successfully.');
    } catch (err: any) {
      setNotice(err.message || 'Image upload failed. Please upload an image with size less than 10MB.');
    } finally {
      setEventUploadingIndex(null);
    }
  };

  const chooseEventArtwork = (index: number, url: string) => {
    setItems((all) => all.map((x, i) => (i === index ? { ...x, image: url } : x)));
  };

  return (
    <main className="min-h-screen bg-background px-5 py-10 text-foreground">
      <div className="mx-auto max-w-6xl">
        <Link href="/" className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground flex items-center gap-1 hover:text-foreground transition">
          <ArrowLeft size={12} />
          <span>View homepage</span>
        </Link>
        <header className="mt-6 flex flex-col justify-between gap-5 border-b border-border pb-7 md:flex-row md:items-end">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Homepage controls</p>
            <h1 className="mt-2 font-serif text-4xl font-bold">Homepage CMS</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Configure 3D Hero Cards with custom titles, word/page counts, categories, reading times, and links.
            </p>
          </div>
          <button
            onClick={() => void save()}
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-foreground px-5 py-3 font-mono text-[10px] font-bold uppercase tracking-widest text-background hover:opacity-90 transition cursor-pointer"
          >
            <Save size={14} />
            {saving ? 'Saving...' : 'Save changes'}
          </button>
        </header>

        {notice && (
          <p className="mt-5 rounded-2xl border border-border bg-card p-3 text-sm font-mono">{notice}</p>
        )}

        <div className="mt-7 flex gap-2 border-b border-border pb-4">
          {([
            ['cards', 'Hero cards'],
            ['events', 'Event strip'],
            ['voices', 'Testimonials'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`rounded-full px-4 py-2 font-mono text-[10px] font-bold uppercase tracking-widest transition cursor-pointer ${
                tab === key ? 'bg-foreground text-background' : 'border border-border hover:bg-muted'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'cards' && (
          <section className="mt-6">
            <div className="flex items-end justify-between">
              <div>
                <h2 className="font-serif text-2xl font-bold">Animated 3D Hero Cards</h2>
                <p className="text-sm text-muted-foreground">
                  Add up to 24 cards. All card text, word counts, page numbers, categories, and badges are fully editable.
                </p>
              </div>
              <button
                onClick={() => cards.length < 24 && setCards((all) => [...all, blankCard()])}
                className="rounded-full border border-border px-4 py-2 font-mono text-[10px] font-bold uppercase tracking-widest hover:bg-muted transition cursor-pointer"
              >
                <Plus size={13} className="mr-1 inline" />
                Add card
              </button>
            </div>

            <div className="mt-5 grid gap-5 md:grid-cols-2">
              {cards.map((card, index) => (
                <article key={index} className="rounded-2xl border border-border bg-card p-5 space-y-4">
                  <div className="flex justify-between items-center pb-1 border-b border-border/50">
                    <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
                      Card {index + 1}
                    </span>
                    <button
                      onClick={() => setCards((all) => all.filter((_, i) => i !== index))}
                      className="text-red-500 hover:text-red-600 cursor-pointer p-1"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>

                  {/* Preset Quick-Picker */}
                  <div>
                    <label className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground block mb-1">
                      Quick Pick Preset (Auto-fills text &amp; stats)
                    </label>
                    <select
                      value=""
                      onChange={(e) => chooseCardSource(index, e.target.value)}
                      className="w-full rounded-xl border border-border bg-background p-2.5 text-xs focus:outline-none cursor-pointer"
                    >
                      <option value="">Choose from Publications, Shelf, or Club Library...</option>
                      
                      {assets.publications.length > 0 && (
                        <optgroup label="── Published Works & Essays ──">
                          {assets.publications.map((item) => (
                            <option key={item.id} value={`publication:${item.id}`}>
                              📄 {item.title} ({item.authorName || item.alumniProfile?.name || item.author.name})
                            </option>
                          ))}
                        </optgroup>
                      )}

                      {assets.books.length > 0 && (
                        <optgroup label="── Editor's Shelf Picks ──">
                          {assets.books.map((item) => (
                            <option key={item.id} value={`book:${item.id}`}>
                              ⭐ {item.title} — {item.author}
                            </option>
                          ))}
                        </optgroup>
                      )}

                      {assets.libraryBooks.length > 0 && (
                        <optgroup label="── Club Library Books (Catalog) ──">
                          {assets.libraryBooks.map((item) => (
                            <option key={item.id} value={`library:${item.id}`}>
                              📚 {item.title} — {item.author}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </div>

                  {/* Editable Main Details: Title & Writer */}
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Title</label>
                      <input
                        value={card.title}
                        onChange={(e) =>
                          setCards((all) => all.map((x, i) => (i === index ? { ...x, title: e.target.value } : x)))
                        }
                        placeholder="Work title"
                        className="w-full rounded-xl border border-border bg-background p-2 text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Writer / Credit</label>
                      <input
                        value={card.writer}
                        onChange={(e) =>
                          setCards((all) => all.map((x, i) => (i === index ? { ...x, writer: e.target.value } : x)))
                        }
                        placeholder="Author name"
                        className="w-full rounded-xl border border-border bg-background p-2 text-sm"
                      />
                    </div>
                  </div>

                  {/* Editable Stats: Words/Count, Category/Badge, and Read Time */}
                  <div className="grid gap-2 grid-cols-1 sm:grid-cols-3">
                    <div className="space-y-1">
                      <label className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                        <FileText size={11} />
                        <span>Words / Pages / Count</span>
                      </label>
                      <input
                        value={card.words || ''}
                        onChange={(e) =>
                          setCards((all) => all.map((x, i) => (i === index ? { ...x, words: e.target.value } : x)))
                        }
                        placeholder="e.g. 1,250 or 320 pages"
                        className="w-full rounded-xl border border-border bg-background p-2 text-xs font-mono"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                        <Type size={11} />
                        <span>Format / Category</span>
                      </label>
                      <input
                        value={card.category || ''}
                        onChange={(e) =>
                          setCards((all) => all.map((x, i) => (i === index ? { ...x, category: e.target.value } : x)))
                        }
                        placeholder="e.g. ARTICLE, BOOK, POEM"
                        className="w-full rounded-xl border border-border bg-background p-2 text-xs font-mono uppercase"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                        <Clock size={11} />
                        <span>Read Time / Note</span>
                      </label>
                      <input
                        value={card.readTime || ''}
                        onChange={(e) =>
                          setCards((all) => all.map((x, i) => (i === index ? { ...x, readTime: e.target.value } : x)))
                        }
                        placeholder="e.g. 5 min read"
                        className="w-full rounded-xl border border-border bg-background p-2 text-xs font-mono"
                      />
                    </div>
                  </div>

                  {/* Description */}
                  <div className="space-y-1">
                    <label className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Short Synopsis / Card Detail</label>
                    <textarea
                      rows={2}
                      value={card.description}
                      onChange={(e) =>
                        setCards((all) => all.map((x, i) => (i === index ? { ...x, description: e.target.value } : x)))
                      }
                      placeholder="Brief excerpt or description shown in detail modal..."
                      className="w-full rounded-xl border border-border bg-background p-2 text-sm resize-none"
                    />
                  </div>

                  {/* Destination Link */}
                  <div className="space-y-1">
                    <label className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Destination Link</label>
                    <input
                      value={card.href}
                      onChange={(e) =>
                        setCards((all) => all.map((x, i) => (i === index ? { ...x, href: e.target.value } : x)))
                      }
                      placeholder="e.g. /community/library/id or /publications/slug"
                      className="w-full rounded-xl border border-border bg-background p-2 text-xs font-mono"
                    />
                  </div>

                  {/* Custom Card Background / Cover Image */}
                  <div className="flex items-center justify-between pt-1">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-border px-3.5 py-1.5 font-mono text-[10px] font-bold uppercase hover:bg-muted transition">
                      <ImagePlus size={13} />
                      Custom Image
                      <input
                        type="file"
                        accept={ACCEPT_MAP.MEDIA}
                        className="hidden"
                        onChange={(e) => void upload(e.target.files?.[0], index)}
                      />
                    </label>
                    {card.image && (
                      <span className="text-[10px] font-mono text-emerald-500">Image attached</span>
                    )}
                  </div>

                  {card.image && (
                    <img {...getResponsiveImageProps(card.image, 240, {}, '96px')} loading="lazy" decoding="async" alt="" className="mt-2 aspect-3/4 w-24 rounded-xl object-cover border border-border shadow-xs" />
                  )}
                </article>
              ))}
            </div>
          </section>
        )}

        {tab === 'events' && (
          <section className="mt-6 space-y-8">
            {/* Header / Intro */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-border/70 pb-5">
              <div>
                <div className="flex items-center gap-3">
                  <h2 className="font-serif text-2xl font-bold">Homepage Event Ticker Strip</h2>
                  <span className="px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase bg-neutral-100 dark:bg-neutral-800 border border-border">
                    {items.filter((x) => x.enabled !== false).length} of {items.length} Active on Homepage
                  </span>
                </div>
                <p className="mt-1 text-sm text-muted-foreground max-w-2xl">
                  Select which club events appear on the homepage, toggle their visibility on or off, customize their labels, and control their interactive floating hover preview artwork.
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => items.length < 16 && setItems((all) => [...all, blankStrip()])}
                  className="rounded-full border border-border px-4 py-2 font-mono text-[10px] font-bold uppercase tracking-widest hover:bg-muted transition cursor-pointer"
                >
                  <Plus size={12} className="inline mr-1" />
                  Add Custom Row
                </button>
              </div>
            </div>

            {/* Quick Add from Available Events in Club Database */}
            {assets.events.length > 0 && (
              <div className="rounded-2xl border border-border bg-card/60 p-5">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Sparkles size={14} className="text-amber-500" />
                    <h3 className="font-mono text-xs uppercase font-bold tracking-wider">
                      Add Directly from Club Events Roster
                    </h3>
                  </div>
                  <span className="text-[11px] font-mono text-muted-foreground">
                    {assets.events.filter((ev) => !items.some((it) => it.eventId === ev.id)).length} unselected
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 max-h-56 overflow-y-auto p-1 pr-2">
                  {assets.events.map((ev) => {
                    const alreadyInStrip = items.some((it) => it.eventId === ev.id);
                    const thumbnail = ev.posterImage || ev.coverImage;

                    return (
                      <div
                        key={ev.id}
                        className={`flex items-center justify-between gap-2.5 p-2.5 rounded-xl border text-xs transition ${
                          alreadyInStrip
                            ? 'bg-muted/40 border-border/50 opacity-60'
                            : 'bg-background border-border hover:border-foreground/40'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {thumbnail ? (
                            <img
                              src={thumbnail}
                              alt=""
                              className="w-8 h-11 object-cover rounded shrink-0 border border-border"
                            />
                          ) : (
                            <div className="w-8 h-11 bg-muted rounded shrink-0 flex items-center justify-center font-mono text-[9px] text-muted-foreground border border-border">
                              No Art
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-medium truncate text-foreground" title={ev.title}>
                              {ev.title}
                            </p>
                            <p className="font-mono text-[10px] text-muted-foreground truncate">
                              {new Date(ev.date).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}
                            </p>
                          </div>
                        </div>

                        {alreadyInStrip ? (
                          <span className="font-mono text-[9px] uppercase px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 shrink-0 flex items-center gap-0.5">
                            <Check size={10} /> In Strip
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => addEventFromRoster(ev)}
                            className="shrink-0 px-2.5 py-1 rounded-lg bg-foreground text-background font-mono text-[10px] font-bold uppercase tracking-wider hover:opacity-90 transition cursor-pointer"
                          >
                            + Add
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Configured Strip Items */}
            <div className="space-y-4">
              {items.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border p-12 text-center">
                  <p className="font-serif italic text-lg text-muted-foreground">
                    No events configured in the homepage strip. Click above to add events from your club roster.
                  </p>
                </div>
              ) : (
                items.map((item, index) => {
                  const connectedEvent = item.eventId ? assets.events.find((x) => x.id === item.eventId) : undefined;
                  const isEnabled = item.enabled !== false;

                  return (
                    <article
                      key={index}
                      className={`rounded-2xl border transition-all ${
                        isEnabled
                          ? 'border-border bg-card shadow-xs'
                          : 'border-border/60 bg-muted/20 opacity-70'
                      } p-5 space-y-4`}
                    >
                      {/* Top Action Bar */}
                      <div className="flex items-center justify-between gap-3 pb-3 border-b border-border/60 flex-wrap">
                        <div className="flex items-center gap-3">
                          <span className="font-mono text-xs font-bold uppercase tracking-widest px-2.5 py-1 rounded-lg bg-muted text-foreground">
                            #{String(index + 1).padStart(2, '0')}
                          </span>

                          {/* Show / Hide Toggle Button */}
                          <button
                            type="button"
                            onClick={() => toggleEventEnabled(index)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-mono text-[10px] font-bold uppercase tracking-wider transition cursor-pointer ${
                              isEnabled
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25'
                                : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-500 border border-neutral-300 dark:border-neutral-700 hover:opacity-80'
                            }`}
                          >
                            {isEnabled ? (
                              <>
                                <Eye size={12} />
                                <span>Shown on Homepage</span>
                              </>
                            ) : (
                              <>
                                <EyeOff size={12} />
                                <span>Hidden from Homepage</span>
                              </>
                            )}
                          </button>

                          {connectedEvent && (
                            <Link
                              href={`/events/${connectedEvent.slug}`}
                              target="_blank"
                              className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 font-mono"
                            >
                              <span>View Public Page</span>
                              <ExternalLink size={10} />
                            </Link>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          {/* Reorder Up / Down */}
                          <button
                            type="button"
                            onClick={() => moveEvent(index, -1)}
                            disabled={index === 0}
                            title="Move Up in Strip"
                            className="p-1.5 rounded-lg border border-border hover:bg-muted disabled:opacity-30 transition cursor-pointer"
                          >
                            <ArrowUp size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveEvent(index, 1)}
                            disabled={index === items.length - 1}
                            title="Move Down in Strip"
                            className="p-1.5 rounded-lg border border-border hover:bg-muted disabled:opacity-30 transition cursor-pointer"
                          >
                            <ArrowDown size={14} />
                          </button>

                          {/* Delete */}
                          <button
                            type="button"
                            onClick={() => setItems((all) => all.filter((_, i) => i !== index))}
                            title="Remove from Homepage Strip"
                            className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10 transition cursor-pointer ml-1"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>

                      {/* Main Grid: Left Column (Event Meta) & Right Column (Hover Artwork) */}
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                        {/* Left: Event Details (7 cols) */}
                        <div className="lg:col-span-7 space-y-3">
                          {/* Connected Event Selector */}
                          <div>
                            <label className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground block mb-1">
                              Connected Club Event
                            </label>
                            <select
                              value={item.eventId || ''}
                              onChange={(e) => chooseEvent(index, e.target.value)}
                              className="w-full rounded-xl border border-border bg-background p-2.5 text-xs focus:outline-none cursor-pointer"
                            >
                              <option value="">Choose an event to link...</option>
                              {assets.events.map((ev) => (
                                <option key={ev.id} value={ev.id}>
                                  {ev.title} ({new Date(ev.date).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })})
                                </option>
                              ))}
                            </select>
                          </div>

                          {/* Title & Kind */}
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="sm:col-span-2 space-y-1">
                              <label className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                                Display Title
                              </label>
                              <input
                                value={item.title}
                                onChange={(e) =>
                                  setItems((all) =>
                                    all.map((x, i) => (i === index ? { ...x, title: e.target.value } : x))
                                  )
                                }
                                placeholder="Event title"
                                className="w-full rounded-xl border border-border bg-background p-2 text-sm"
                              />
                            </div>

                            <div className="space-y-1">
                              <label className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                                Category / Kind
                              </label>
                              <input
                                value={item.kind}
                                onChange={(e) =>
                                  setItems((all) =>
                                    all.map((x, i) => (i === index ? { ...x, kind: e.target.value } : x))
                                  )
                                }
                                placeholder="e.g. Poetry Slam"
                                className="w-full rounded-xl border border-border bg-background p-2 font-mono text-xs"
                              />
                            </div>
                          </div>

                          {/* Quick Kind Suggestion Chips */}
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono text-[9px] uppercase text-muted-foreground mr-1">Presets:</span>
                            {['Poetry Slam', 'Workshop Marathon', 'Alumni Panel', 'Lecture Series', 'Anthology Launch', 'Competition', 'Annual Meet'].map((chip) => (
                              <button
                                key={chip}
                                type="button"
                                onClick={() =>
                                  setItems((all) =>
                                    all.map((x, i) => (i === index ? { ...x, kind: chip } : x))
                                  )
                                }
                                className={`px-2 py-0.5 rounded-md font-mono text-[9px] border transition cursor-pointer ${
                                  item.kind === chip
                                    ? 'bg-foreground text-background border-foreground font-bold'
                                    : 'border-border text-muted-foreground hover:text-foreground hover:bg-muted'
                                }`}
                              >
                                {chip}
                              </button>
                            ))}
                          </div>

                          {/* Date, Venue, Link */}
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="space-y-1">
                              <label className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                                Date Label
                              </label>
                              <input
                                value={item.date}
                                onChange={(e) =>
                                  setItems((all) =>
                                    all.map((x, i) => (i === index ? { ...x, date: e.target.value } : x))
                                  )
                                }
                                placeholder="e.g. Aug 2025"
                                className="w-full rounded-xl border border-border bg-background p-2 text-xs font-mono"
                              />
                            </div>

                            <div className="space-y-1">
                              <label className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                                Venue Label
                              </label>
                              <input
                                value={item.venue}
                                onChange={(e) =>
                                  setItems((all) =>
                                    all.map((x, i) => (i === index ? { ...x, venue: e.target.value } : x))
                                  )
                                }
                                placeholder="e.g. Amphitheatre"
                                className="w-full rounded-xl border border-border bg-background p-2 text-xs"
                              />
                            </div>

                            <div className="space-y-1">
                              <label className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                                Link Href
                              </label>
                              <input
                                value={item.href}
                                onChange={(e) =>
                                  setItems((all) =>
                                    all.map((x, i) => (i === index ? { ...x, href: e.target.value } : x))
                                  )
                                }
                                placeholder="/events/monsoon-slams"
                                className="w-full rounded-xl border border-border bg-background p-2 text-xs font-mono"
                              />
                            </div>
                          </div>
                        </div>

                        {/* Right: Hover Image Artwork (5 cols) */}
                        <div className="lg:col-span-5 flex flex-col sm:flex-row gap-4 bg-background/60 p-3.5 rounded-xl border border-border">
                          {/* Live Hover Thumbnail */}
                          <div className="w-28 sm:w-32 aspect-[3/4.2] rounded-xl overflow-hidden border border-border bg-neutral-900 shrink-0 relative shadow-sm">
                            {item.image ? (
                              <img
                                {...getResponsiveImageProps(item.image, 320, {}, '160px')} loading="lazy" decoding="async"
                                alt=""
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex flex-col items-center justify-center p-2 text-center font-mono text-[9px] text-neutral-500">
                                <span>No Hover Image</span>
                              </div>
                            )}
                            <span className="absolute bottom-1 left-1 right-1 bg-black/75 text-[8px] font-mono text-white text-center py-0.5 rounded backdrop-blur-xs">
                              Hover Preview
                            </span>
                          </div>

                          {/* Image Selection Controls */}
                          <div className="flex-1 space-y-2 min-w-0">
                            <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground block font-bold">
                              Hover Image Artwork
                            </span>

                            {/* Preset Options from Connected Event */}
                            {connectedEvent && (
                              <div className="flex flex-col gap-1.5">
                                {connectedEvent.posterImage && (
                                  <button
                                    type="button"
                                    onClick={() => chooseEventArtwork(index, connectedEvent.posterImage!)}
                                    className={`flex items-center gap-2 p-1.5 rounded-lg border text-left text-xs transition cursor-pointer ${
                                      item.image === connectedEvent.posterImage
                                        ? 'border-foreground bg-muted font-medium'
                                        : 'border-border hover:bg-muted/60'
                                    }`}
                                  >
                                    <img
                                      {...getResponsiveImageProps(connectedEvent.posterImage, 320, {}, '160px')} loading="lazy" decoding="async"
                                      alt=""
                                      className="w-6 h-8 object-cover rounded shrink-0 border border-border"
                                    />
                                    <span className="truncate text-[11px]">Use Event Poster</span>
                                    {item.image === connectedEvent.posterImage && (
                                      <Check size={12} className="ml-auto text-emerald-500 shrink-0" />
                                    )}
                                  </button>
                                )}

                                {connectedEvent.coverImage && (
                                  <button
                                    type="button"
                                    onClick={() => chooseEventArtwork(index, connectedEvent.coverImage!)}
                                    className={`flex items-center gap-2 p-1.5 rounded-lg border text-left text-xs transition cursor-pointer ${
                                      item.image === connectedEvent.coverImage
                                        ? 'border-foreground bg-muted font-medium'
                                        : 'border-border hover:bg-muted/60'
                                    }`}
                                  >
                                    <img
                                      {...getResponsiveImageProps(connectedEvent.coverImage, 320, {}, '160px')} loading="lazy" decoding="async"
                                      alt=""
                                      className="w-6 h-8 object-cover rounded shrink-0 border border-border"
                                    />
                                    <span className="truncate text-[11px]">Use Event Cover</span>
                                    {item.image === connectedEvent.coverImage && (
                                      <Check size={12} className="ml-auto text-emerald-500 shrink-0" />
                                    )}
                                  </button>
                                )}
                              </div>
                            )}

                            {/* Upload Button */}
                            <div>
                              <label className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg border border-border bg-background hover:bg-muted text-[11px] font-mono uppercase font-bold tracking-wider transition cursor-pointer">
                                {eventUploadingIndex === index ? (
                                  <>
                                    <RefreshCw size={12} className="animate-spin" />
                                    <span>Uploading...</span>
                                  </>
                                ) : (
                                  <>
                                    <UploadCloud size={13} />
                                    <span>Upload Custom Image</span>
                                  </>
                                )}
                                <input
                                  type="file"
                                  accept={ACCEPT_MAP.MEDIA}
                                  disabled={eventUploadingIndex === index}
                                  className="hidden"
                                  onChange={(e) => void uploadEventHover(e.target.files?.[0], index)}
                                />
                              </label>
                            </div>

                            {/* Custom URL Input */}
                            <div>
                              <input
                                value={item.image}
                                onChange={(e) =>
                                  setItems((all) =>
                                    all.map((x, i) => (i === index ? { ...x, image: e.target.value } : x))
                                  )
                                }
                                placeholder="Paste image URL..."
                                className="w-full rounded-lg border border-border bg-background p-1.5 text-[11px] font-mono text-muted-foreground"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </section>
        )}

        {tab === 'voices' && (
          <section className="mt-6 max-w-3xl">
            <h2 className="font-serif text-2xl font-bold">Alumni testimonials</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Random shows four alumni quotes automatically. Curated lets you choose exactly who appears.
            </p>
            <div className="mt-5 flex gap-2">
              <button
                onClick={() => setMode('RANDOM')}
                className={`rounded-full px-4 py-2 font-mono text-[10px] font-bold uppercase tracking-widest transition cursor-pointer ${
                  mode === 'RANDOM' ? 'bg-foreground text-background' : 'border border-border'
                }`}
              >
                Random 4
              </button>
              <button
                onClick={() => setMode('CURATED')}
                className={`rounded-full px-4 py-2 font-mono text-[10px] font-bold uppercase tracking-widest transition cursor-pointer ${
                  mode === 'CURATED' ? 'bg-foreground text-background' : 'border border-border'
                }`}
              >
                Choose alumni
              </button>
            </div>
            {mode === 'CURATED' && (
              <div className="mt-5 space-y-2">
                {assets.alumni.map((alumnus) => (
                  <label key={alumnus.id} className="flex cursor-pointer gap-3 rounded-xl border border-border bg-card p-3 text-sm">
                    <input
                      type="checkbox"
                      checked={pinnedIds.includes(alumnus.id)}
                      disabled={!pinnedIds.includes(alumnus.id) && pinnedIds.length >= 4}
                      onChange={() =>
                        setPinnedIds((ids) =>
                          ids.includes(alumnus.id) ? ids.filter((id) => id !== alumnus.id) : [...ids, alumnus.id]
                        )
                      }
                    />
                    <span>
                      <strong>{alumnus.name}</strong>
                      <span className="ml-2 text-muted-foreground">
                        {alumnus.batch} · {alumnus.currentPosition}
                      </span>
                      <span className="mt-1 block text-muted-foreground">{alumnus.message}</span>
                    </span>
                  </label>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}

export default function HomepageCmsPage(props: { initialTab?: 'cards' | 'events' | 'voices' }) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-background px-5 py-10 text-foreground flex items-center justify-center">
          <div className="font-mono text-xs uppercase tracking-widest text-muted-foreground animate-pulse">
            Loading Homepage CMS...
          </div>
        </main>
      }
    >
      <HomepageCmsContent {...props} />
    </Suspense>
  );
}