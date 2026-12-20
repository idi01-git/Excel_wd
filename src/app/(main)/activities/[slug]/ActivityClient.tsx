// src/app/(main)/activities/[slug]/page.tsx
'use client';

import type { activityPage } from '@/lib/detail-data';
import { useLocalDates } from '@/hooks/useLocalDates';

import { useParams, useRouter } from 'next/navigation';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { 
  ArrowLeft, 
  ExternalLink
} from 'lucide-react';
import { getOptimizedCardUrl } from '@/lib/image-optimization';

interface ActivityDetail {
  id: string;
  title: string;
  slug: string;
  description: string;
  category: string;
  posterImage?: string | null;
  coverImage?: string | null;
  date: string;
  time?: string | null;
  venue: string;
  participantCount: number;
  photosDriveUrl?: string | null;
  attendanceUrl?: string | null;
  momUrl?: string | null;
}

export default function ActivityDetailPage({ initial }: { initial: Awaited<ReturnType<typeof activityPage>> }) {
  const localDates = useLocalDates();
  const params = useParams();
  const router = useRouter();
  const slug = params.slug as string;

  const [activity, setActivity] = useState<ActivityDetail | null>(initial);
  const [loading, setLoading] = useState<boolean>(!initial);

  const fetchDetail = async () => {
    try {
      const res = await fetch(`/api/activities/${slug}`);
      const data = await res.json();
      if (data.success && data.activity) {
        setActivity(data.activity);
      } else {
        router.push('/404');
      }
    } catch (error) {
      console.error('Failed to load activity details:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (slug && !initial) {
      fetchDetail();
    }
  }, [slug, initial]);

  if (loading || !activity) {
    return (
      <div className="w-full min-h-screen flex items-center justify-center bg-white dark:bg-[#111] font-serif text-black dark:text-[#eee]">
        <div className="flex flex-col items-center gap-6">
          <div className="w-12 h-12 border-t-2 border-b-2 border-black dark:border-white animate-spin" />
          <p className="tracking-[0.2em] uppercase text-xs font-sans font-bold">PRINTING PRESS</p>
        </div>
      </div>
    );
  }

  const activityDate = new Date(activity.date);
  const isPast = activityDate.getTime() < (localDates ? Date.now() : initial?.now ?? Date.now());
  const activityStatus = isPast ? 'PAST' : 'UPCOMING';
  const eventType = activity.category || 'Session';

  return (
    <main className="w-full min-h-screen bg-white dark:bg-[#111] text-black dark:text-[#eee] font-serif selection:bg-black selection:text-white dark:selection:bg-white dark:selection:text-black transition-colors duration-300">
      
      {/* Newspaper Masthead Navigation */}
      <div className="w-full border-b border-black dark:border-[#eee] py-3.5 px-4 md:px-8 flex justify-between items-center bg-transparent">
        <Link 
          href="/activities" 
          className="text-xs uppercase tracking-widest font-sans font-bold hover:underline underline-offset-4 flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" /> <span>THE ACTIVITIES ARCHIVE</span>
        </Link>
        <div className="text-xs uppercase tracking-widest font-sans font-bold text-right hidden md:block">
          {`VOL. I — ISSUE ${activity.id.substring(0, 6).toUpperCase()}`}
        </div>
      </div>

      <div className="w-full max-w-screen-2xl mx-auto px-4 md:px-8 py-8 md:py-12">
        
        {/* Newspaper Headline Block */}
        <div className="border-b-4 md:border-b-[6px] border-double border-black dark:border-[#eee] pb-8 mb-8 text-center flex flex-col items-center">
          <div className="text-[10px] md:text-xs font-sans font-bold uppercase tracking-[0.3em] mb-6 flex items-center gap-4">
            <span className="w-8 md:w-16 h-px bg-black dark:bg-[#eee]" />
            {eventType} / {activityStatus}
            <span className="w-8 md:w-16 h-px bg-black dark:bg-[#eee]" />
          </div>
          <h1 className="font-serif text-5xl md:text-7xl lg:text-[7rem] font-bold uppercase tracking-tighter leading-[0.9] max-w-5xl mx-auto">
            {activity.title}
          </h1>
        </div>

        {/* Center Content Column (Matching Event Page Typography, Style & Image Responsiveness) */}
        <div className="max-w-4xl mx-auto">
          
          {/* Article Info Bar */}
          <div className="border-y-2 border-black dark:border-[#eee] py-4 mb-8 font-sans">
            {/* Row 1: Date & Time */}
            <div className="grid grid-cols-2 gap-x-6 pb-3.5 border-b border-black/15 dark:border-white/15">
              <div className="flex flex-col">
                <span className="text-[10px] font-mono font-bold uppercase tracking-[0.2em] text-neutral-500 dark:text-neutral-400 mb-1">
                  DATE
                </span>
                <span className="text-sm sm:text-base md:text-lg font-bold uppercase tracking-tight text-foreground">
                  {activityDate.toLocaleDateString(localDates ? undefined : 'en-IN', { timeZone: localDates ? undefined : 'Asia/Kolkata', month: 'short', day: '2-digit', year: 'numeric' })}
                </span>
              </div>

              <div className="flex flex-col border-l border-black/15 dark:border-white/15 pl-4 sm:pl-6">
                <span className="text-[10px] font-mono font-bold uppercase tracking-[0.2em] text-neutral-500 dark:text-neutral-400 mb-1">
                  TIME
                </span>
                <span className="text-sm sm:text-base md:text-lg font-bold uppercase tracking-tight text-foreground">
                  {activity.time || 'TBA'}
                </span>
              </div>
            </div>

            {/* Row 2: Location & Students Attended */}
            <div className="grid grid-cols-2 gap-x-6 pt-3.5">
              <div className="flex flex-col">
                <span className="text-[10px] font-mono font-bold uppercase tracking-[0.2em] text-neutral-500 dark:text-neutral-400 mb-1">
                  LOCATION
                </span>
                <span className="text-sm sm:text-base md:text-lg font-bold uppercase tracking-tight leading-snug text-foreground">
                  {activity.venue}
                </span>
              </div>

              <div className="flex flex-col border-l border-black/15 dark:border-white/15 pl-4 sm:pl-6">
                <span className="text-[10px] font-mono font-bold uppercase tracking-[0.2em] text-neutral-500 dark:text-neutral-400 mb-1">
                  STUDENTS ATTENDED
                </span>
                <span className="text-sm sm:text-base md:text-lg font-bold uppercase tracking-tight text-foreground">
                  {activity.participantCount} STUDENTS
                </span>
              </div>
            </div>
          </div>

          {/* Article Body */}
          <div className="mb-12 border-b border-black dark:border-[#eee] pb-12">
            <h3 className="font-sans text-xl font-bold uppercase tracking-tighter mb-6 border-b-[3px] border-double border-black dark:border-[#eee] pb-2">
              THE DISPATCH & DETAILS
            </h3>
            
            <div className="flow-root">
              <figure className="w-full md:w-[48%] lg:w-[45%] float-none md:float-left md:mr-8 mb-6 flex flex-col">
                <img 
                  src={getOptimizedCardUrl(activity.posterImage || activity.coverImage || 'https://images.unsplash.com/photo-1511578314322-379afb476865?w=800&fit=crop', 800)} 
                  alt={activity.title}
                  className="w-full h-auto grayscale border border-black dark:border-[#eee] p-1 shadow-sm"
                />
                <figcaption className="text-[10px] font-sans uppercase tracking-widest mt-2.5 border-b border-black dark:border-[#eee] pb-1.5 text-center md:text-left opacity-75">
                  FIG 1. — OFFICIAL SESSION POSTER
                </figcaption>
              </figure>
              
              <div className="space-y-6 text-lg md:text-xl leading-relaxed font-serif text-left">
                {activity.description.split('\n\n').map((paragraph, i) => (
                  <p 
                    key={i} 
                    className={i === 0 ? "first-letter:text-7xl first-letter:font-bold first-letter:float-left first-letter:mr-3.5 first-letter:mt-1 first-letter:font-serif first-letter:leading-none" : ""}
                  >
                    {paragraph}
                  </p>
                ))}
              </div>
            </div>
          </div>

          {/* Classifieds & Attachments (Photos Drive, Attendance, MoM) */}
          <div className="mb-12 border-b-[3px] border-double border-black dark:border-[#eee] pb-12">
            <h3 className="font-sans text-xl font-bold uppercase tracking-tighter mb-6 text-center border-y border-black dark:border-[#eee] py-2">
              CLASSIFIEDS & ATTACHMENTS
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              
              {/* Drive of Photos */}
              {activity.photosDriveUrl ? (
                <a 
                  href={activity.photosDriveUrl} 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  className="p-4 border border-black dark:border-[#eee] hover:bg-black hover:text-white dark:hover:bg-[#eee] dark:hover:text-[#111] transition-colors font-sans flex flex-col justify-between group"
                >
                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-widest opacity-70 mb-1">
                      OFFICIAL ARCHIVE
                    </span>
                    <span className="block font-bold uppercase text-sm">
                      Drive of Photos
                    </span>
                  </div>
                  <ExternalLink className="w-4 h-4 mt-4 self-end" />
                </a>
              ) : (
                <div className="p-4 border border-dashed border-black/40 dark:border-[#eee]/40 opacity-55 font-sans flex flex-col justify-between">
                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-widest opacity-70 mb-1">
                      OFFICIAL ARCHIVE
                    </span>
                    <span className="block font-bold uppercase text-sm">
                      Drive of Photos
                    </span>
                  </div>
                  <span className="mt-4 self-end text-[10px] font-bold uppercase tracking-widest">
                    Not attached
                  </span>
                </div>
              )}

              {/* Attendance Sheet */}
              {activity.attendanceUrl ? (
                <a 
                  href={activity.attendanceUrl} 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  className="p-4 border border-black dark:border-[#eee] hover:bg-black hover:text-white dark:hover:bg-[#eee] dark:hover:text-[#111] transition-colors font-sans flex flex-col justify-between group"
                >
                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-widest opacity-70 mb-1">
                      OFFICIAL ROSTER
                    </span>
                    <span className="block font-bold uppercase text-sm">
                      Attendance Record
                    </span>
                  </div>
                  <ExternalLink className="w-4 h-4 mt-4 self-end" />
                </a>
              ) : (
                <div className="p-4 border border-dashed border-black/40 dark:border-[#eee]/40 opacity-55 font-sans flex flex-col justify-between">
                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-widest opacity-70 mb-1">
                      OFFICIAL ROSTER
                    </span>
                    <span className="block font-bold uppercase text-sm">
                      Attendance Record
                    </span>
                  </div>
                  <span className="mt-4 self-end text-[10px] font-bold uppercase tracking-widest">
                    Not attached
                  </span>
                </div>
              )}

              {/* Minutes of Meeting (MoM) */}
              {activity.momUrl ? (
                <a 
                  href={activity.momUrl} 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  className="p-4 border border-black dark:border-[#eee] hover:bg-black hover:text-white dark:hover:bg-[#eee] dark:hover:text-[#111] transition-colors font-sans flex flex-col justify-between group"
                >
                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-widest opacity-70 mb-1">
                      PROCEEDINGS
                    </span>
                    <span className="block font-bold uppercase text-sm">
                      Minutes of Meeting (MoM)
                    </span>
                  </div>
                  <ExternalLink className="w-4 h-4 mt-4 self-end" />
                </a>
              ) : (
                <div className="p-4 border border-dashed border-black/40 dark:border-[#eee]/40 opacity-55 font-sans flex flex-col justify-between">
                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-widest opacity-70 mb-1">
                      PROCEEDINGS
                    </span>
                    <span className="block font-bold uppercase text-sm">
                      Minutes of Meeting (MoM)
                    </span>
                  </div>
                  <span className="mt-4 self-end text-[10px] font-bold uppercase tracking-widest">
                    Not attached
                  </span>
                </div>
              )}

            </div>
          </div>

        </div>

      </div>

    </main>
  );
}
