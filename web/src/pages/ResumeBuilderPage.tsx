import { FormEvent, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  useCreateResume,
  useDeleteResume,
  useImportGithub,
  useImportLinkedin,
  useImportLinkedinPdf,
  useResumeAiImprove,
  useResumes,
  useUpdateResume,
} from '../modules/resumes/useResumes';
import { resumesApi } from '../modules/resumes/resumesApi';
import { ResumePreview } from '../components/resumes/ResumePreview';
import { getErrorMessage } from '../lib/api';
import type {
  Resume,
  ResumeAiAction,
  ResumeContent,
  ResumeEducationLevel,
  ResumeSectionKey,
  ResumeTemplate,
} from '../lib/types';

const TEMPLATES: { value: ResumeTemplate; label: string; desc: string }[] = [
  { value: 'MODERN', label: 'Modern', desc: 'Clean accent bar, ATS-friendly' },
  { value: 'CLASSIC', label: 'Classic', desc: 'Traditional serif, centered header' },
  { value: 'MINIMAL', label: 'Minimal', desc: 'Crisp layout, subtle dividers' },
];

const SECTION_LABELS: Record<ResumeSectionKey, string> = {
  summary: 'Professional Summary',
  experience: 'Work Experience',
  projects: 'Projects',
  education: 'Education',
  skills: 'Skills',
  certifications: 'Certifications',
  achievements: 'Achievements',
  languages: 'Languages',
};

const DEFAULT_ORDER: ResumeSectionKey[] = [
  'summary',
  'experience',
  'projects',
  'education',
  'skills',
  'certifications',
  'achievements',
  'languages',
];

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

function normalizeContent(raw: ResumeContent): ResumeContent {
  return {
    personalInfo: {
      fullName: raw?.personalInfo?.fullName ?? '',
      jobTitle: raw?.personalInfo?.jobTitle ?? '',
      email: raw?.personalInfo?.email ?? '',
      phone: raw?.personalInfo?.phone ?? '',
      address: raw?.personalInfo?.address ?? '',
      linkedin: raw?.personalInfo?.linkedin ?? '',
      github: raw?.personalInfo?.github ?? '',
      website: raw?.personalInfo?.website ?? '',
    },
    summary: raw?.summary ?? '',
    education: Array.isArray(raw?.education) ? raw.education : [],
    skills: Array.isArray(raw?.skills) ? raw.skills : [],
    experience: Array.isArray(raw?.experience) ? raw.experience : [],
    projects: Array.isArray(raw?.projects) ? raw.projects : [],
    certifications: Array.isArray(raw?.certifications) ? raw.certifications : [],
    achievements: Array.isArray(raw?.achievements) ? raw.achievements : [],
    languages: Array.isArray(raw?.languages) ? raw.languages : [],
    sectionOrder:
      Array.isArray(raw?.sectionOrder) && raw.sectionOrder.length > 0
        ? raw.sectionOrder
        : [...DEFAULT_ORDER],
  };
}

export function ResumeBuilderPage() {
  const resumesQ = useResumes();
  const createMut = useCreateResume();
  const updateMut = useUpdateResume();
  const deleteMut = useDeleteResume();
  const aiMut = useResumeAiImprove();
  const linkedinMut = useImportLinkedin();
  const linkedinPdfMut = useImportLinkedinPdf();
  const githubMut = useImportGithub();
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editorClosed, setEditorClosed] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftTemplate, setDraftTemplate] = useState<ResumeTemplate>('MODERN');
  const [draftContent, setDraftContent] = useState<ResumeContent | null>(null);
  const [skillInput, setSkillInput] = useState('');
  const [linkedinText, setLinkedinText] = useState('');
  const [linkedinNotice, setLinkedinNotice] = useState<string | null>(null);
  const [showLinkedinPaste, setShowLinkedinPaste] = useState(false);
  const [githubCount, setGithubCount] = useState<0 | 1 | 2>(2);
  const [dirty, setDirty] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [aiBusyKey, setAiBusyKey] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<'edit' | 'preview'>('edit');
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const resumes = resumesQ.data ?? [];

  useEffect(() => {
    if (!resumes.length) {
      setSelectedId(null);
      setDraftContent(null);
      return;
    }
    if (editorClosed) return;
    if (!selectedId || !resumes.some((r) => r.id === selectedId)) {
      const first = resumes[0];
      setSelectedId(first.id);
      setDraftTitle(first.title);
      setDraftTemplate(first.template);
      setDraftContent(normalizeContent(first.content));
      setDirty(false);
    }
  }, [resumes, selectedId, editorClosed]);

  useEffect(() => {
    if (!banner || banner.type !== 'success') return;
    const t = setTimeout(() => setBanner(null), 4000);
    return () => clearTimeout(t);
  }, [banner]);

  function selectResume(r: Resume) {
    setEditorClosed(false);
    setSelectedId(r.id);
    setDraftTitle(r.title);
    setDraftTemplate(r.template);
    setDraftContent(normalizeContent(r.content));
    setLinkedinNotice(null);
    setDirty(false);
  }

  function handleCloseResume() {
    if (dirty) {
      const ok = window.confirm('You have unsaved changes. Close this resume anyway?');
      if (!ok) return;
    }
    setEditorClosed(true);
    setSelectedId(null);
    setDraftContent(null);
    setLinkedinNotice(null);
    setDirty(false);
  }

  function patchContent(updater: (prev: ResumeContent) => ResumeContent) {
    setDraftContent((prev) => {
      if (!prev) return prev;
      return updater(prev);
    });
    setDirty(true);
  }

  function moveSection(index: number, dir: -1 | 1) {
    patchContent((prev) => {
      const order = [...prev.sectionOrder];
      const nextIdx = index + dir;
      if (nextIdx < 0 || nextIdx >= order.length) return prev;
      const [moved] = order.splice(index, 1);
      order.splice(nextIdx, 0, moved);
      return { ...prev, sectionOrder: order };
    });
  }

  async function handleSave() {
    if (!selectedId || !draftContent) return;
    try {
      await updateMut.mutateAsync({
        id: selectedId,
        input: {
          title: draftTitle.trim() || 'Untitled Resume',
          template: draftTemplate,
          content: draftContent,
        },
      });
      setDirty(false);
      setBanner({ type: 'success', text: 'Resume saved successfully.' });
    } catch (err) {
      setBanner({ type: 'error', text: getErrorMessage(err, 'Failed to save resume.') });
    }
  }

  async function handleDownloadPdf() {
    if (!selectedId || !draftContent) return;
    setDownloadingPdf(true);
    try {
      if (dirty) {
        await updateMut.mutateAsync({
          id: selectedId,
          input: {
            title: draftTitle.trim() || 'Untitled Resume',
            template: draftTemplate,
            content: draftContent,
          },
        });
        setDirty(false);
      }
      await resumesApi.downloadPdf(selectedId, draftTitle || 'resume');
      setBanner({ type: 'success', text: 'PDF downloaded.' });
    } catch (err) {
      setBanner({ type: 'error', text: getErrorMessage(err, 'PDF export failed.') });
    } finally {
      setDownloadingPdf(false);
    }
  }

  async function handleDelete() {
    if (!selectedId) return;
    const ok = window.confirm(`Delete resume "${draftTitle}"?`);
    if (!ok) return;
    try {
      await deleteMut.mutateAsync(selectedId);
      setSelectedId(null);
      setDraftContent(null);
      setBanner({ type: 'success', text: 'Resume deleted.' });
    } catch (err) {
      setBanner({ type: 'error', text: getErrorMessage(err, 'Failed to delete resume.') });
    }
  }

  async function runAi(
    busyKey: string,
    action: ResumeAiAction,
    text: string,
    onResult: (result: string, skills?: string[]) => void,
    context?: string,
  ) {
    if (!selectedId || !draftContent) return;
    setAiBusyKey(busyKey);
    try {
      // Save latest facts first so Edith sees the user's current content
      if (dirty) {
        await updateMut.mutateAsync({
          id: selectedId,
          input: {
            title: draftTitle.trim() || 'Untitled Resume',
            template: draftTemplate,
            content: draftContent,
          },
        });
        setDirty(false);
      }
      const res = await aiMut.mutateAsync({
        id: selectedId,
        action,
        text,
        context,
      });
      onResult(res.result, res.skills);
      setDirty(true);
      setBanner({
        type: 'success',
        text: res.notes || 'Edith updated this section. Remember to save.',
      });
    } catch (err) {
      setBanner({ type: 'error', text: getErrorMessage(err, 'AI improvement failed.') });
    } finally {
      setAiBusyKey(null);
    }
  }

  function addSkill() {
    const val = skillInput.trim();
    if (!val || !draftContent) return;
    if (!draftContent.skills.some((s) => s.toLowerCase() === val.toLowerCase())) {
      patchContent((prev) => ({ ...prev, skills: [...prev.skills, val] }));
    }
    setSkillInput('');
  }

  async function handleImportLinkedin() {
    if (!selectedId || !draftContent) return;
    try {
      if (dirty) {
        await updateMut.mutateAsync({
          id: selectedId,
          input: {
            title: draftTitle.trim() || 'Untitled Resume',
            template: draftTemplate,
            content: draftContent,
          },
        });
        setDirty(false);
      }
      const res = await linkedinMut.mutateAsync({
        id: selectedId,
        linkedinUrl: draftContent.personalInfo.linkedin,
        profileText: linkedinText.trim(),
      });
      if (res.requiresPaste) {
        setShowLinkedinPaste(true);
        setLinkedinNotice(res.message);
      } else {
        setDraftContent(normalizeContent(res.resume.content));
        setLinkedinText('');
        setLinkedinNotice(null);
        setShowLinkedinPaste(false);
        setBanner({ type: 'success', text: res.message });
      }
    } catch (err) {
      const msg = getErrorMessage(err, 'LinkedIn import failed.');
      setLinkedinNotice(msg);
      setBanner({ type: 'error', text: msg });
    }
  }

  async function handleLinkedinPdfUpload(file: File | undefined) {
    if (!file || !selectedId || !draftContent) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setLinkedinNotice('Please select a valid PDF file exported from LinkedIn.');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setLinkedinNotice('PDF file is too large (max 6 MB).');
      return;
    }

    try {
      if (dirty) {
        await updateMut.mutateAsync({
          id: selectedId,
          input: {
            title: draftTitle.trim() || 'Untitled Resume',
            template: draftTemplate,
            content: draftContent,
          },
        });
        setDirty(false);
      }
      const pdfBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read PDF file.'));
        reader.readAsDataURL(file);
      });
      const res = await linkedinPdfMut.mutateAsync({
        id: selectedId,
        pdfBase64,
        filename: file.name,
      });
      setDraftContent(normalizeContent(res.resume.content));
      setLinkedinNotice(null);
      setShowLinkedinPaste(false);
      setBanner({ type: 'success', text: res.message });
    } catch (err) {
      const msg = getErrorMessage(err, 'Could not read LinkedIn PDF.');
      setLinkedinNotice(msg);
      setBanner({ type: 'error', text: msg });
    } finally {
      if (pdfInputRef.current) pdfInputRef.current.value = '';
    }
  }

  async function handleImportGithub() {
    if (!selectedId || !draftContent) return;
    if (githubCount === 0) {
      setBanner({ type: 'success', text: 'GitHub auto-import skipped (None selected).' });
      return;
    }
    try {
      if (dirty) {
        await updateMut.mutateAsync({
          id: selectedId,
          input: {
            title: draftTitle.trim() || 'Untitled Resume',
            template: draftTemplate,
            content: draftContent,
          },
        });
        setDirty(false);
      }
      const res = await githubMut.mutateAsync({
        id: selectedId,
        githubUrlOrUsername: draftContent.personalInfo.github,
        count: githubCount,
      });
      setDraftContent(normalizeContent(res.resume.content));
      setBanner({ type: 'success', text: res.message });
    } catch (err) {
      setBanner({
        type: 'error',
        text: getErrorMessage(err, 'GitHub project import failed.'),
      });
    }
  }

  function addEducationPreset(level: ResumeEducationLevel) {
    patchContent((p) => ({
      ...p,
      education: [
        ...p.education,
        {
          id: uid(),
          level,
          degree:
            level === 'HSC'
              ? 'Higher Secondary Certificate (HSC)'
              : level === 'SSC'
                ? 'Secondary School Certificate (SSC)'
                : '',
          institution: '',
          cgpa: '',
          board: '',
          location: '',
          startDate: '',
          endDate: '',
          details: '',
        },
      ],
    }));
  }

  return (
    <div className="space-y-5">
      {/* ───── Header ───── */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Resume Builder
          </h1>
          <p className="text-sm text-slate-600 dark:text-gray-400 mt-1">
            Build, refine with Edith AI, preview live, and export ATS-friendly PDFs.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-purple-900/25 hover:from-purple-500 hover:to-fuchsia-500 transition shrink-0"
        >
          <span className="text-base leading-none">+</span> Create New Resume
        </button>
      </header>

      {/* ───── Banner ───── */}
      <AnimatePresence>
        {banner && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className={[
              'rounded-xl border px-4 py-3 text-sm font-medium flex items-start justify-between gap-3',
              banner.type === 'success'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-200',
            ].join(' ')}
          >
            <span>{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              aria-label="Dismiss notification"
              className="shrink-0 font-bold opacity-70 hover:opacity-100"
            >
              ×
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ───── Saved Resumes Bar ───── */}
      {resumes.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {resumes.map((r) => {
            const active = r.id === selectedId;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => selectResume(r)}
                className={[
                  'shrink-0 rounded-xl border px-3.5 py-2 text-xs font-bold transition',
                  active
                    ? 'border-purple-500 bg-purple-600/15 text-purple-800 dark:text-purple-200'
                    : 'border-purple-200/80 dark:border-white/10 bg-white/80 dark:bg-white/[0.03] text-slate-700 dark:text-gray-300 hover:border-purple-400/50',
                ].join(' ')}
              >
                {r.title}
                <span className="ml-1.5 text-[10px] opacity-70">({r.template})</span>
              </button>
            );
          })}
        </div>
      )}

      {/* ───── Loading / Empty ───── */}
      {resumesQ.isLoading ? (
        <div className="h-96 rounded-2xl border border-purple-200/70 dark:border-white/10 bg-white/60 dark:bg-white/5 animate-pulse" />
      ) : resumes.length === 0 ? (
        <div className="rounded-2xl border border-purple-200/80 dark:border-purple-500/20 bg-gradient-to-br from-white/95 via-indigo-50/70 to-purple-50/60 dark:from-[#160e2e]/90 dark:via-[#100824]/85 dark:to-[#0c061a]/95 p-10 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white text-2xl shadow-lg">
            ▤
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            No saved resumes yet
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-600 dark:text-gray-400">
            Create your first ATS-friendly resume. You can automatically pull your
            existing profile details without inventing any missing info.
          </p>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg"
          >
            Create New Resume
          </button>
        </div>
      ) : !draftContent ? (
        <div className="rounded-2xl border border-purple-200/80 dark:border-purple-500/20 bg-gradient-to-br from-white/95 via-indigo-50/70 to-purple-50/60 dark:from-[#160e2e]/90 dark:via-[#100824]/85 dark:to-[#0c061a]/95 p-8 text-center shadow-sm">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Select a saved resume to edit
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-600 dark:text-gray-400">
            Choose any resume from the list above, or create a brand new one.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            {resumes.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => selectResume(r)}
                className="rounded-xl border border-purple-300 dark:border-purple-500/30 bg-white dark:bg-white/5 px-4 py-2 text-xs font-bold text-purple-800 dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-white/10 transition"
              >
                Open {r.title}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          {/* ───── Toolbar: Title, Templates, Save, PDF, Delete ───── */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-2xl border border-purple-200/80 dark:border-white/10 bg-white/90 dark:bg-[#140b2a]/85 p-3.5 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 min-w-0">
              <input
                type="text"
                value={draftTitle}
                onChange={(e) => {
                  setDraftTitle(e.target.value);
                  setDirty(true);
                }}
                aria-label="Resume title"
                className="w-full sm:w-56 rounded-xl border border-purple-200 dark:border-white/15 bg-slate-50 dark:bg-white/5 px-3 py-1.5 text-sm font-bold text-slate-900 dark:text-white outline-none focus:border-purple-500"
              />
              <div className="flex items-center gap-1.5">
                {TEMPLATES.map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    title={t.desc}
                    onClick={() => {
                      setDraftTemplate(t.value);
                      setDirty(true);
                    }}
                    className={[
                      'rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition',
                      draftTemplate === t.value
                        ? 'border-purple-500 bg-purple-600 text-white'
                        : 'border-purple-200 dark:border-white/10 text-slate-700 dark:text-gray-300 hover:bg-purple-50 dark:hover:bg-white/5',
                    ].join(' ')}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleSave}
                disabled={updateMut.isPending}
                className="rounded-xl border border-purple-300 dark:border-purple-500/40 bg-purple-50 dark:bg-purple-500/15 px-3.5 py-1.5 text-xs font-bold text-purple-800 dark:text-purple-200 hover:bg-purple-100 disabled:opacity-50"
              >
                {updateMut.isPending ? 'Saving...' : dirty ? 'Save Changes *' : 'Saved'}
              </button>
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={downloadingPdf}
                className="rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 px-3.5 py-1.5 text-xs font-bold text-white shadow hover:from-purple-500 hover:to-fuchsia-500 disabled:opacity-50"
              >
                {downloadingPdf ? 'Exporting...' : 'Download PDF'}
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleteMut.isPending}
                className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
              >
                Delete
              </button>
              <button
                type="button"
                onClick={handleCloseResume}
                className="rounded-xl border border-slate-300 dark:border-white/20 bg-white/80 dark:bg-white/5 px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-white/10 transition"
              >
                Close
              </button>
            </div>
          </div>

          {/* Mobile Edit / Preview Switch */}
          <div className="flex xl:hidden gap-2">
            <button
              type="button"
              onClick={() => setMobileTab('edit')}
              className={[
                'flex-1 rounded-xl py-2 text-xs font-bold border',
                mobileTab === 'edit'
                  ? 'border-purple-500 bg-purple-600 text-white'
                  : 'border-purple-200 dark:border-white/10 text-slate-700 dark:text-gray-300',
              ].join(' ')}
            >
              Editor
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('preview')}
              className={[
                'flex-1 rounded-xl py-2 text-xs font-bold border',
                mobileTab === 'preview'
                  ? 'border-purple-500 bg-purple-600 text-white'
                  : 'border-purple-200 dark:border-white/10 text-slate-700 dark:text-gray-300',
              ].join(' ')}
            >
              Live Preview
            </button>
          </div>

          {/* ───── Split Editor + Live Preview ───── */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* Editor Column */}
            <div
              className={[
                'xl:col-span-6 space-y-4',
                mobileTab === 'preview' ? 'hidden xl:block' : '',
              ].join(' ')}
            >
              {/* 1. Personal Information */}
              <SectionCard title="1. Personal Information">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <InputField
                    label="Full Name"
                    value={draftContent.personalInfo.fullName}
                    onChange={(v) =>
                      patchContent((p) => ({
                        ...p,
                        personalInfo: { ...p.personalInfo, fullName: v },
                      }))
                    }
                  />
                  <InputField
                    label="Target Job Title"
                    value={draftContent.personalInfo.jobTitle}
                    onChange={(v) =>
                      patchContent((p) => ({
                        ...p,
                        personalInfo: { ...p.personalInfo, jobTitle: v },
                      }))
                    }
                  />
                  <InputField
                    label="Email"
                    value={draftContent.personalInfo.email}
                    onChange={(v) =>
                      patchContent((p) => ({
                        ...p,
                        personalInfo: { ...p.personalInfo, email: v },
                      }))
                    }
                  />
                  <InputField
                    label="Phone / WhatsApp"
                    value={draftContent.personalInfo.phone}
                    onChange={(v) =>
                      patchContent((p) => ({
                        ...p,
                        personalInfo: { ...p.personalInfo, phone: v },
                      }))
                    }
                  />
                  <InputField
                    label="Address"
                    value={draftContent.personalInfo.address}
                    onChange={(v) =>
                      patchContent((p) => ({
                        ...p,
                        personalInfo: { ...p.personalInfo, address: v },
                      }))
                    }
                  />
                  <InputField
                    label="LinkedIn (optional)"
                    value={draftContent.personalInfo.linkedin}
                    onChange={(v) =>
                      patchContent((p) => ({
                        ...p,
                        personalInfo: { ...p.personalInfo, linkedin: v },
                      }))
                    }
                  />
                  <InputField
                    label="GitHub (optional)"
                    value={draftContent.personalInfo.github}
                    onChange={(v) =>
                      patchContent((p) => ({
                        ...p,
                        personalInfo: { ...p.personalInfo, github: v },
                      }))
                    }
                  />
                  <InputField
                    label="Portfolio website (optional)"
                    value={draftContent.personalInfo.website}
                    onChange={(v) =>
                      patchContent((p) => ({
                        ...p,
                        personalInfo: { ...p.personalInfo, website: v },
                      }))
                    }
                  />
                </div>

                {/* LinkedIn AI Auto-Import — PDF Upload (zero copy-paste) + URL import */}
                <div className="mt-3 rounded-xl border border-indigo-200/80 dark:border-indigo-500/25 bg-indigo-50/50 dark:bg-indigo-500/10 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-bold text-indigo-900 dark:text-indigo-200">
                        Auto-fill from LinkedIn (Recommended: Upload LinkedIn PDF)
                      </div>
                      <div className="text-[10px] text-indigo-700/80 dark:text-indigo-300/80">
                        LinkedIn → More / Resources → Save to PDF, then upload here. No copy-paste needed!
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        ref={pdfInputRef}
                        type="file"
                        accept="application/pdf,.pdf"
                        className="hidden"
                        onChange={(e) => handleLinkedinPdfUpload(e.target.files?.[0])}
                      />
                      <button
                        type="button"
                        onClick={() => pdfInputRef.current?.click()}
                        disabled={linkedinPdfMut.isPending}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-purple-600 px-3 py-1.5 text-[11px] font-bold text-white shadow hover:from-indigo-500 hover:to-purple-500 disabled:opacity-50"
                      >
                        {linkedinPdfMut.isPending ? (
                          <>
                            <span className="h-3 w-3 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                            Reading PDF...
                          </>
                        ) : (
                          'Upload LinkedIn PDF'
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={handleImportLinkedin}
                        disabled={
                          linkedinMut.isPending ||
                          (!draftContent.personalInfo.linkedin.trim() && !linkedinText.trim())
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 dark:border-indigo-400/40 bg-white/80 dark:bg-white/5 px-2.5 py-1.5 text-[11px] font-bold text-indigo-700 dark:text-indigo-200 hover:bg-indigo-100/70 disabled:opacity-50"
                      >
                        {linkedinMut.isPending ? 'Checking...' : '✦ Try URL'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowLinkedinPaste((v) => !v)}
                        className="rounded-lg border border-indigo-200 dark:border-indigo-400/25 px-2 py-1.5 text-[10px] font-bold text-indigo-600 dark:text-indigo-300"
                      >
                        {showLinkedinPaste ? 'Hide Text Box' : 'Paste Text'}
                      </button>
                    </div>
                  </div>
                  {linkedinNotice && (
                    <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-2 text-[11px] font-medium text-amber-900 dark:text-amber-200 flex items-start justify-between gap-2">
                      <span>{linkedinNotice}</span>
                      <button
                        type="button"
                        onClick={() => setLinkedinNotice(null)}
                        className="shrink-0 font-bold opacity-70 hover:opacity-100"
                      >
                        ×
                      </button>
                    </div>
                  )}
                  {showLinkedinPaste && (
                    <textarea
                      rows={4}
                      value={linkedinText}
                      onChange={(e) => setLinkedinText(e.target.value)}
                      placeholder="Only needed if LinkedIn blocks automatic fetching: paste your Headline, About, Posts, Skills, Experience, or Certifications text (NOT the URL)..."
                      className="w-full rounded-lg border border-indigo-200 dark:border-white/15 bg-white dark:bg-[#140b2a] px-2.5 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-indigo-500 resize-y"
                    />
                  )}
                </div>
              </SectionCard>

              {/* Reorderable Sections */}
              {draftContent.sectionOrder.map((key, idx) => {
                const moveControls = (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveSection(idx, -1)}
                      title="Move section up"
                      className="rounded border border-purple-200 dark:border-white/10 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:text-gray-300 disabled:opacity-30"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={idx === draftContent.sectionOrder.length - 1}
                      onClick={() => moveSection(idx, 1)}
                      title="Move section down"
                      className="rounded border border-purple-200 dark:border-white/10 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:text-gray-300 disabled:opacity-30"
                    >
                      ↓
                    </button>
                  </div>
                );

                if (key === 'summary') {
                  return (
                    <SectionCard
                      key={key}
                      title={SECTION_LABELS.summary}
                      actions={moveControls}
                    >
                      <textarea
                        rows={4}
                        value={draftContent.summary}
                        onChange={(e) =>
                          patchContent((p) => ({ ...p, summary: e.target.value }))
                        }
                        placeholder="Write a concise professional summary or let Edith generate one from your factual resume details..."
                        className="w-full rounded-xl border border-purple-200 dark:border-white/15 bg-slate-50 dark:bg-white/5 px-3 py-2 text-sm text-slate-900 dark:text-white outline-none focus:border-purple-500 resize-y"
                      />
                      <div className="mt-2 flex flex-wrap gap-2">
                        <AiButton
                          label="Generate Summary"
                          busy={aiBusyKey === 'gen-summary'}
                          onClick={() =>
                            runAi('gen-summary', 'generate_summary', draftContent.summary, (res) =>
                              patchContent((p) => ({ ...p, summary: res })),
                            )
                          }
                        />
                        <AiButton
                          label="Improve Description"
                          busy={aiBusyKey === 'imp-summary'}
                          disabled={!draftContent.summary.trim()}
                          onClick={() =>
                            runAi('imp-summary', 'improve_description', draftContent.summary, (res) =>
                              patchContent((p) => ({ ...p, summary: res })),
                            )
                          }
                        />
                        <AiButton
                          label="Check Grammar"
                          busy={aiBusyKey === 'gram-summary'}
                          disabled={!draftContent.summary.trim()}
                          onClick={() =>
                            runAi('gram-summary', 'check_grammar', draftContent.summary, (res) =>
                              patchContent((p) => ({ ...p, summary: res })),
                            )
                          }
                        />
                      </div>
                    </SectionCard>
                  );
                }

                if (key === 'education') {
                  return (
                    <SectionCard
                      key={key}
                      title={SECTION_LABELS.education}
                      actions={moveControls}
                    >
                      <div className="space-y-3">
                        {draftContent.education.map((item, i) => (
                          <div
                            key={item.id}
                            className="rounded-xl border border-purple-100 dark:border-white/10 p-3 space-y-2 bg-purple-50/30 dark:bg-white/[0.02]"
                          >
                            <div className="flex justify-between items-center gap-2">
                              <div className="flex items-center gap-2">
                                <span className="text-[11px] font-bold text-purple-600 dark:text-purple-300">
                                  Education #{i + 1}
                                </span>
                                <select
                                  value={item.level || 'UNIVERSITY'}
                                  onChange={(e) =>
                                    patchContent((p) => ({
                                      ...p,
                                      education: p.education.map((x) =>
                                        x.id === item.id
                                          ? { ...x, level: e.target.value as ResumeEducationLevel }
                                          : x,
                                      ),
                                    }))
                                  }
                                  className="rounded border border-purple-200 dark:border-white/15 bg-white dark:bg-[#140b2a] px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:text-gray-200"
                                >
                                  <option value="UNIVERSITY">University</option>
                                  <option value="HSC">HSC</option>
                                  <option value="SSC">SSC</option>
                                  <option value="OTHER">Other</option>
                                </select>
                              </div>
                              <RemoveBtn
                                onClick={() =>
                                  patchContent((p) => ({
                                    ...p,
                                    education: p.education.filter((x) => x.id !== item.id),
                                  }))
                                }
                              />
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <InputField
                                label="Degree / Course / Group"
                                value={item.degree}
                                onChange={(v) =>
                                  patchContent((p) => ({
                                    ...p,
                                    education: p.education.map((x) =>
                                      x.id === item.id ? { ...x, degree: v } : x,
                                    ),
                                  }))
                                }
                              />
                              <InputField
                                label="University / College / School"
                                value={item.institution}
                                onChange={(v) =>
                                  patchContent((p) => ({
                                    ...p,
                                    education: p.education.map((x) =>
                                      x.id === item.id ? { ...x, institution: v } : x,
                                    ),
                                  }))
                                }
                              />
                              <InputField
                                label="CGPA / GPA"
                                value={item.cgpa || ''}
                                onChange={(v) =>
                                  patchContent((p) => ({
                                    ...p,
                                    education: p.education.map((x) =>
                                      x.id === item.id ? { ...x, cgpa: v } : x,
                                    ),
                                  }))
                                }
                              />
                              <InputField
                                label="Board / Department (optional)"
                                value={item.board || ''}
                                onChange={(v) =>
                                  patchContent((p) => ({
                                    ...p,
                                    education: p.education.map((x) =>
                                      x.id === item.id ? { ...x, board: v } : x,
                                    ),
                                  }))
                                }
                              />
                              <InputField
                                label="Start Year (optional)"
                                value={item.startDate}
                                onChange={(v) =>
                                  patchContent((p) => ({
                                    ...p,
                                    education: p.education.map((x) =>
                                      x.id === item.id ? { ...x, startDate: v } : x,
                                    ),
                                  }))
                                }
                              />
                              <InputField
                                label="Passing Year / Expected"
                                value={item.endDate}
                                onChange={(v) =>
                                  patchContent((p) => ({
                                    ...p,
                                    education: p.education.map((x) =>
                                      x.id === item.id ? { ...x, endDate: v } : x,
                                    ),
                                  }))
                                }
                              />
                            </div>
                            <InputField
                              label="Additional Details (optional)"
                              value={item.details}
                              onChange={(v) =>
                                patchContent((p) => ({
                                  ...p,
                                  education: p.education.map((x) =>
                                    x.id === item.id ? { ...x, details: v } : x,
                                  ),
                                }))
                              }
                            />
                          </div>
                        ))}
                        <div className="grid grid-cols-3 gap-2">
                          <AddRowBtn
                            label="+ University"
                            onClick={() => addEducationPreset('UNIVERSITY')}
                          />
                          <AddRowBtn
                            label="+ HSC"
                            onClick={() => addEducationPreset('HSC')}
                          />
                          <AddRowBtn
                            label="+ SSC"
                            onClick={() => addEducationPreset('SSC')}
                          />
                        </div>
                      </div>
                    </SectionCard>
                  );
                }

                if (key === 'skills') {
                  return (
                    <SectionCard
                      key={key}
                      title={SECTION_LABELS.skills}
                      actions={moveControls}
                    >
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={skillInput}
                          onChange={(e) => setSkillInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              addSkill();
                            }
                          }}
                          placeholder="Add a skill (press Enter)..."
                          className="flex-1 rounded-xl border border-purple-200 dark:border-white/15 bg-slate-50 dark:bg-white/5 px-3 py-2 text-sm text-slate-900 dark:text-white outline-none focus:border-purple-500"
                        />
                        <button
                          type="button"
                          onClick={addSkill}
                          className="rounded-xl bg-purple-600 px-3.5 py-2 text-xs font-bold text-white"
                        >
                          Add
                        </button>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {draftContent.skills.map((skill, i) => (
                          <span
                            key={`${skill}-${i}`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-purple-200 dark:border-purple-500/30 bg-purple-50 dark:bg-purple-500/10 px-2.5 py-1 text-xs font-semibold text-purple-800 dark:text-purple-200"
                          >
                            {skill}
                            <button
                              type="button"
                              onClick={() =>
                                patchContent((p) => ({
                                  ...p,
                                  skills: p.skills.filter((_, idx2) => idx2 !== i),
                                }))
                              }
                              className="text-purple-500 hover:text-rose-500"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                      <div className="mt-3">
                        <AiButton
                          label="Improve Skill Presentation"
                          busy={aiBusyKey === 'imp-skills'}
                          disabled={draftContent.skills.length === 0}
                          onClick={() =>
                            runAi(
                              'imp-skills',
                              'improve_skills',
                              draftContent.skills.join(', '),
                              (_res, skills) => {
                                if (skills && skills.length > 0) {
                                  patchContent((p) => ({ ...p, skills }));
                                }
                              },
                            )
                          }
                        />
                      </div>
                    </SectionCard>
                  );
                }

                if (key === 'experience') {
                  return (
                    <SectionCard
                      key={key}
                      title={SECTION_LABELS.experience}
                      actions={moveControls}
                    >
                      <div className="space-y-3">
                        {draftContent.experience.map((item, i) => (
                          <div
                            key={item.id}
                            className="rounded-xl border border-purple-100 dark:border-white/10 p-3 space-y-2 bg-purple-50/30 dark:bg-white/[0.02]"
                          >
                            <div className="flex justify-between items-center">
                              <span className="text-[11px] font-bold text-purple-600 dark:text-purple-300">
                                Experience #{i + 1}
                              </span>
                              <RemoveBtn
                                onClick={() =>
                                  patchContent((p) => ({
                                    ...p,
                                    experience: p.experience.filter((x) => x.id !== item.id),
                                  }))
                                }
                              />
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <InputField
                                label="Role / Title"
                                value={item.role}
                                onChange={(v) =>
                                  patchContent((p) => ({
                                    ...p,
                                    experience: p.experience.map((x) =>
                                      x.id === item.id ? { ...x, role: v } : x,
                                    ),
                                  }))
                                }
                              />
                              <InputField
                                label="Company"
                                value={item.company}
                                onChange={(v) =>
                                  patchContent((p) => ({
                                    ...p,
                                    experience: p.experience.map((x) =>
                                      x.id === item.id ? { ...x, company: v } : x,
                                    ),
                                  }))
                                }
                              />
                              <InputField
                                label="Start Date"
                                value={item.startDate}
                                onChange={(v) =>
                                  patchContent((p) => ({
                                    ...p,
                                    experience: p.experience.map((x) =>
                                      x.id === item.id ? { ...x, startDate: v } : x,
                                    ),
                                  }))
                                }
                              />
                              <InputField
                                label="End Date"
                                value={item.endDate}
                                onChange={(v) =>
                                  patchContent((p) => ({
                                    ...p,
                                    experience: p.experience.map((x) =>
                                      x.id === item.id ? { ...x, endDate: v } : x,
                                    ),
                                  }))
                                }
                              />
                            </div>
                            <textarea
                              rows={3}
                              value={item.description}
                              onChange={(e) =>
                                patchContent((p) => ({
                                  ...p,
                                  experience: p.experience.map((x) =>
                                    x.id === item.id ? { ...x, description: e.target.value } : x,
                                  ),
                                }))
                              }
                              placeholder="Describe your responsibilities and achievements..."
                              className="w-full rounded-xl border border-purple-200 dark:border-white/15 bg-white dark:bg-white/5 px-3 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-purple-500 resize-y"
                            />
                            <div className="flex flex-wrap gap-2">
                              <AiButton
                                label="Rewrite Experience"
                                busy={aiBusyKey === `exp-${item.id}`}
                                disabled={!item.description.trim()}
                                onClick={() =>
                                  runAi(
                                    `exp-${item.id}`,
                                    'rewrite_experience',
                                    item.description,
                                    (res) =>
                                      patchContent((p) => ({
                                        ...p,
                                        experience: p.experience.map((x) =>
                                          x.id === item.id ? { ...x, description: res } : x,
                                        ),
                                      })),
                                    `Role: ${item.role} at ${item.company}`,
                                  )
                                }
                              />
                              <AiButton
                                label="Check Grammar"
                                busy={aiBusyKey === `exp-g-${item.id}`}
                                disabled={!item.description.trim()}
                                onClick={() =>
                                  runAi(
                                    `exp-g-${item.id}`,
                                    'check_grammar',
                                    item.description,
                                    (res) =>
                                      patchContent((p) => ({
                                        ...p,
                                        experience: p.experience.map((x) =>
                                          x.id === item.id ? { ...x, description: res } : x,
                                        ),
                                      })),
                                  )
                                }
                              />
                            </div>
                          </div>
                        ))}
                        <AddRowBtn
                          label="+ Add Work Experience"
                          onClick={() =>
                            patchContent((p) => ({
                              ...p,
                              experience: [
                                ...p.experience,
                                {
                                  id: uid(),
                                  role: '',
                                  company: '',
                                  location: '',
                                  startDate: '',
                                  endDate: '',
                                  description: '',
                                },
                              ],
                            }))
                          }
                        />
                      </div>
                    </SectionCard>
                  );
                }

                if (key === 'projects') {
                  return (
                    <SectionCard
                      key={key}
                      title={SECTION_LABELS.projects}
                      actions={moveControls}
                    >
                      <div className="space-y-3">
                        {/* GitHub Auto-Add Most-Committed Projects */}
                        <div className="rounded-xl border border-purple-200/80 dark:border-purple-500/25 bg-purple-50/50 dark:bg-purple-500/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="text-[11px] font-bold text-purple-800 dark:text-purple-200">
                            Auto-add top committed GitHub projects (AI descriptions):
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <select
                              value={githubCount}
                              onChange={(e) =>
                                setGithubCount(Number(e.target.value) as 0 | 1 | 2)
                              }
                              className="rounded-lg border border-purple-200 dark:border-white/15 bg-white dark:bg-[#140b2a] px-2 py-1 text-[11px] font-bold text-slate-800 dark:text-gray-200"
                            >
                              <option value={2}>Top 2</option>
                              <option value={1}>Top 1</option>
                              <option value={0}>None</option>
                            </select>
                            <button
                              type="button"
                              onClick={handleImportGithub}
                              disabled={githubMut.isPending}
                              className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-purple-600 to-fuchsia-600 px-2.5 py-1 text-[11px] font-bold text-white hover:from-purple-500 hover:to-fuchsia-500 disabled:opacity-50"
                            >
                              {githubMut.isPending ? 'Importing...' : '✦ Auto-Add from GitHub'}
                            </button>
                          </div>
                        </div>

                        {draftContent.projects.map((item, i) => (
                          <div
                            key={item.id}
                            className="rounded-xl border border-purple-100 dark:border-white/10 p-3 space-y-2 bg-purple-50/30 dark:bg-white/[0.02]"
                          >
                            <div className="flex justify-between items-center">
                              <span className="text-[11px] font-bold text-purple-600 dark:text-purple-300">
                                Project #{i + 1}
                              </span>
                              <RemoveBtn
                                onClick={() =>
                                  patchContent((p) => ({
                                    ...p,
                                    projects: p.projects.filter((x) => x.id !== item.id),
                                  }))
                                }
                              />
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <InputField
                                label="Project Name"
                                value={item.name}
                                onChange={(v) =>
                                  patchContent((p) => ({
                                    ...p,
                                    projects: p.projects.map((x) =>
                                      x.id === item.id ? { ...x, name: v } : x,
                                    ),
                                  }))
                                }
                              />
                              <InputField
                                label="Technologies"
                                value={item.technologies}
                                onChange={(v) =>
                                  patchContent((p) => ({
                                    ...p,
                                    projects: p.projects.map((x) =>
                                      x.id === item.id ? { ...x, technologies: v } : x,
                                    ),
                                  }))
                                }
                              />
                            </div>
                            <InputField
                              label="Link (optional)"
                              value={item.link}
                              onChange={(v) =>
                                patchContent((p) => ({
                                  ...p,
                                  projects: p.projects.map((x) =>
                                    x.id === item.id ? { ...x, link: v } : x,
                                  ),
                                }))
                              }
                            />
                            <textarea
                              rows={3}
                              value={item.description}
                              onChange={(e) =>
                                patchContent((p) => ({
                                  ...p,
                                  projects: p.projects.map((x) =>
                                    x.id === item.id ? { ...x, description: e.target.value } : x,
                                  ),
                                }))
                              }
                              placeholder="Describe what you built and the outcome..."
                              className="w-full rounded-xl border border-purple-200 dark:border-white/15 bg-white dark:bg-white/5 px-3 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-purple-500 resize-y"
                            />
                            <AiButton
                              label="Improve Project Description"
                              busy={aiBusyKey === `proj-${item.id}`}
                              disabled={!item.description.trim()}
                              onClick={() =>
                                runAi(
                                  `proj-${item.id}`,
                                  'improve_project',
                                  item.description,
                                  (res) =>
                                    patchContent((p) => ({
                                      ...p,
                                      projects: p.projects.map((x) =>
                                        x.id === item.id ? { ...x, description: res } : x,
                                      ),
                                    })),
                                  `Project: ${item.name} (${item.technologies})`,
                                )
                              }
                            />
                          </div>
                        ))}
                        <AddRowBtn
                          label="+ Add Project"
                          onClick={() =>
                            patchContent((p) => ({
                              ...p,
                              projects: [
                                ...p.projects,
                                {
                                  id: uid(),
                                  name: '',
                                  technologies: '',
                                  link: '',
                                  description: '',
                                },
                              ],
                            }))
                          }
                        />
                      </div>
                    </SectionCard>
                  );
                }

                if (key === 'certifications') {
                  return (
                    <SectionCard
                      key={key}
                      title={SECTION_LABELS.certifications}
                      actions={moveControls}
                    >
                      <div className="space-y-2.5">
                        {draftContent.certifications.map((c) => (
                          <div key={c.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                            <input
                              placeholder="Certification Name"
                              value={c.name}
                              onChange={(e) =>
                                patchContent((p) => ({
                                  ...p,
                                  certifications: p.certifications.map((x) =>
                                    x.id === c.id ? { ...x, name: e.target.value } : x,
                                  ),
                                }))
                              }
                              className="sm:col-span-5 rounded-lg border border-purple-200 dark:border-white/15 bg-slate-50 dark:bg-white/5 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                            />
                            <input
                              placeholder="Issuer"
                              value={c.issuer}
                              onChange={(e) =>
                                patchContent((p) => ({
                                  ...p,
                                  certifications: p.certifications.map((x) =>
                                    x.id === c.id ? { ...x, issuer: e.target.value } : x,
                                  ),
                                }))
                              }
                              className="sm:col-span-4 rounded-lg border border-purple-200 dark:border-white/15 bg-slate-50 dark:bg-white/5 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                            />
                            <input
                              placeholder="Year"
                              value={c.date}
                              onChange={(e) =>
                                patchContent((p) => ({
                                  ...p,
                                  certifications: p.certifications.map((x) =>
                                    x.id === c.id ? { ...x, date: e.target.value } : x,
                                  ),
                                }))
                              }
                              className="sm:col-span-2 rounded-lg border border-purple-200 dark:border-white/15 bg-slate-50 dark:bg-white/5 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                            />
                            <div className="sm:col-span-1 text-right">
                              <RemoveBtn
                                onClick={() =>
                                  patchContent((p) => ({
                                    ...p,
                                    certifications: p.certifications.filter((x) => x.id !== c.id),
                                  }))
                                }
                              />
                            </div>
                          </div>
                        ))}
                        <AddRowBtn
                          label="+ Add Certification"
                          onClick={() =>
                            patchContent((p) => ({
                              ...p,
                              certifications: [
                                ...p.certifications,
                                { id: uid(), name: '', issuer: '', date: '' },
                              ],
                            }))
                          }
                        />
                      </div>
                    </SectionCard>
                  );
                }

                if (key === 'achievements') {
                  return (
                    <SectionCard
                      key={key}
                      title={SECTION_LABELS.achievements}
                      actions={moveControls}
                    >
                      <div className="space-y-2.5">
                        {draftContent.achievements.map((a) => (
                          <div key={a.id} className="space-y-1.5 rounded-xl border border-purple-100 dark:border-white/10 p-2.5">
                            <div className="flex justify-between gap-2">
                              <input
                                placeholder="Achievement title"
                                value={a.title}
                                onChange={(e) =>
                                  patchContent((p) => ({
                                    ...p,
                                    achievements: p.achievements.map((x) =>
                                      x.id === a.id ? { ...x, title: e.target.value } : x,
                                    ),
                                  }))
                                }
                                className="flex-1 rounded-lg border border-purple-200 dark:border-white/15 bg-slate-50 dark:bg-white/5 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                              />
                              <RemoveBtn
                                onClick={() =>
                                  patchContent((p) => ({
                                    ...p,
                                    achievements: p.achievements.filter((x) => x.id !== a.id),
                                  }))
                                }
                              />
                            </div>
                            <input
                              placeholder="Short description (optional)"
                              value={a.description}
                              onChange={(e) =>
                                patchContent((p) => ({
                                  ...p,
                                  achievements: p.achievements.map((x) =>
                                    x.id === a.id ? { ...x, description: e.target.value } : x,
                                  ),
                                }))
                              }
                              className="w-full rounded-lg border border-purple-200 dark:border-white/15 bg-slate-50 dark:bg-white/5 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                            />
                          </div>
                        ))}
                        <AddRowBtn
                          label="+ Add Achievement"
                          onClick={() =>
                            patchContent((p) => ({
                              ...p,
                              achievements: [
                                ...p.achievements,
                                { id: uid(), title: '', description: '' },
                              ],
                            }))
                          }
                        />
                      </div>
                    </SectionCard>
                  );
                }

                if (key === 'languages') {
                  return (
                    <SectionCard
                      key={key}
                      title={SECTION_LABELS.languages}
                      actions={moveControls}
                    >
                      <div className="space-y-2">
                        {draftContent.languages.map((l) => (
                          <div key={l.id} className="flex gap-2 items-center">
                            <input
                              placeholder="Language (e.g. English)"
                              value={l.name}
                              onChange={(e) =>
                                patchContent((p) => ({
                                  ...p,
                                  languages: p.languages.map((x) =>
                                    x.id === l.id ? { ...x, name: e.target.value } : x,
                                  ),
                                }))
                              }
                              className="flex-1 rounded-lg border border-purple-200 dark:border-white/15 bg-slate-50 dark:bg-white/5 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                            />
                            <input
                              placeholder="Proficiency (e.g. Fluent)"
                              value={l.proficiency}
                              onChange={(e) =>
                                patchContent((p) => ({
                                  ...p,
                                  languages: p.languages.map((x) =>
                                    x.id === l.id ? { ...x, proficiency: e.target.value } : x,
                                  ),
                                }))
                              }
                              className="flex-1 rounded-lg border border-purple-200 dark:border-white/15 bg-slate-50 dark:bg-white/5 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                            />
                            <RemoveBtn
                              onClick={() =>
                                patchContent((p) => ({
                                  ...p,
                                  languages: p.languages.filter((x) => x.id !== l.id),
                                }))
                              }
                            />
                          </div>
                        ))}
                        <AddRowBtn
                          label="+ Add Language"
                          onClick={() =>
                            patchContent((p) => ({
                              ...p,
                              languages: [
                                ...p.languages,
                                { id: uid(), name: '', proficiency: '' },
                              ],
                            }))
                          }
                        />
                      </div>
                    </SectionCard>
                  );
                }

                return null;
              })}
            </div>

            {/* Live Preview Column — independently scrollable under mouse wheel */}
            <div
              className={[
                'xl:col-span-6 xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto xl:pr-1',
                mobileTab === 'edit' ? 'hidden xl:block' : '',
              ].join(' ')}
            >
              <ResumePreview
                title={draftTitle}
                template={draftTemplate}
                content={draftContent}
              />
            </div>
          </div>
        </>
      )}

      {/* ───── Create Resume Modal ───── */}
      <AnimatePresence>
        {showCreateModal && (
          <CreateResumeModal
            isSubmitting={createMut.isPending}
            onClose={() => setShowCreateModal(false)}
            onSubmit={async (payload) => {
              try {
                const created = await createMut.mutateAsync(payload);
                selectResume(created);
                setShowCreateModal(false);
                setBanner({
                  type: 'success',
                  text: `Created "${created.title}"!`,
                });
              } catch (err) {
                setBanner({
                  type: 'error',
                  text: getErrorMessage(err, 'Could not create resume.'),
                });
              }
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

/* ────────────────────── Small Helpers ────────────────────── */

function SectionCard({
  title,
  actions,
  children,
}: {
  title: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-purple-200/80 dark:border-white/10 bg-white/90 dark:bg-[#140b2a]/85 p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2 mb-3">
        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
          {title}
        </h3>
        {actions}
      </div>
      {children}
    </div>
  );
}

function InputField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label className="block text-[11px] font-semibold text-slate-600 dark:text-gray-400 mb-1">
        {label}
      </label>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-purple-200 dark:border-white/15 bg-slate-50 dark:bg-white/5 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white outline-none focus:border-purple-500"
      />
    </div>
  );
}

function AiButton({
  label,
  busy,
  disabled,
  onClick,
}: {
  label: string;
  busy?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || busy}
      className="inline-flex items-center gap-1.5 rounded-lg border border-purple-300 dark:border-purple-500/35 bg-purple-50/90 dark:bg-purple-500/15 px-2.5 py-1 text-[11px] font-bold text-purple-700 dark:text-purple-200 hover:bg-purple-100 dark:hover:bg-purple-500/25 transition disabled:opacity-45"
    >
      {busy ? (
        <span className="h-3 w-3 animate-spin rounded-full border-2 border-purple-400 border-t-purple-700" />
      ) : (
        <span>✦</span>
      )}
      {label}
    </button>
  );
}

function AddRowBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full rounded-xl border border-dashed border-purple-300 dark:border-purple-500/30 py-2 text-xs font-bold text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-500/10 transition"
    >
      {label}
    </button>
  );
}

function RemoveBtn({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-xs font-bold text-rose-500 hover:text-rose-700"
    >
      Remove
    </button>
  );
}

function CreateResumeModal({
  isSubmitting,
  onClose,
  onSubmit,
}: {
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    title: string;
    template: ResumeTemplate;
    seedFromProfile: boolean;
  }) => void;
}) {
  const [title, setTitle] = useState('Software Engineer Resume');
  const [template, setTemplate] = useState<ResumeTemplate>('MODERN');
  const [seedFromProfile, setSeedFromProfile] = useState(true);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    onSubmit({ title: title.trim(), template, seedFromProfile });
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 12 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-purple-300/60 dark:border-purple-500/30 bg-white dark:bg-[#140b2a] p-6 shadow-2xl"
      >
        <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
          Create New Resume
        </h2>
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-gray-300 mb-1">
              Resume Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl border border-purple-200 dark:border-white/15 bg-slate-50 dark:bg-white/5 px-3 py-2 text-sm text-slate-900 dark:text-white outline-none focus:border-purple-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-gray-300 mb-1">
              Template
            </label>
            <div className="grid grid-cols-3 gap-2">
              {TEMPLATES.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => setTemplate(t.value)}
                  className={[
                    'rounded-xl border px-2 py-2 text-center transition',
                    template === t.value
                      ? 'border-purple-500 bg-purple-600/15 text-purple-800 dark:text-purple-200'
                      : 'border-purple-200 dark:border-white/10 text-slate-600 dark:text-gray-400',
                  ].join(' ')}
                >
                  <div className="text-xs font-bold">{t.label}</div>
                </button>
              ))}
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-gray-300 cursor-pointer">
            <input
              type="checkbox"
              checked={seedFromProfile}
              onChange={(e) => setSeedFromProfile(e.target.checked)}
              className="rounded border-purple-300 text-purple-600"
            />
            Pre-fill available info from my Progress Copilot Profile
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-purple-200 dark:border-white/15 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-gray-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
            >
              {isSubmitting ? 'Creating...' : 'Create Resume'}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}
