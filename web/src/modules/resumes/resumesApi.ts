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
