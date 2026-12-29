import { api } from '../../lib/api';
import type {
  Resume,
  ResumeAiAction,
  ResumeAiResult,
  ResumeContent,
  ResumeTemplate,
} from '../../lib/types';

export const resumesApi = {
  list: (): Promise<Resume[]> =>
    api
      .get<{ resumes: Resume[] }>('/api/resumes')
      .then((r) => r.data.resumes),

  getOne: (id: string): Promise<Resume> =>
    api
      .get<{ resume: Resume }>(`/api/resumes/${id}`)
      .then((r) => r.data.resume),

  getProfileSeed: (): Promise<ResumeContent> =>
    api
      .get<{ content: ResumeContent }>('/api/resumes/profile-seed')
      .then((r) => r.data.content),

  create: (input: {
    title: string;
    template?: ResumeTemplate;
    seedFromProfile?: boolean;
    content?: ResumeContent;
  }): Promise<Resume> =>
    api
      .post<{ resume: Resume }>('/api/resumes', input)
      .then((r) => r.data.resume),

  update: (
    id: string,
    input: {
      title?: string;
      template?: ResumeTemplate;
      content?: ResumeContent;
    },
  ): Promise<Resume> =>
    api
      .patch<{ resume: Resume }>(`/api/resumes/${id}`, input)
      .then((r) => r.data.resume),

  remove: (id: string): Promise<{ ok: true; id: string }> =>
    api
      .delete<{ ok: true; id: string }>(`/api/resumes/${id}`)
      .then((r) => r.data),

  aiImprove: (
    id: string,
    input: { action: ResumeAiAction; text?: string; context?: string },
  ): Promise<ResumeAiResult> =>
    api
      .post<ResumeAiResult>(`/api/resumes/${id}/ai-improve`, input)
      .then((r) => r.data),

  importLinkedin: (
    id: string,
    input: { linkedinUrl?: string; profileText?: string },
  ): Promise<{
    requiresPaste: boolean;
    message: string;
    added?: {
      summary: boolean;
      skillsCount: number;
      experienceCount: number;
      certificationsCount: number;
      languagesCount: number;
    };
    resume: Resume;
  }> =>
    api
      .post(`/api/resumes/${id}/import-linkedin`, input)
      .then((r) => r.data),

  importLinkedinPdf: (
    id: string,
    input: { pdfBase64: string; filename?: string },
  ): Promise<{
    message: string;
    added?: {
      summary: boolean;
      skillsCount: number;
      experienceCount: number;
      educationCount: number;
      certificationsCount: number;
      languagesCount: number;
    };
    resume: Resume;
  }> =>
    api
      .post(`/api/resumes/${id}/import-linkedin-pdf`, input)
      .then((r) => r.data),

  importGithub: (
    id: string,
    input: { githubUrlOrUsername?: string; count: 0 | 1 | 2 },
  ): Promise<{
    message: string;
    importedCount: number;
    repos?: { name: string; commitCount: number; htmlUrl: string }[];
    resume: Resume;
  }> =>
    api
      .post(`/api/resumes/${id}/import-github`, input)
      .then((r) => r.data),

  downloadPdf: async (id: string, title: string): Promise<void> => {
    const res = await api.get(`/api/resumes/${id}/pdf`, {
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
    const a = document.createElement('a');
    const safeName = title.replace(/[^a-zA-Z0-9-_]+/g, '_').replace(/^_+|_+$/g, '') || 'resume';
    a.href = url;
    a.download = `${safeName}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },
};
