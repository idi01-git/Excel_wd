// src/app/(admin)/admin/activities/page.tsx
'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  Plus,
  Calendar,
  MapPin,
  Users,
  Trash2,
  Edit,
  Search,
  X,
  ExternalLink,
  Clock,
  Camera,
  FileSpreadsheet,
  FileText,
  Upload,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  ChevronRight,
  Eye
} from 'lucide-react';
import { uploadImageBlob } from '@/lib/upload';
import { validateUploadFile, ACCEPT_MAP } from '@/lib/file-validation';
import { getOptimizedCardUrl } from '@/lib/image-optimization';

interface ActivityItem {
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
  galleryImages: string[];
  createdAt: string;
}

const CATEGORIES = ['All', 'Workshop', 'Reading Circle', 'Discussion', 'Meeting', 'Outreach'] as const;

export default function AdminActivitiesPage() {
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Modal State
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [editingActivity, setEditingActivity] = useState<ActivityItem | null>(null);
  const [saving, setSaving] = useState<boolean>(false);

  // Form Fields
  const [formTitle, setFormTitle] = useState<string>('');
  const [formSlug, setFormSlug] = useState<string>('');
  const [formCategory, setFormCategory] = useState<string>('Workshop');
  const [formDate, setFormDate] = useState<string>('');
  const [formTime, setFormTime] = useState<string>('');
  const [formVenue, setFormVenue] = useState<string>('');
  const [formParticipantCount, setFormParticipantCount] = useState<number>(0);
  const [formDescription, setFormDescription] = useState<string>('');
  const [formPosterImage, setFormPosterImage] = useState<string>('');
  const [formCoverImage, setFormCoverImage] = useState<string>('');
  const [formPhotosDriveUrl, setFormPhotosDriveUrl] = useState<string>('');
  const [formAttendanceUrl, setFormAttendanceUrl] = useState<string>('');
  const [formMomUrl, setFormMomUrl] = useState<string>('');
  const [formGalleryImagesText, setFormGalleryImagesText] = useState<string>('');
  const [uploadingPoster, setUploadingPoster] = useState<boolean>(false);

  const fetchActivities = async () => {
    try {
      const res = await fetch('/api/admin/activities');
      const data = await res.json();
      if (res.ok && data.success) {
        setActivities(data.activities || []);
      } else {
        setFeedback({ type: 'error', text: data.error || 'Failed to retrieve activities.' });
      }
    } catch (err) {
      console.error('Failed to fetch admin activities:', err);
      setFeedback({ type: 'error', text: 'Network error retrieving activities.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchActivities();
  }, []);

  const openCreateModal = () => {
    setEditingActivity(null);
    setFormTitle('');
    setFormSlug('');
    setFormCategory('Workshop');
    // Default date to today's YYYY-MM-DD
    setFormDate(new Date().toISOString().slice(0, 10));
    setFormTime('5:00 PM - 7:00 PM');
    setFormVenue('Heritage Library');
    setFormParticipantCount(0);
    setFormDescription('');
    setFormPosterImage('');
    setFormCoverImage('');
    setFormPhotosDriveUrl('');
    setFormAttendanceUrl('');
    setFormMomUrl('');
    setFormGalleryImagesText('');
    setModalOpen(true);
  };

  const openEditModal = (activity: ActivityItem) => {
    setEditingActivity(activity);
    setFormTitle(activity.title);
    setFormSlug(activity.slug);
    setFormCategory(activity.category);
    setFormDate(new Date(activity.date).toISOString().slice(0, 10));
    setFormTime(activity.time || '');
    setFormVenue(activity.venue);
    setFormParticipantCount(activity.participantCount || 0);
    setFormDescription(activity.description);
    setFormPosterImage(activity.posterImage || '');
    setFormCoverImage(activity.coverImage || '');
    setFormPhotosDriveUrl(activity.photosDriveUrl || '');
    setFormAttendanceUrl(activity.attendanceUrl || '');
    setFormMomUrl(activity.momUrl || '');
    setFormGalleryImagesText((activity.galleryImages || []).join('\n'));
    setModalOpen(true);
  };

  const handlePosterUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validation = validateUploadFile(file, 'COVER');
    if (!validation.valid) {
      setFeedback({ type: 'error', text: validation.error || 'Invalid image file.' });
      return;
    }

    setUploadingPoster(true);
    try {
      const uploadedUrl = await uploadImageBlob(file, 'activities', `${formSlug || 'activity'}_poster.jpg`);
      setFormPosterImage(uploadedUrl);
      setFeedback({ type: 'success', text: 'Poster image uploaded successfully!' });
    } catch (err: any) {
      console.error('Failed to upload poster:', err);
      setFeedback({ type: 'error', text: err.message || 'Failed to upload image.' });
    } finally {
      setUploadingPoster(false);
    }
  };

  const handleSaveActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || !formDescription.trim() || !formDate || !formVenue.trim()) {
      setFeedback({ type: 'error', text: 'Please fill in all required fields (Title, Description, Date, Venue).' });
      return;
    }

    setSaving(true);
    try {
      const galleryImages = formGalleryImagesText
        .split('\n')
        .map((url) => url.trim())
        .filter((url) => url.length > 0);

      const payload = {
        title: formTitle,
        slug: formSlug,
        category: formCategory,
        date: formDate,
        time: formTime,
        venue: formVenue,
        participantCount: formParticipantCount,
        description: formDescription,
        posterImage: formPosterImage,
        coverImage: formCoverImage || formPosterImage,
        photosDriveUrl: formPhotosDriveUrl,
        attendanceUrl: formAttendanceUrl,
        momUrl: formMomUrl,
        galleryImages,
      };

      let res;
      if (editingActivity) {
        res = await fetch(`/api/admin/activities/${editingActivity.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      } else {
        res = await fetch('/api/admin/activities', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      }

      const data = await res.json();
      if (res.ok && data.success) {
        setFeedback({
          type: 'success',
          text: `Activity "${formTitle}" successfully ${editingActivity ? 'updated' : 'created'}!`,
        });
        setModalOpen(false);
        fetchActivities();
      } else {
        setFeedback({ type: 'error', text: data.error || 'Failed to save activity.' });
      }
    } catch (err) {
      console.error('Error saving activity:', err);
      setFeedback({ type: 'error', text: 'Network error saving activity.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteActivity = async (id: string, title: string) => {
    if (!confirm(`Are you sure you want to permanently delete "${title}"?`)) {
      return;
    }

    setActionLoading(id);
    try {
      const res = await fetch(`/api/admin/activities/${id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setFeedback({ type: 'success', text: `Activity "${title}" deleted.` });
        fetchActivities();
      } else {
        setFeedback({ type: 'error', text: data.error || 'Failed to delete activity.' });
      }
    } catch (err) {
      console.error('Error deleting activity:', err);
      setFeedback({ type: 'error', text: 'Network error deleting activity.' });
    } finally {
      setActionLoading(null);
    }
  };

  // Filtered list
  const filteredActivities = useMemo(() => {
    return activities.filter((act) => {
      const matchCat = categoryFilter === 'All' || act.category.toLowerCase() === categoryFilter.toLowerCase();
      const matchSearch =
        !searchQuery.trim() ||
        act.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        act.venue.toLowerCase().includes(searchQuery.toLowerCase()) ||
        act.description.toLowerCase().includes(searchQuery.toLowerCase());
      return matchCat && matchSearch;
    });
  }, [activities, categoryFilter, searchQuery]);

  // Aggregate Stats
  const totalStudents = useMemo(() => {
    return activities.reduce((acc, curr) => acc + (curr.participantCount || 0), 0);
  }, [activities]);

  const withDrive = useMemo(() => activities.filter((a) => !!a.photosDriveUrl).length, [activities]);
  const withAttendance = useMemo(() => activities.filter((a) => !!a.attendanceUrl).length, [activities]);
  const withMom = useMemo(() => activities.filter((a) => !!a.momUrl).length, [activities]);

  return (
    <div className="w-full min-h-screen bg-slate-50 dark:bg-[#0c0d0e] text-slate-900 dark:text-slate-100 font-sans pb-32">
      
      {/* ── Top Header ── */}
      <section className="w-full border-b border-slate-200 dark:border-neutral-800 bg-white dark:bg-[#121315]">
        <div className="max-w-7xl mx-auto px-6 md:px-12 py-8">
          <Link
            href="/admin"
            className="text-[11px] font-bold uppercase tracking-widest text-slate-500 hover:text-slate-900 dark:hover:text-white transition inline-flex items-center gap-2 mb-4"
          >
            <ArrowLeft className="w-4 h-4" /> <span>Back to Admin Console</span>
          </Link>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <div className="flex items-center gap-2.5 mb-1.5">
                <span className="p-1.5 rounded-lg bg-cyan-100 dark:bg-cyan-950 text-cyan-700 dark:text-cyan-400">
                  <Sparkles className="w-4 h-4" />
                </span>
                <span className="text-xs font-bold uppercase tracking-widest text-cyan-600 dark:text-cyan-400">
                  Internal Archive
                </span>
              </div>
              <h1 className="font-serif text-3xl md:text-4xl text-slate-900 dark:text-white font-normal">
                Club Activities & Sessions
              </h1>
              <p className="text-sm text-slate-500 max-w-2xl mt-1">
                Curate reading circles, workshops, and meets. Track student participation metrics and link Google Drive photo folders, attendance spreadsheets, and MoM records.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <Link
                href="/activities"
                target="_blank"
                className="px-4 py-2 text-xs font-bold uppercase tracking-widest text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-neutral-700 hover:bg-slate-100 dark:hover:bg-neutral-800 rounded-lg inline-flex items-center gap-2 transition"
              >
                <Eye className="w-4 h-4" /> Live Catalog
              </Link>
              <Link
                href="/admin/activities/new"
                className="px-5 py-2.5 text-xs font-bold uppercase tracking-widest bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg shadow-sm inline-flex items-center gap-2 transition"
              >
                <Plus className="w-4 h-4" /> New Activity
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── Feedback Notification ── */}
      <AnimatePresence>
        {feedback && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className={`max-w-7xl mx-auto mx-6 md:mx-12 mt-6 p-4 rounded-xl border flex items-center justify-between ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-900 dark:text-emerald-300'
                : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-900 dark:text-rose-300'
            }`}
          >
            <div className="flex items-center gap-3">
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
              )}
              <span className="text-sm font-medium">{feedback.text}</span>
            </div>
            <button
              onClick={() => setFeedback(null)}
              className="text-xs uppercase font-bold tracking-wider hover:opacity-75"
            >
              Dismiss
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Summary Stats ── */}
      <section className="max-w-7xl mx-auto px-6 md:px-12 py-8">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-5 rounded-xl bg-white dark:bg-[#151619] border border-slate-200 dark:border-neutral-800">
            <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 block mb-1">
              Archived Sessions
            </span>
            <div className="text-3xl font-serif font-bold text-slate-900 dark:text-white">
              {activities.length}
            </div>
          </div>
          <div className="p-5 rounded-xl bg-white dark:bg-[#151619] border border-slate-200 dark:border-neutral-800">
            <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 block mb-1">
              Total Students Engaged
            </span>
            <div className="text-3xl font-serif font-bold text-cyan-600 dark:text-cyan-400">
              {totalStudents.toLocaleString()}
            </div>
          </div>
          <div className="p-5 rounded-xl bg-white dark:bg-[#151619] border border-slate-200 dark:border-neutral-800">
            <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 block mb-1">
              Photo Drives Uploaded
            </span>
            <div className="text-3xl font-serif font-bold text-slate-900 dark:text-white">
              {withDrive} <span className="text-sm font-normal text-slate-400">/ {activities.length}</span>
            </div>
          </div>
          <div className="p-5 rounded-xl bg-white dark:bg-[#151619] border border-slate-200 dark:border-neutral-800">
            <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 block mb-1">
              MoM Records Linked
            </span>
            <div className="text-3xl font-serif font-bold text-slate-900 dark:text-white">
              {withMom} <span className="text-sm font-normal text-slate-400">/ {activities.length}</span>
            </div>
          </div>
        </div>
      </section>

      {/* ── Filters & Search ── */}
      <section className="max-w-7xl mx-auto px-6 md:px-12 pb-6">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                onClick={() => setCategoryFilter(cat)}
                className={`px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider rounded-lg transition ${
                  categoryFilter === cat
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'bg-white dark:bg-[#151619] text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-neutral-800 hover:border-slate-400'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative min-w-[240px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by title or venue..."
              className="w-full pl-9 pr-4 py-2 text-xs bg-white dark:bg-[#151619] border border-slate-200 dark:border-neutral-800 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-cyan-500"
            />
          </div>
        </div>
      </section>

      {/* ── Activities Table / List ── */}
      <section className="max-w-7xl mx-auto px-6 md:px-12">
        {loading ? (
          <div className="p-16 text-center text-slate-400">Loading activities...</div>
        ) : filteredActivities.length > 0 ? (
          <div className="bg-white dark:bg-[#121315] border border-slate-200 dark:border-neutral-800 rounded-xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-neutral-800 bg-slate-50/50 dark:bg-neutral-900/40 text-slate-400 uppercase tracking-widest font-bold text-[10px]">
                    <th className="py-3.5 px-4">Session</th>
                    <th className="py-3.5 px-4">Category</th>
                    <th className="py-3.5 px-4">Date & Time</th>
                    <th className="py-3.5 px-4">Venue</th>
                    <th className="py-3.5 px-4 text-center">Participants</th>
                    <th className="py-3.5 px-4 text-center">Linked Records</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-neutral-800/60">
                  {filteredActivities.map((act) => {
                    const actDate = new Date(act.date);
                    return (
                      <tr key={act.id} className="hover:bg-slate-50 dark:hover:bg-neutral-900/30 transition">
                        
                        {/* Title & Thumbnail */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-neutral-800 overflow-hidden shrink-0">
                              <img
                                src={getOptimizedCardUrl(act.posterImage || 'https://images.unsplash.com/photo-1516962215378-7fa2e137ae93?w=200&fit=crop', 200)}
                                alt=""
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div>
                              <Link
                                href={`/admin/activities/${act.id}`}
                                className="font-bold text-slate-900 dark:text-white hover:text-cyan-600 transition block leading-snug"
                              >
                                {act.title}
                              </Link>
                              <div className="text-[10px] text-slate-400 font-mono">
                                /{act.slug}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Category */}
                        <td className="py-3.5 px-4">
                          <span className="px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider bg-slate-100 dark:bg-neutral-800 text-slate-700 dark:text-slate-300">
                            {act.category}
                          </span>
                        </td>

                        {/* Date & Time */}
                        <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">
                          <div>
                            {actDate.toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </div>
                          {act.time && (
                            <div className="text-[10px] text-slate-400">
                              {act.time}
                            </div>
                          )}
                        </td>

                        {/* Venue */}
                        <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">
                          {act.venue}
                        </td>

                        {/* Participants */}
                        <td className="py-3.5 px-4 text-center">
                          <span className="inline-flex items-center gap-1 font-bold text-slate-900 dark:text-white">
                            <Users className="w-3.5 h-3.5 text-cyan-600" />
                            {act.participantCount}
                          </span>
                        </td>

                        {/* Linked Records Pills */}
                        <td className="py-3.5 px-4 text-center">
                          <div className="inline-flex items-center gap-1.5">
                            <span
                              title={act.photosDriveUrl ? 'Photos Drive Linked' : 'No Drive Link'}
                              className={`p-1 rounded-md ${
                                act.photosDriveUrl
                                  ? 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-400'
                                  : 'bg-slate-100 text-slate-300 dark:bg-neutral-800 dark:text-neutral-600'
                              }`}
                            >
                              <Camera className="w-3.5 h-3.5" />
                            </span>
                            <span
                              title={act.attendanceUrl ? 'Attendance Sheet Linked' : 'No Attendance Link'}
                              className={`p-1 rounded-md ${
                                act.attendanceUrl
                                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400'
                                  : 'bg-slate-100 text-slate-300 dark:bg-neutral-800 dark:text-neutral-600'
                              }`}
                            >
                              <FileSpreadsheet className="w-3.5 h-3.5" />
                            </span>
                            <span
                              title={act.momUrl ? 'Minutes of Meeting (MoM) Linked' : 'No MoM Link'}
                              className={`p-1 rounded-md ${
                                act.momUrl
                                  ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400'
                                  : 'bg-slate-100 text-slate-300 dark:bg-neutral-800 dark:text-neutral-600'
                              }`}
                            >
                              <FileText className="w-3.5 h-3.5" />
                            </span>
                          </div>
                        </td>

                        {/* Actions */}
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Link
                              href={`/activities/${act.slug}`}
                              target="_blank"
                              className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-md hover:bg-slate-100 dark:hover:bg-neutral-800 transition"
                              title="Preview on site"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </Link>
                            <Link
                              href={`/admin/activities/${act.id}`}
                              className="p-1.5 text-slate-400 hover:text-cyan-600 dark:hover:text-cyan-400 rounded-md hover:bg-slate-100 dark:hover:bg-neutral-800 transition"
                              title="Edit activity"
                            >
                              <Edit className="w-4 h-4" />
                            </Link>
                            <button
                              onClick={() => handleDeleteActivity(act.id, act.title)}
                              disabled={actionLoading === act.id}
                              className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-md hover:bg-slate-100 dark:hover:bg-neutral-800 transition cursor-pointer"
                              title="Delete activity"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>

                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="p-16 text-center bg-white dark:bg-[#121315] border border-slate-200 dark:border-neutral-800 rounded-xl">
            <Calendar className="w-10 h-10 mx-auto mb-3 text-slate-400 opacity-40" />
            <h3 className="font-serif text-lg text-slate-800 dark:text-slate-200 mb-1">
              No Activities Found
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Get started by recording your first club session or workshop.
            </p>
            <Link
              href="/admin/activities/new"
              className="px-4 py-2 text-xs font-bold uppercase tracking-widest bg-cyan-600 text-white rounded-lg inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" /> Create Activity
            </Link>
          </div>
        )}
      </section>

      {/* ── Create / Edit Modal ── */}
      <AnimatePresence>
        {modalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-100 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
            onClick={() => setModalOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl bg-white dark:bg-[#151619] border border-slate-200 dark:border-neutral-800 rounded-2xl shadow-2xl overflow-hidden my-8"
            >
              {/* Modal Header */}
              <div className="px-6 py-5 border-b border-slate-200 dark:border-neutral-800 flex items-center justify-between">
                <div>
                  <h2 className="font-serif text-xl font-normal text-slate-900 dark:text-white">
                    {editingActivity ? 'Edit Activity Record' : 'Record New Activity'}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Enter details, student participant count, and link Google Drive or documents.
                  </p>
                </div>
                <button
                  onClick={() => setModalOpen(false)}
                  className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-neutral-800 transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Form Body */}
              <form onSubmit={handleSaveActivity} className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
                
                {/* Title */}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                    Activity Title <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formTitle}
                    onChange={(e) => {
                      setFormTitle(e.target.value);
                      if (!editingActivity && !formSlug) {
                        setFormSlug(
                          e.target.value
                            .toLowerCase()
                            .replace(/[^a-z0-9]+/g, '-')
                            .replace(/(^-|-$)/g, '')
                            .slice(0, 45)
                        );
                      }
                    }}
                    placeholder="e.g. Monsoon Poetry & Spoken Word Circle"
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-cyan-500"
                  />
                </div>

                {/* Slug & Category */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                      URL Slug
                    </label>
                    <input
                      type="text"
                      value={formSlug}
                      onChange={(e) => setFormSlug(e.target.value)}
                      placeholder="monsoon-poetry-circle"
                      className="w-full px-3.5 py-2 text-sm font-mono bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-cyan-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                      Category
                    </label>
                    <select
                      value={formCategory}
                      onChange={(e) => setFormCategory(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-cyan-500"
                    >
                      <option value="Workshop">Workshop</option>
                      <option value="Reading Circle">Reading Circle</option>
                      <option value="Discussion">Discussion</option>
                      <option value="Meeting">Meeting</option>
                      <option value="Outreach">Outreach</option>
                      <option value="Session">Session</option>
                    </select>
                  </div>
                </div>

                {/* Date, Time, Venue */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                      Date <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      required
                      value={formDate}
                      onChange={(e) => setFormDate(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-cyan-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                      Time Slot
                    </label>
                    <input
                      type="text"
                      value={formTime}
                      onChange={(e) => setFormTime(e.target.value)}
                      placeholder="e.g. 5:00 PM - 7:00 PM"
                      className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-cyan-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                      Venue <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={formVenue}
                      onChange={(e) => setFormVenue(e.target.value)}
                      placeholder="Heritage Library"
                      className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-cyan-500"
                    />
                  </div>
                </div>

                {/* Participant Count */}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                    Number of Students Participated <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Users className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="number"
                      min={0}
                      value={formParticipantCount}
                      onChange={(e) => setFormParticipantCount(parseInt(e.target.value, 10) || 0)}
                      placeholder="e.g. 42"
                      className="w-full pl-10 pr-4 py-2 text-sm bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-cyan-500"
                    />
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">
                    Displayed prominently on the activity details page.
                  </p>
                </div>

                {/* Description */}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                    Session Description & Discussion Summary <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    required
                    rows={4}
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    placeholder="Briefly describe what took place, key topics explored, student responses, and outcomes..."
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-cyan-500"
                  />
                </div>

                {/* Poster Image */}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                    Poster Image URL or Upload
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={formPosterImage}
                      onChange={(e) => setFormPosterImage(e.target.value)}
                      placeholder="https://images.unsplash.com/..."
                      className="flex-1 px-3.5 py-2 text-sm bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-cyan-500"
                    />
                    <label className="px-4 py-2 text-xs font-bold uppercase tracking-widest bg-slate-100 dark:bg-neutral-800 hover:bg-slate-200 dark:hover:bg-neutral-700 text-slate-700 dark:text-slate-200 rounded-lg cursor-pointer inline-flex items-center gap-1.5 shrink-0 transition">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingPoster ? 'Uploading...' : 'Upload'}</span>
                      <input
                        type="file"
                        accept={ACCEPT_MAP.COVER}
                        onChange={handlePosterUpload}
                        disabled={uploadingPoster}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                {/* Resource Links Section */}
                <div className="pt-2 border-t border-slate-200 dark:border-neutral-800 space-y-4">
                  <h3 className="text-xs font-bold uppercase tracking-widest text-cyan-600 dark:text-cyan-400">
                    Linked Documents & Media
                  </h3>

                  {/* Photos Drive URL */}
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                      Google Drive Photos Folder URL
                    </label>
                    <div className="relative">
                      <Camera className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-sky-500" />
                      <input
                        type="url"
                        value={formPhotosDriveUrl}
                        onChange={(e) => setFormPhotosDriveUrl(e.target.value)}
                        placeholder="https://drive.google.com/drive/folders/..."
                        className="w-full pl-10 pr-4 py-2 text-sm bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-cyan-500"
                      />
                    </div>
                  </div>

                  {/* Attendance URL */}
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                      Attendance Sheet Document URL
                    </label>
                    <div className="relative">
                      <FileSpreadsheet className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-emerald-500" />
                      <input
                        type="url"
                        value={formAttendanceUrl}
                        onChange={(e) => setFormAttendanceUrl(e.target.value)}
                        placeholder="https://docs.google.com/spreadsheets/d/..."
                        className="w-full pl-10 pr-4 py-2 text-sm bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-cyan-500"
                      />
                    </div>
                  </div>

                  {/* MoM URL */}
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                      Minutes of Meeting (MoM) Document URL
                    </label>
                    <div className="relative">
                      <FileText className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-amber-500" />
                      <input
                        type="url"
                        value={formMomUrl}
                        onChange={(e) => setFormMomUrl(e.target.value)}
                        placeholder="https://docs.google.com/document/d/..."
                        className="w-full pl-10 pr-4 py-2 text-sm bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-cyan-500"
                      />
                    </div>
                  </div>

                  {/* Additional Gallery URLs */}
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                      Additional Gallery Image URLs (one per line)
                    </label>
                    <textarea
                      rows={3}
                      value={formGalleryImagesText}
                      onChange={(e) => setFormGalleryImagesText(e.target.value)}
                      placeholder="https://images.unsplash.com/photo-1...&#10;https://images.unsplash.com/photo-2..."
                      className="w-full px-3.5 py-2 text-xs font-mono bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-cyan-500"
                    />
                  </div>
                </div>

                {/* Actions */}
                <div className="pt-4 border-t border-slate-200 dark:border-neutral-800 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-6 py-2.5 text-xs font-bold uppercase tracking-widest bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg shadow-sm transition disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : editingActivity ? 'Update Activity' : 'Publish Activity'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}
