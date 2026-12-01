// src/app/(admin)/admin/activities/[id]/page.tsx
'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Calendar,
  MapPin,
  Users,
  Clock,
  Upload,
  X,
  Loader2,
  CheckCircle2,
  Camera,
  FileSpreadsheet,
  FileText,
  AlertCircle,
  ExternalLink,
  Trash2,
} from 'lucide-react';
import { uploadImageBlob } from '@/lib/upload';
import { validateUploadFile } from '@/lib/file-validation';

const inputCls =
  'w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0e0e0e] px-3.5 py-2.5 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-none focus:border-neutral-400 dark:focus:border-neutral-600 transition-colors';
const labelCls =
  'font-mono text-[10px] uppercase tracking-wider text-neutral-500 font-semibold block mb-1';
const cardCls =
  'space-y-5 rounded-2xl border border-neutral-200 dark:border-neutral-800/90 bg-white dark:bg-[#0a0a0a] p-5 sm:p-6 shadow-xs';

const CATEGORIES = ['Workshop', 'Reading Circle', 'Discussion', 'Meeting', 'Outreach', 'Other'] as const;

export default function AdminEditActivityPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Basics & Logistics
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [category, setCategory] = useState<string>('Workshop');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [venue, setVenue] = useState('');
  const [participantCount, setParticipantCount] = useState<string>('0');
  const [description, setDescription] = useState('');

  // Poster Image
  const [posterImage, setPosterImage] = useState('');
  const [uploadingPoster, setUploadingPoster] = useState(false);

  // Archival Records & Files
  const [photosDriveUrl, setPhotosDriveUrl] = useState('');
  const [attendanceUrl, setAttendanceUrl] = useState('');
  const [momUrl, setMomUrl] = useState('');

  useEffect(() => {
    if (!id) return;
    const fetchActivity = async () => {
      try {
        const res = await fetch(`/api/admin/activities/${id}`);
        const data = await res.json();
        if (res.ok && data.success && data.activity) {
          const act = data.activity;
          setTitle(act.title || '');
          setSlug(act.slug || '');
          setCategory(act.category || 'Workshop');
          setDate(act.date ? new Date(act.date).toISOString().slice(0, 10) : '');
          setTime(act.time || '');
          setVenue(act.venue || '');
          setParticipantCount((act.participantCount ?? 0).toString());
          setDescription(act.description || '');
          setPosterImage(act.posterImage || act.coverImage || '');
          setPhotosDriveUrl(act.photosDriveUrl || '');
          setAttendanceUrl(act.attendanceUrl || '');
          setMomUrl(act.momUrl || '');
        } else {
          setFeedback({ type: 'error', text: data.error || 'Failed to fetch activity.' });
        }
      } catch (err: any) {
        console.error('Failed to load activity:', err);
        setFeedback({ type: 'error', text: 'Network error retrieving activity details.' });
      } finally {
        setLoading(false);
      }
    };
    fetchActivity();
  }, [id]);

  const handlePosterUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validation = validateUploadFile(file, 'MEDIA');
    if (!validation.valid) {
      alert(validation.error || 'Invalid image file.');
      return;
    }

    setUploadingPoster(true);
    try {
      const uploadedUrl = await uploadImageBlob(file, 'activities', `${slug || 'activity'}_poster.jpg`);
      setPosterImage(uploadedUrl);
    } catch (err: any) {
      console.error('Failed to upload poster:', err);
      alert(err.message || 'Failed to upload image.');
    } finally {
      setUploadingPoster(false);
    }
  };

  const validate = (): string[] => {
    const errs: string[] = [];
    if (!title.trim()) errs.push('Activity title is required.');
    if (!description.trim()) errs.push('Description is required.');
    if (!date) errs.push('Session date is required.');
    if (!venue.trim()) errs.push('Venue / location is required.');
    const count = parseInt(participantCount, 10);
    if (isNaN(count) || count < 0) {
      errs.push('Student attendance count must be 0 or greater.');
    }
    return errs;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const errs = validate();
    setErrors(errs);
    if (errs.length > 0) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const payload = {
        title: title.trim(),
        slug: slug.trim() || undefined,
        category: category.trim(),
        date,
        time: time.trim() || null,
        venue: venue.trim(),
        participantCount: parseInt(participantCount, 10) || 0,
        description: description.trim(),
        posterImage: posterImage || null,
        coverImage: posterImage || null,
        photosDriveUrl: photosDriveUrl.trim() || null,
        attendanceUrl: attendanceUrl.trim() || null,
        momUrl: momUrl.trim() || null,
      };

      const res = await fetch(`/api/admin/activities/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to update activity.');
      }

      setFeedback({ type: 'success', text: 'Activity record saved successfully!' });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      console.error('Error updating activity:', err);
      setErrors([err.message || 'Failed to update activity.']);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm(`Are you sure you want to permanently delete "${title}"? This cannot be undone.`)) {
      return;
    }

    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/activities/${id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to delete activity.');
      }

      router.push('/admin/activities');
      router.refresh();
    } catch (err: any) {
      console.error('Failed to delete activity:', err);
      alert(err.message || 'Failed to delete activity.');
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="w-full min-h-[60vh] flex flex-col items-center justify-center gap-3">
        <Loader2 size={28} className="animate-spin text-neutral-400" />
        <p className="font-mono text-xs uppercase tracking-widest text-neutral-400">Loading Activity Record…</p>
      </div>
    );
  }

  return (
    <div className="w-full min-h-screen bg-neutral-50 dark:bg-[#070707] text-neutral-900 dark:text-neutral-100 selection:bg-neutral-900 selection:text-white dark:selection:bg-white dark:selection:text-neutral-950 px-4 sm:px-6 md:px-8 py-8 md:py-10 max-w-5xl mx-auto space-y-8">
      {/* Header */}
      <div className="space-y-4">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2.5">
          <Link
            href="/admin/activities"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0e0e0e] hover:bg-neutral-100 dark:hover:bg-neutral-850 text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white transition-all shadow-xs"
          >
            <ArrowLeft size={13} />
            <span>Activities Manager</span>
          </Link>
          <span className="text-neutral-300 dark:text-neutral-700 text-xs">•</span>
          <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wider font-mono truncate max-w-xs">
            {slug}
          </span>
        </div>

        {/* Title & Top Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-200 dark:border-neutral-800/80 pb-6">
          <div>
            <h1 className="font-serif text-2xl sm:text-3xl md:text-4xl font-bold tracking-tight text-neutral-900 dark:text-white">
              Edit Activity Record
            </h1>
            <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 mt-1">
              Update session details, attendee counts, and external archival documentation links.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-center">
            {slug && (
              <Link
                href={`/activities/${slug}`}
                target="_blank"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0e0e0e] hover:bg-neutral-100 dark:hover:bg-neutral-850 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white transition-all shadow-xs"
              >
                <ExternalLink size={12} />
                <span>Public Page</span>
              </Link>
            )}

            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/50 dark:bg-red-950/20 hover:bg-red-100 dark:hover:bg-red-950/40 text-xs font-medium text-red-600 dark:text-red-400 transition-all shadow-xs cursor-pointer disabled:opacity-50"
            >
              <Trash2 size={13} />
              <span>{deleting ? 'Deleting…' : 'Delete'}</span>
            </button>
          </div>
        </div>

        {/* Success Alert */}
        {feedback && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className={`p-3.5 sm:p-4 rounded-xl border text-xs flex items-center justify-between gap-3 shadow-xs ${
              feedback.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
                : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
            }`}
          >
            <div className="flex items-center gap-2 font-medium">
              <CheckCircle2 size={15} />
              <span>{feedback.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="p-1 opacity-70 hover:opacity-100"
            >
              <X size={14} />
            </button>
          </motion.div>
        )}

        {/* Errors Alert */}
        {errors.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="p-3.5 sm:p-4 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 space-y-1.5 shadow-xs"
          >
            <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-wider">
              <AlertCircle size={14} />
              <span>Please resolve the following:</span>
            </div>
            <ul className="list-disc list-inside text-xs space-y-0.5">
              {errors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          </motion.div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-8">
        {/* Section 1: Basic Information & Logistics (Same as Event) */}
        <div className={cardCls}>
          <div className="flex items-center gap-2 border-b border-neutral-200 dark:border-neutral-800 pb-3">
            <Calendar size={18} className="text-cyan-600 dark:text-cyan-400" />
            <h2 className="font-serif text-lg font-bold text-neutral-900 dark:text-white">
              1. Basic Information &amp; Logistics
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Title */}
            <div className="md:col-span-2 space-y-1">
              <label className={labelCls}>Activity Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Monsoon Poetry & Spoken Word Circle"
                className={inputCls}
              />
            </div>

            {/* Custom Slug */}
            <div className="space-y-1">
              <label className={labelCls}>URL Handle / Slug</label>
              <input
                type="text"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                className={`${inputCls} font-mono text-[11px]`}
              />
              <span className="text-[10px] text-neutral-400 block font-mono">
                /activities/{slug || '...'}
              </span>
            </div>

            {/* Category / Format */}
            <div className="space-y-1">
              <label className={labelCls}>Format / Category *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={inputCls}
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            {/* Date */}
            <div className="space-y-1">
              <label className={labelCls}>Session Date *</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={inputCls}
              />
            </div>

            {/* Time */}
            <div className="space-y-1">
              <label className={labelCls}>Time Window</label>
              <input
                type="text"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                placeholder="e.g. 4:00 PM - 6:30 PM"
                className={inputCls}
              />
            </div>

            {/* Venue */}
            <div className="space-y-1">
              <label className={labelCls}>Venue / Location *</label>
              <div className="relative">
                <input
                  type="text"
                  required
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  placeholder="e.g. Reading Room 2B, Heritage Library"
                  className={`${inputCls} pr-8`}
                />
                <MapPin size={14} className="absolute right-3 top-3 text-neutral-400 pointer-events-none" />
              </div>
            </div>

            {/* Students Participated */}
            <div className="space-y-1">
              <label className={labelCls}>Students Attended / Attendance Count *</label>
              <div className="relative">
                <input
                  type="number"
                  min="0"
                  required
                  value={participantCount}
                  onChange={(e) => setParticipantCount(e.target.value)}
                  placeholder="e.g. 42"
                  className={`${inputCls} pr-8`}
                />
                <Users size={14} className="absolute right-3 top-3 text-neutral-400 pointer-events-none" />
              </div>
            </div>

            {/* Poster Upload (Same as Event) */}
            <div className="md:col-span-2 space-y-2 pt-2 border-t border-neutral-200 dark:border-neutral-800">
              <label className={labelCls}>Session Poster / Photograph</label>
              
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                {posterImage ? (
                  <div className="relative w-32 h-32 rounded-xl overflow-hidden border border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900 shrink-0">
                    <img
                      src={posterImage}
                      alt="Uploaded poster"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setPosterImage('')}
                      className="absolute top-1.5 right-1.5 p-1 bg-black/70 hover:bg-black text-white rounded-full transition cursor-pointer"
                      title="Remove image"
                    >
                      <X size={12} />
                    </button>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center w-full sm:w-64 h-32 border-2 border-dashed border-neutral-300 dark:border-neutral-700 hover:border-neutral-400 dark:hover:border-neutral-500 rounded-xl cursor-pointer bg-neutral-50 dark:bg-neutral-900/50 hover:bg-neutral-100 dark:hover:bg-neutral-900 transition">
                    <div className="flex flex-col items-center justify-center pt-5 pb-6">
                      {uploadingPoster ? (
                        <Loader2 size={24} className="animate-spin text-neutral-400" />
                      ) : (
                        <>
                          <Upload size={20} className="text-neutral-400 mb-1" />
                          <p className="text-xs text-neutral-600 dark:text-neutral-400 font-medium">
                            Upload Poster Image
                          </p>
                          <p className="text-[10px] text-neutral-400">PNG, JPG up to 10MB</p>
                        </>
                      )}
                    </div>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePosterUpload}
                      disabled={uploadingPoster}
                      className="hidden"
                    />
                  </label>
                )}

                <div className="text-xs text-neutral-500 dark:text-neutral-400 space-y-1">
                  <p className="font-semibold text-neutral-700 dark:text-neutral-300">
                    Image Guidelines
                  </p>
                  <p>Displayed as the official dispatch figure alongside the story.</p>
                  <p className="font-mono text-[10px]">Recommended: 1200 × 800px or portrait poster.</p>
                </div>
              </div>
            </div>

            {/* Description Textarea (Same as Event) */}
            <div className="md:col-span-2 space-y-1 pt-2 border-t border-neutral-200 dark:border-neutral-800">
              <label className={labelCls}>Session Dispatch &amp; Full Description *</label>
              <textarea
                required
                rows={6}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Detailed retrospective of the activity, discussion points, participants' contributions, and takeaways..."
                className={`${inputCls} resize-y leading-relaxed font-sans`}
              />
              <span className="text-[10px] text-neutral-400 font-mono block text-right">
                {description.length} characters
              </span>
            </div>
          </div>
        </div>

        {/* Section 2: Archival Records & Attached Files (The 3 Activity Files) */}
        <div className={cardCls}>
          <div className="flex items-center gap-2 border-b border-neutral-200 dark:border-neutral-800 pb-3">
            <FileSpreadsheet size={18} className="text-emerald-600 dark:text-emerald-400" />
            <div>
              <h2 className="font-serif text-lg font-bold text-neutral-900 dark:text-white">
                2. Archival Records &amp; Attached Files
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Direct external links to official Google Drive photo archives, attendance spreadsheets, and Minutes of Meeting (MoM).
              </p>
            </div>
          </div>

          <div className="space-y-4">
            {/* Drive Photos */}
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 mb-1">
                <Camera size={14} className="text-cyan-600 dark:text-cyan-400" />
                <label className={labelCls}>Google Drive Photo Archive Link</label>
              </div>
              <input
                type="url"
                value={photosDriveUrl}
                onChange={(e) => setPhotosDriveUrl(e.target.value)}
                placeholder="https://drive.google.com/drive/folders/..."
                className={`${inputCls} font-mono`}
              />
              <p className="text-[10px] text-neutral-400 font-sans">
                Official Google Drive folder containing full-resolution photographs from this session.
              </p>
            </div>

            {/* Attendance Spreadsheet */}
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 mb-1">
                <FileSpreadsheet size={14} className="text-emerald-600 dark:text-emerald-400" />
                <label className={labelCls}>Attendance Record / Spreadsheet Link</label>
              </div>
              <input
                type="url"
                value={attendanceUrl}
                onChange={(e) => setAttendanceUrl(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/..."
                className={`${inputCls} font-mono`}
              />
              <p className="text-[10px] text-neutral-400 font-sans">
                Google Sheets link with verified student roll numbers, attendance register, and attendee records.
              </p>
            </div>

            {/* Minutes of Meeting (MoM) */}
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 mb-1">
                <FileText size={14} className="text-purple-600 dark:text-purple-400" />
                <label className={labelCls}>Minutes of Meeting (MoM) Document Link</label>
              </div>
              <input
                type="url"
                value={momUrl}
                onChange={(e) => setMomUrl(e.target.value)}
                placeholder="https://docs.google.com/document/d/..."
                className={`${inputCls} font-mono`}
              />
              <p className="text-[10px] text-neutral-400 font-sans">
                Official Google Docs link containing proceedings, discussion minutes, decisions, and club agenda notes.
              </p>
            </div>
          </div>
        </div>

        {/* Action Footer (Same as Event) */}
        <div className="flex items-center justify-between gap-3 border-t border-neutral-200 dark:border-neutral-800/80 pt-6">
          <Link
            href="/admin/activities"
            className="inline-flex items-center justify-center rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0e0e0e] hover:bg-neutral-100 dark:hover:bg-neutral-850 px-5 py-2.5 text-xs font-medium text-neutral-600 dark:text-neutral-400 transition-colors"
          >
            Cancel
          </Link>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 px-6 py-2.5 text-xs font-medium hover:bg-neutral-800 dark:hover:bg-neutral-200 active:scale-[0.98] transition-all disabled:opacity-50 shadow-sm cursor-pointer"
          >
            {saving ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                <span>Saving Changes…</span>
              </>
            ) : (
              <>
                <CheckCircle2 size={14} />
                <span>Save Changes</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
