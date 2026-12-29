import { z } from 'zod';

export const resumeTemplateSchema = z.enum(['MODERN', 'CLASSIC', 'MINIMAL']);

export const SECTION_KEYS = [
  'summary',
  'experience',
  'projects',
  'education',
  'skills',
  'certifications',
  'achievements',
  'languages',
] as const;

export const sectionKeySchema = z.enum(SECTION_KEYS);

export const personalInfoSchema = z.object({
  fullName: z.string().trim().max(120).default(''),
  jobTitle: z.string().trim().max(120).default(''),
  email: z.string().trim().max(160).default(''),
  phone: z.string().trim().max(60).default(''),
  address: z.string().trim().max(240).default(''),
  linkedin: z.string().trim().max(240).default(''),
  github: z.string().trim().max(240).default(''),
  website: z.string().trim().max(240).default(''),
});

export const educationItemSchema = z.object({
  id: z.string().trim().min(1),
  degree: z.string().trim().max(160).default(''),
  institution: z.string().trim().max(180).default(''),
  location: z.string().trim().max(120).default(''),
  startDate: z.string().trim().max(40).default(''),
  endDate: z.string().trim().max(40).default(''),
  details: z.string().trim().max(600).default(''),
});

export const experienceItemSchema = z.object({
  id: z.string().trim().min(1),
  role: z.string().trim().max(140).default(''),
  company: z.string().trim().max(160).default(''),
  location: z.string().trim().max(120).default(''),
  startDate: z.string().trim().max(40).default(''),
  endDate: z.string().trim().max(40).default(''),
  description: z.string().trim().max(2000).default(''),
});

export const projectItemSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().max(160).default(''),
  technologies: z.string().trim().max(240).default(''),
  link: z.string().trim().max(240).default(''),
  description: z.string().trim().max(2000).default(''),
});

export const certificationItemSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().max(180).default(''),
  issuer: z.string().trim().max(160).default(''),
  date: z.string().trim().max(60).default(''),
});

export const achievementItemSchema = z.object({
  id: z.string().trim().min(1),
  title: z.string().trim().max(180).default(''),
  description: z.string().trim().max(800).default(''),
});

export const languageItemSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().max(80).default(''),
  proficiency: z.string().trim().max(60).default(''),
});

export const resumeContentSchema = z.object({
  personalInfo: personalInfoSchema,
  summary: z.string().trim().max(2000).default(''),
  education: z.array(educationItemSchema).max(20).default([]),
  skills: z.array(z.string().trim().min(1).max(80)).max(60).default([]),
  experience: z.array(experienceItemSchema).max(30).default([]),
  projects: z.array(projectItemSchema).max(30).default([]),
  certifications: z.array(certificationItemSchema).max(30).default([]),
  achievements: z.array(achievementItemSchema).max(30).default([]),
  languages: z.array(languageItemSchema).max(20).default([]),
  sectionOrder: z.array(sectionKeySchema).default([...SECTION_KEYS]),
});

export const createResumeSchema = z.object({
  title: z.string().trim().min(1, 'Resume title is required').max(160),
  template: resumeTemplateSchema.optional().default('MODERN'),
  seedFromProfile: z.boolean().optional().default(true),
  content: resumeContentSchema.optional(),
});

export const updateResumeSchema = z
  .object({
    title: z.string().trim().min(1).max(160).optional(),
    template: resumeTemplateSchema.optional(),
    content: resumeContentSchema.optional(),
  })
  .strict();

export const aiImproveActionSchema = z.enum([
  'generate_summary',
  'improve_description',
  'improve_project',
  'rewrite_experience',
  'improve_skills',
  'check_grammar',
]);

export const aiImproveSchema = z.object({
  action: aiImproveActionSchema,
  text: z.string().trim().max(4000).optional().default(''),
  context: z.string().trim().max(2000).optional().default(''),
});

export const aiTextResultSchema = z.object({
  result: z.string().trim().min(1).max(4000),
  skills: z.array(z.string().trim().min(1).max(80)).optional(),
  notes: z.string().trim().max(600).optional(),
});

export type ResumeContent = z.infer<typeof resumeContentSchema>;
export type CreateResumeInput = z.infer<typeof createResumeSchema>;
export type UpdateResumeInput = z.infer<typeof updateResumeSchema>;
export type AiImproveInput = z.infer<typeof aiImproveSchema>;
export type ResumeTemplateType = z.infer<typeof resumeTemplateSchema>;
export type SectionKey = (typeof SECTION_KEYS)[number];
