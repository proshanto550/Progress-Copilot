import crypto from 'crypto';
import PDFDocument from 'pdfkit';
import { prisma } from '../../lib/prisma';
import { badRequest, notFound } from '../../lib/errors';
import { generateStructuredJson } from '../ai/ai.service';
import {
  aiGithubDescriptionsSchema,
  aiLinkedinExtractSchema,
  aiTextResultSchema,
  resumeContentSchema,
  SECTION_KEYS,
  type AiImproveInput,
  type CreateResumeInput,
  type ImportGithubInput,
  type ImportLinkedinInput,
  type ImportLinkedinPdfInput,
  type ResumeContent,
  type ResumeTemplateType,
  type SectionKey,
  type UpdateResumeInput,
} from './resumes.schema';

function makeId() {
  return crypto.randomBytes(6).toString('hex');
}

function emptyContent(): ResumeContent {
  return {
    personalInfo: {
      fullName: '',
      jobTitle: '',
      email: '',
      phone: '',
      address: '',
      linkedin: '',
      github: '',
      website: '',
    },
    summary: '',
    education: [],
    skills: [],
    experience: [],
    projects: [],
    certifications: [],
    achievements: [],
    languages: [],
    sectionOrder: [...SECTION_KEYS],
  };
}

function deriveJobTitleFromResumeTitle(resumeTitle?: string): string {
  const cleaned = (resumeTitle || '')
    .replace(/\b(resume|cv|curriculum\s+vitae|updated|draft|final|copy|v\d+)\b/gi, ' ')
    .replace(/[-_:|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned;
}

function isStudentOrGenericRole(role?: string | null): boolean {
  const v = (role || '').trim();
  return !v || /^(student|undergraduate|fresher|learner|user|n\/a|na|none)$/i.test(v);
}

/**
 * Retrieve ONLY real, existing profile information for the authenticated user.
 * Never invents missing education, experience, skills, or certifications.
 * Job Title is derived from the Resume Title (never defaulted to "Student").
 */
export async function getProfileSeed(
  userId: string,
  resumeTitle?: string,
): Promise<ResumeContent> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      addresses: true,
      educations: { orderBy: { createdAt: 'desc' } },
      skills: { orderBy: { createdAt: 'asc' } },
    },
  });

  if (!user) throw notFound('User not found');

  const content = emptyContent();
  const presentAddr = user.addresses.find((a) => a.kind === 'PRESENT');
  const addressParts = presentAddr
    ? [presentAddr.streetAddress, presentAddr.district, presentAddr.country].filter(Boolean)
    : [user.address, user.country].filter(Boolean);

  const githubMatch = user.aiBio?.match(/github:([a-zA-Z0-9_-]+)/);

  content.personalInfo = {
    fullName: user.fullName || '',
    jobTitle: deriveJobTitleFromResumeTitle(resumeTitle),
    email: user.email || '',
    phone: user.mobileNumber || user.whatsapp || '',
    address: addressParts.join(', '),
    linkedin: '',
    github: githubMatch ? `https://github.com/${githubMatch[1]}` : '',
    website: '',
  };

  // Seed education from structured Education records, or fallback scalar fields
  if (user.educations.length > 0) {
    content.education = user.educations.map((ed) => {
      const lvlRaw = (ed.educationLevel || '').toUpperCase();
      const level = lvlRaw.includes('SSC')
        ? 'SSC'
        : lvlRaw.includes('HSC')
          ? 'HSC'
          : 'UNIVERSITY';
      return {
        id: makeId(),
        level,
        degree: [ed.examDegreeTitle, ed.educationLevel].filter(Boolean).join(' — '),
        institution: ed.institutionName || '',
        cgpa: '',
        board: '',
        location: '',
        startDate: '',
        endDate: ed.isCurrentlyStudying
          ? ed.currentYear
            ? `Present (${ed.currentYear})`
            : 'Present'
          : ed.passingYear
            ? String(ed.passingYear)
            : '',
        details: '',
      };
    });
  } else if (user.university || user.education || user.degree) {
    content.education = [
      {
        id: makeId(),
        level: 'UNIVERSITY',
        degree: user.degree || user.education || '',
        institution: user.university || '',
        cgpa: '',
        board: '',
        location: '',
        startDate: '',
        endDate: user.yearSemester || '',
        details: '',
      },
    ];
  }

  // Seed skills strictly from user's Skill rows (no fabricated skills)
  if (user.skills.length > 0) {
    content.skills = user.skills
      .map((s) => s.skillName.trim())
      .filter(Boolean);
  }

  // If user has a real non-placeholder scalar experience string, seed one editable entry
  const expText = (user.experience || '').trim();
  const isNoExp =
    !expText ||
    /^(n\/a|na|none|nil|no|no experience|fresher|fresh graduate|student|0|0 years|-|\.+)$/i.test(
      expText,
    );
  if (!isNoExp) {
    content.experience = [
      {
        id: makeId(),
        role: user.role || user.employmentRole || '',
        company: '',
        location: '',
        startDate: '',
        endDate: '',
        description: expText,
      },
    ];
  }

  return content;
}

export async function listResumes(userId: string) {
  return prisma.resume.findMany({
    where: { userId },
    orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
  });
}

export async function getResume(userId: string, resumeId: string) {
  const resume = await prisma.resume.findFirst({
    where: { id: resumeId, userId },
  });
  if (!resume) throw notFound('Resume not found');
  return resume;
}

export async function createResume(userId: string, input: CreateResumeInput) {
  const content = input.content
    ? input.content
    : input.seedFromProfile
      ? await getProfileSeed(userId, input.title)
      : {
          ...emptyContent(),
          personalInfo: {
            ...emptyContent().personalInfo,
            jobTitle: deriveJobTitleFromResumeTitle(input.title),
          },
        };

  return prisma.resume.create({
    data: {
      userId,
      title: input.title.trim(),
      template: input.template ?? 'MODERN',
      content: content as any,
    },
  });
}

export async function updateResume(
  userId: string,
  resumeId: string,
  input: UpdateResumeInput,
) {
  const existing = await prisma.resume.findFirst({
    where: { id: resumeId, userId },
    select: { id: true },
  });
  if (!existing) throw notFound('Resume not found');

  return prisma.resume.update({
    where: { id: resumeId },
    data: {
      ...(input.title !== undefined ? { title: input.title.trim() } : {}),
      ...(input.template !== undefined ? { template: input.template } : {}),
      ...(input.content !== undefined ? { content: input.content as any } : {}),
    },
  });
}

export async function deleteResume(userId: string, resumeId: string) {
  const existing = await prisma.resume.findFirst({
    where: { id: resumeId, userId },
    select: { id: true },
  });
  if (!existing) throw notFound('Resume not found');

  await prisma.resume.delete({ where: { id: resumeId } });
  return { ok: true, id: resumeId };
}

/* ─────────────────────────── Edith AI Improvement ─────────────────────────── */

const ACTION_INSTRUCTIONS: Record<AiImproveInput['action'], string> = {
  generate_summary:
    'Write a crisp, ATS-friendly 2-3 sentence Professional Summary based STRICTLY on the facts provided in the user resume data below. Do NOT invent employers, years of experience, certifications, metrics, or skills not present.',
  improve_description:
    'Improve the clarity, impact, and professionalism of the provided resume description using strong action verbs while strictly preserving all factual details.',
  improve_project:
    'Rewrite the provided project description into concise, achievement-oriented bullet lines suitable for a resume. Keep every technology and claim strictly factual.',
  rewrite_experience:
    'Rewrite the provided work experience details into polished, ATS-friendly bullet points starting with strong action verbs. Do NOT invent metrics, tools, or duties not stated by the user.',
  improve_skills:
    'Clean up, deduplicate, capitalize properly, and group/order the user-provided skills cleanly. Return the improved list in the "skills" array AND a concise formatted string in "result". NEVER add new skills the user did not list.',
  check_grammar:
    'Proofread the provided text for grammar, spelling, clarity, and professional tone. Return the corrected text in "result" and briefly explain any key fixes in "notes".',
};

export async function improveResumeWithAi(
  userId: string,
  resumeId: string,
  input: AiImproveInput,
) {
  const resume = await getResume(userId, resumeId);
  const parsedContent = resumeContentSchema.safeParse(resume.content);
  const content = parsedContent.success ? parsedContent.data : emptyContent();

  const systemPrompt = `You are Edith, an expert ATS-friendly Resume Editor.
CRITICAL FACTUALITY RULES:
1. Preserve ALL factual information strictly as provided by the user.
2. NEVER invent fake qualifications, employers, dates, metrics, certifications, achievements, or technical skills.
3. If information is missing, omit it rather than guessing or fabricating placeholders.
4. Return ONLY valid JSON with this exact shape:
{
  "result": "string (the improved text)",
  "skills": ["optional array, only populated for improve_skills"],
  "notes": "optional short note explaining improvements (1 sentence)"
}`;

  const factualSnapshot = JSON.stringify(
    {
      jobTitle: content.personalInfo.jobTitle,
      education: content.education.map((e) => `${e.degree} at ${e.institution}`.trim()),
      skills: content.skills,
      experience: content.experience.map((e) => `${e.role} ${e.company}: ${e.description}`.trim()),
      projects: content.projects.map((p) => `${p.name} (${p.technologies}): ${p.description}`.trim()),
      certifications: content.certifications.map((c) => c.name),
      achievements: content.achievements.map((a) => a.title),
    },
    null,
    2,
  );

  const userPrompt = [
    `Task: ${ACTION_INSTRUCTIONS[input.action]}`,
    input.text ? `\nText to improve:\n${input.text}` : '',
    input.context ? `\nAdditional context:\n${input.context}` : '',
    `\nUser's actual resume facts (DO NOT invent anything outside this):\n${factualSnapshot}`,
  ]
    .filter(Boolean)
    .join('\n');

  let rawJson: unknown;
  try {
    rawJson = await generateStructuredJson(systemPrompt, userPrompt, 20000);
  } catch (err: any) {
    throw badRequest(
      `Edith could not complete this AI action (${err?.message || 'AI error'}). Please try again.`,
    );
  }

  const parsed = aiTextResultSchema.safeParse(rawJson);
  if (!parsed.success) {
    throw badRequest('AI returned an invalid response format. Please try again.');
  }

  return {
    action: input.action,
    result: parsed.data.result,
    skills: parsed.data.skills,
    notes: parsed.data.notes,
  };
}

/* ─────────────────── LinkedIn AI Extraction (Factual Only) ─────────────────── */

export async function importFromLinkedIn(
  userId: string,
  resumeId: string,
  input: ImportLinkedinInput,
) {
  const resume = await getResume(userId, resumeId);
  const parsedContent = resumeContentSchema.safeParse(resume.content);
  const content = parsedContent.success ? parsedContent.data : emptyContent();

  const linkedinUrl = (input.linkedinUrl || content.personalInfo.linkedin || '').trim();
  const pastedText = (input.profileText || '').trim();

  if (!pastedText && !linkedinUrl) {
    throw badRequest('Please enter a LinkedIn profile URL or paste your LinkedIn profile text.');
  }

  let sourceText = pastedText;

  // 1. Optional official web search API (Serper / Google CSE) when configured in api/.env.
  //    Uses ONLY documented search APIs — never bypasses LinkedIn login walls or CAPTCHAs.
  async function searchPublicLinkedInSnippets(url: string): Promise<string> {
    const slugMatch = url.match(/linkedin\.com\/in\/([a-zA-Z0-9_%-]+)/i);
    const slug = slugMatch?.[1] ? decodeURIComponent(slugMatch[1]).replace(/[-_]+/g, ' ') : '';
    const query = `site:linkedin.com/in "${slug || url}"`;

    // Option A: Serper.dev (Google Search API)
    const serperKey = process.env.SERPER_API_KEY?.trim();
    if (serperKey) {
      try {
        const res = await fetch('https://google.serper.dev/search', {
          method: 'POST',
          headers: {
            'X-API-KEY': serperKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ q: query, num: 8 }),
          signal: AbortSignal.timeout(8000),
        });
        if (res.ok) {
          const data = (await res.json()) as any;
          const items: any[] = Array.isArray(data?.organic) ? data.organic : [];
          const snippets = items
            .map((it) => `${it.title || ''}\n${it.snippet || ''}`.trim())
            .filter(Boolean)
            .join('\n\n');
          if (snippets.length >= 60) return snippets;
        }
      } catch {
        // fall through
      }
    }

    // Option B: Google Programmable Search (CSE)
    const cseKey = process.env.GOOGLE_CSE_API_KEY?.trim();
    const cseCx = process.env.GOOGLE_CSE_CX?.trim();
    if (cseKey && cseCx) {
      try {
        const params = new URLSearchParams({ key: cseKey, cx: cseCx, q: query, num: '8' });
        const res = await fetch(`https://www.googleapis.com/customsearch/v1?${params.toString()}`, {
          signal: AbortSignal.timeout(8000),
        });
        if (res.ok) {
          const data = (await res.json()) as any;
          const items: any[] = Array.isArray(data?.items) ? data.items : [];
          const snippets = items
            .map((it) => `${it.title || ''}\n${it.snippet || ''}`.trim())
            .filter(Boolean)
            .join('\n\n');
          if (snippets.length >= 60) return snippets;
        }
      } catch {
        // fall through
      }
    }

    return '';
  }

  // Attempt ONLY a single standard unauthenticated request if no text was pasted.
  // Never bypass LinkedIn login walls or anti-bot protections.
  if (!sourceText && linkedinUrl) {
    try {
      const normalized = linkedinUrl.startsWith('http') ? linkedinUrl : `https://${linkedinUrl}`;
      const urlObj = new URL(normalized);
      if (!urlObj.hostname.toLowerCase().includes('linkedin.com')) {
        throw badRequest('Please provide a valid linkedin.com profile URL.');
      }

      // First try official web search API if configured (SERPER_API_KEY or GOOGLE_CSE_API_KEY+CX)
      const searchSnippets = await searchPublicLinkedInSnippets(normalized);
      if (searchSnippets) {
        sourceText = searchSnippets.slice(0, 12000);
      } else {
        const res = await fetch(normalized, {
          headers: { 'User-Agent': 'Progress-Copilot-Resume-Builder/1.0' },
          signal: AbortSignal.timeout(5000),
        });
        if (!res.ok) {
          return {
            requiresPaste: true,
            message:
              'LinkedIn blocks direct unauthenticated access (HTTP ' +
              res.status +
              '), and Gemini free-tier keys return 429 for Google Search grounding. Add SERPER_API_KEY (or GOOGLE_CSE_API_KEY + GOOGLE_CSE_CX) in api/.env for automatic web search, or paste your profile text below.',
            resume,
          };
        }
        const html = await res.text();

        const structuredParts: string[] = [];
        const jsonLdMatches = html.matchAll(
          /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
        );
        for (const m of jsonLdMatches) {
          if (m[1]?.trim()) structuredParts.push(m[1].trim());
        }
        const metaMatches = html.matchAll(
          /<meta[^>]+(?:property|name)=["'](og:title|og:description|description)["'][^>]+content=["']([^"']+)["'][^>]*>/gi,
        );
        for (const m of metaMatches) {
          if (m[2]?.trim()) structuredParts.push(`${m[1]}: ${m[2].trim()}`);
        }

        const strippedBody = html
          .replace(/<script[\s\S]*?<\/script>/gi, ' ')
          .replace(/<style[\s\S]*?<\/style>/gi, ' ')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();

        const combined = [...structuredParts, strippedBody].join('\n').trim();
        const isAuthWall =
          /sign in to linkedin|authwall|join linkedin|security verification/i.test(
            strippedBody.slice(0, 1500),
          );

        if (isAuthWall && structuredParts.length === 0) {
          return {
            requiresPaste: true,
            message:
              'LinkedIn login wall blocks direct fetching, and Gemini free-tier keys do not include Google Search grounding (HTTP 429). Configure SERPER_API_KEY (or GOOGLE_CSE_API_KEY + GOOGLE_CSE_CX) in api/.env for automatic LinkedIn web search, or paste your profile text below.',
            resume,
          };
        }

        if (combined.length < 120) {
          return {
            requiresPaste: true,
            message:
              'LinkedIn did not return enough public profile data for this link. Configure SERPER_API_KEY in api/.env for automatic web search, or paste your profile text below.',
            resume,
          };
        }

        sourceText = combined.slice(0, 12000);
      }
    } catch (err: any) {
      if (err?.status === 400) throw err;
      return {
        requiresPaste: true,
        message:
          'Could not reach LinkedIn automatically. Configure SERPER_API_KEY in api/.env for automatic web search, or paste your profile text below.',
        resume,
      };
    }
  }

  const systemPrompt = `You are Edith, a strictly factual Resume Data Extractor for Progress Copilot.
Extract ONLY real, explicitly stated facts from the user's LinkedIn profile content.

EXTRACTION PRIORITY ORDER (follow strictly):
1. HEADLINE (highest priority — extract jobTitle and any skills/technologies mentioned in the headline FIRST).
2. ABOUT (second priority — extract summary and additional skills/focus areas).
3. POSTS / ACTIVITY (third priority — extract mentioned skills, projects, or achievements only if explicitly written).
4. OTHER SECTIONS (fourth priority — dedicated Skills section, Experience section, Certifications, Languages).
   • Example for "skills": If skills are present in the Headline, prioritize extracting them from the Headline first; if missing or incomplete there, fall back to About, then Posts, then the dedicated Skills section.

ANTI-HALLUCINATION & NO-EXPERIENCE RULES (CRITICAL):
1. NEVER invent, guess, or fabricate ANY experience, company, role, date, certification, skill, or metric.
2. If the profile does NOT explicitly list a real job/internship/employment entry with a company or organization, you MUST return "experience": [].
3. NEVER turn a Headline, About bio, Student status, University/Education, or "Open to work" note into a Work Experience entry.
4. NEVER return placeholder items like "N/A", "None", "No experience", or empty objects.
5. Return ONLY valid JSON matching:
{
  "jobTitle": "string (empty if not explicitly stated)",
  "summary": "string (2-3 crisp factual sentences, empty if insufficient info)",
  "skills": ["skill1", "skill2"],
  "experience": [
    { "role": "", "company": "", "location": "", "startDate": "", "endDate": "", "description": "" }
  ],
  "certifications": [
    { "name": "", "issuer": "", "date": "" }
  ],
  "languages": [
    { "name": "", "proficiency": "" }
  ]
}`;

  const rawJson = await generateStructuredJson(
    systemPrompt,
    `LinkedIn profile content (remember: return experience: [] if no real employment/internship exists):\n${sourceText.slice(0, 12000)}`,
    25000,
  );
  const extracted = aiLinkedinExtractSchema.safeParse(rawJson);
  if (!extracted.success) {
    throw badRequest('Edith could not parse LinkedIn details cleanly. Please try again.');
  }

  const data = extracted.data;

  // Hard backend guard: drop any empty/placeholder/non-employment experience items
  const isPlaceholder = (v: string) =>
    !v.trim() ||
    /^(n\/a|na|none|nil|no experience|not specified|not provided|fresher|unknown|-|\.+)$/i.test(
      v.trim(),
    );

  const validExperience = data.experience.filter((e) => {
    const hasCompanyOrRole = !isPlaceholder(e.company) && !isPlaceholder(e.role);
    const hasRealCompany = !isPlaceholder(e.company);
    return hasCompanyOrRole || (hasRealCompany && !isPlaceholder(e.description));
  });

  const validCertifications = data.certifications.filter((c) => !isPlaceholder(c.name));
  const validLanguages = data.languages.filter((l) => !isPlaceholder(l.name));
  const validSkills = data.skills
    .map((s) => s.trim())
    .filter((s) => !isPlaceholder(s));

  const mergedSkills = Array.from(
    new Map(
      [...content.skills, ...validSkills].map((s) => [s.toLowerCase(), s]),
    ).values(),
  );

  // Deduplicate experience by role+company
  const existingExpKeys = new Set(
    content.experience.map((e) => `${e.role.toLowerCase()}|${e.company.toLowerCase()}`),
  );
  const newExperience = validExperience.filter(
    (e) => !existingExpKeys.has(`${e.role.toLowerCase()}|${e.company.toLowerCase()}`),
  );

  // Deduplicate certifications by name
  const existingCertKeys = new Set(content.certifications.map((c) => c.name.toLowerCase()));
  const newCertifications = validCertifications.filter(
    (c) => !existingCertKeys.has(c.name.toLowerCase()),
  );

  // Deduplicate languages by name
  const existingLangKeys = new Set(content.languages.map((l) => l.name.toLowerCase()));
  const newLanguages = validLanguages.filter(
    (l) => !existingLangKeys.has(l.name.toLowerCase()),
  );

  const resumeDerivedJobTitle = deriveJobTitleFromResumeTitle(resume.title);
  const nextJobTitle = isStudentOrGenericRole(content.personalInfo.jobTitle)
    ? resumeDerivedJobTitle || data.jobTitle || content.personalInfo.jobTitle
    : content.personalInfo.jobTitle;

  const nextContent: ResumeContent = {
    ...content,
    personalInfo: {
      ...content.personalInfo,
      linkedin: linkedinUrl || content.personalInfo.linkedin,
      jobTitle: nextJobTitle,
    },
    summary: data.summary || content.summary,
    skills: mergedSkills,
    experience:
      newExperience.length > 0
        ? [
            ...content.experience,
            ...newExperience.map((e) => ({ id: makeId(), ...e })),
          ]
        : content.experience,
    certifications:
      newCertifications.length > 0
        ? [
            ...content.certifications,
            ...newCertifications.map((c) => ({ id: makeId(), ...c })),
          ]
        : content.certifications,
    languages:
      newLanguages.length > 0
        ? [
            ...content.languages,
            ...newLanguages.map((l) => ({ id: makeId(), ...l })),
          ]
        : content.languages,
  };

  const updated = await prisma.resume.update({
    where: { id: resumeId },
    data: { content: nextContent as any },
  });

  return {
    requiresPaste: false,
    message:
      'LinkedIn info extracted (priority: Headline → About → Posts → Other sections; empty experience skipped).',
    added: {
      summary: Boolean(data.summary),
      skillsCount: validSkills.length,
      experienceCount: newExperience.length,
      certificationsCount: newCertifications.length,
      languagesCount: newLanguages.length,
    },
    resume: updated,
  };
}

/* ───────────── LinkedIn "Save to PDF" Upload Auto-Fill ───────────── */

export async function importFromLinkedInPdf(
  userId: string,
  resumeId: string,
  input: ImportLinkedinPdfInput,
) {
  const resume = await getResume(userId, resumeId);
  const parsedContent = resumeContentSchema.safeParse(resume.content);
  const content = parsedContent.success ? parsedContent.data : emptyContent();

  // Strip optional data URL prefix (e.g. data:application/pdf;base64,...)
  const cleanBase64 = input.pdfBase64.replace(/^data:application\/pdf;base64,/i, '').trim();
  const buffer = Buffer.from(cleanBase64, 'base64');

  if (buffer.length < 100 || buffer.slice(0, 5).toString('utf8') !== '%PDF-') {
    throw badRequest('Invalid PDF file. Please upload the PDF exported from LinkedIn ("Save to PDF").');
  }
  if (buffer.length > 6 * 1024 * 1024) {
    throw badRequest('PDF file is too large (max 6 MB).');
  }

  let extractedText = '';
  try {
    // Use lib entry directly to avoid pdf-parse's index.js debug self-test
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const pdfParse = require('pdf-parse/lib/pdf-parse.js') as (
      dataBuffer: Buffer,
    ) => Promise<{ text: string }>;
    const parsedPdf = await pdfParse(buffer);
    extractedText = (parsedPdf?.text || '').replace(/\s+\n/g, '\n').trim();
  } catch (err: any) {
    throw badRequest(`Could not read text from this PDF (${err?.message || 'parse error'}).`);
  }

  if (extractedText.length < 40) {
    throw badRequest(
      'No readable text found in this PDF. Please upload a text-based PDF exported from LinkedIn.',
    );
  }

  const systemPrompt = `You are Edith, a strictly factual Resume Data Extractor for Progress Copilot.
You are reading text extracted from a user's LinkedIn exported PDF ("Save to PDF").

EXTRACTION PRIORITY ORDER:
1. HEADLINE (top lines right under the name — prioritize skills/role here FIRST).
2. SUMMARY / ABOUT.
3. POSTS / FEATURED / PROJECTS (if mentioned in the PDF).
4. OTHER SECTIONS (Skills, Experience, Education, Certifications, Languages).

ANTI-HALLUCINATION & NO-EXPERIENCE RULES (CRITICAL):
1. Extract ONLY real, explicitly stated facts present in the PDF text.
2. NEVER invent employers, roles, dates, skills, certifications, education, CGPA, or metrics.
3. If the PDF has NO real job/internship/employment entry with a company name, you MUST return "experience": [].
4. NEVER turn a Headline, Summary, Student status, or University into a Work Experience entry.
5. Return ONLY valid JSON matching:
{
  "jobTitle": "string (empty if not stated)",
  "summary": "string (2-3 crisp factual sentences, empty if insufficient info)",
  "skills": ["skill1", "skill2"],
  "experience": [
    { "role": "", "company": "", "location": "", "startDate": "", "endDate": "", "description": "" }
  ],
  "education": [
    { "level": "UNIVERSITY", "degree": "", "institution": "", "cgpa": "", "board": "", "location": "", "startDate": "", "endDate": "" }
  ],
  "certifications": [
    { "name": "", "issuer": "", "date": "" }
  ],
  "languages": [
    { "name": "", "proficiency": "" }
  ]
}`;

  const rawJson = await generateStructuredJson(
    systemPrompt,
    `LinkedIn PDF extracted text:\n${extractedText.slice(0, 15000)}`,
    25000,
  );
  const extracted = aiLinkedinExtractSchema.safeParse(rawJson);
  if (!extracted.success) {
    throw badRequest('Edith could not parse this LinkedIn PDF cleanly. Please try again.');
  }

  const data = extracted.data;
  const isPlaceholder = (v: string) =>
    !v.trim() ||
    /^(n\/a|na|none|nil|no experience|not specified|not provided|fresher|unknown|-|\.+)$/i.test(
      v.trim(),
    );

  const validSkills = data.skills.map((s) => s.trim()).filter((s) => !isPlaceholder(s));
  const validExperience = data.experience.filter((e) => {
    const hasBoth = !isPlaceholder(e.company) && !isPlaceholder(e.role);
    const hasCompanyAndDesc = !isPlaceholder(e.company) && !isPlaceholder(e.description);
    return hasBoth || hasCompanyAndDesc;
  });
  const validEducation = data.education.filter(
    (ed) => !isPlaceholder(ed.institution) || !isPlaceholder(ed.degree),
  );
  const validCertifications = data.certifications.filter((c) => !isPlaceholder(c.name));
  const validLanguages = data.languages.filter((l) => !isPlaceholder(l.name));

  // Merge cleanly without duplicates
  const mergedSkills = Array.from(
    new Map([...content.skills, ...validSkills].map((s) => [s.toLowerCase(), s])).values(),
  );

  const existingExpKeys = new Set(
    content.experience.map((e) => `${e.role.toLowerCase()}|${e.company.toLowerCase()}`),
  );
  const newExperience = validExperience.filter(
    (e) => !existingExpKeys.has(`${e.role.toLowerCase()}|${e.company.toLowerCase()}`),
  );

  const existingEduKeys = new Set(
    content.education.map((ed) => `${ed.institution.toLowerCase()}|${ed.degree.toLowerCase()}`),
  );
  const newEducation = validEducation.filter(
    (ed) => !existingEduKeys.has(`${ed.institution.toLowerCase()}|${ed.degree.toLowerCase()}`),
  );

  const existingCertKeys = new Set(content.certifications.map((c) => c.name.toLowerCase()));
  const newCertifications = validCertifications.filter(
    (c) => !existingCertKeys.has(c.name.toLowerCase()),
  );

  const existingLangKeys = new Set(content.languages.map((l) => l.name.toLowerCase()));
  const newLanguages = validLanguages.filter(
    (l) => !existingLangKeys.has(l.name.toLowerCase()),
  );

  const resumeDerivedJobTitle = deriveJobTitleFromResumeTitle(resume.title);
  const nextJobTitle = isStudentOrGenericRole(content.personalInfo.jobTitle)
    ? resumeDerivedJobTitle || data.jobTitle || content.personalInfo.jobTitle
    : content.personalInfo.jobTitle;

  const nextContent: ResumeContent = {
    ...content,
    personalInfo: {
      ...content.personalInfo,
      jobTitle: nextJobTitle,
    },
    summary: data.summary || content.summary,
    skills: mergedSkills,
    experience: [
      ...content.experience,
      ...newExperience.map((e) => ({ id: makeId(), ...e })),
    ],
    education: [
      ...content.education,
      ...newEducation.map((ed) => ({
        id: makeId(),
        level: ed.level || 'UNIVERSITY',
        degree: ed.degree,
        institution: ed.institution,
        cgpa: ed.cgpa,
        board: ed.board,
        location: ed.location,
        startDate: ed.startDate,
        endDate: ed.endDate,
        details: '',
      })),
    ],
    certifications: [
      ...content.certifications,
      ...newCertifications.map((c) => ({ id: makeId(), ...c })),
    ],
    languages: [
      ...content.languages,
      ...newLanguages.map((l) => ({ id: makeId(), ...l })),
    ],
  };

  const updated = await prisma.resume.update({
    where: { id: resumeId },
    data: { content: nextContent as any },
  });

  return {
    message: `Imported from LinkedIn PDF (${input.filename}): ${validSkills.length} skills, ${newExperience.length} experience, ${newEducation.length} education, ${newCertifications.length} certifications, ${newLanguages.length} languages.`,
    added: {
      summary: Boolean(data.summary),
      skillsCount: validSkills.length,
      experienceCount: newExperience.length,
      educationCount: newEducation.length,
      certificationsCount: newCertifications.length,
      languagesCount: newLanguages.length,
    },
    resume: updated,
  };
}

/* ─────────────────── GitHub Top-Committed Projects Auto-Add ─────────────────── */

function extractGitHubUsername(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.includes('github.com')) {
    const match = trimmed.match(/github\.com\/([a-zA-Z0-9_-]+)/i);
    if (match?.[1]) return match[1];
  }
  return trimmed.replace(/^@/, '').split('/')[0].trim();
}

// Short-lived in-memory cache to avoid hitting GitHub's 60 req/hr unauthenticated limit
type CachedGitHubRepo = {
  name: string;
  description: string;
  language: string;
  topics: string[];
  htmlUrl: string;
  stars: number;
  size: number;
  pushedAt: number;
  commitCount: number;
};
const githubReposCache = new Map<
  string,
  { at: number; exactCommits: boolean; repos: CachedGitHubRepo[] }
>();
const GITHUB_CACHE_TTL_MS = 15 * 60 * 1000; // 15 min for exact commit counts
const GITHUB_FALLBACK_CACHE_TTL_MS = 2 * 60 * 1000; // 2 min for rate-limit fallback

function buildGitHubHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'User-Agent': 'Progress-Copilot-App',
    Accept: 'application/vnd.github.v3+json',
  };
  const token = process.env.GITHUB_TOKEN?.trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function formatRateLimitReset(res: Response): string {
  const resetEpoch = Number(res.headers.get('x-ratelimit-reset') || 0);
  if (!resetEpoch) return 'soon';
  const mins = Math.max(1, Math.ceil((resetEpoch * 1000 - Date.now()) / 60000));
  return `in ~${mins} min`;
}

export async function importTopGitHubProjects(
  userId: string,
  resumeId: string,
  input: ImportGithubInput,
) {
  const resume = await getResume(userId, resumeId);
  const parsedContent = resumeContentSchema.safeParse(resume.content);
  const content = parsedContent.success ? parsedContent.data : emptyContent();

  if (input.count === 0) {
    return {
      message: 'No GitHub projects were added (selection: None).',
      importedCount: 0,
      resume,
    };
  }

  let username = extractGitHubUsername(input.githubUrlOrUsername || '');
  if (!username) {
    username = extractGitHubUsername(content.personalInfo.github || '');
  }
  if (!username) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { aiBio: true },
    });
    const match = user?.aiBio?.match(/github:([a-zA-Z0-9_-]+)/);
    if (match?.[1]) username = match[1];
  }

  if (!username) {
    throw badRequest('Please enter your GitHub username or profile URL first.');
  }

  const cacheKey = username.toLowerCase();
  const cached = githubReposCache.get(cacheKey);
  const cacheTtl = cached?.exactCommits ? GITHUB_CACHE_TTL_MS : GITHUB_FALLBACK_CACHE_TTL_MS;
  let withCommits: CachedGitHubRepo[] = [];

  if (cached && Date.now() - cached.at < cacheTtl) {
    withCommits = cached.repos;
  } else {
    const headers = buildGitHubHeaders();
    const reposRes = await fetch(
      `https://api.github.com/users/${encodeURIComponent(username)}/repos?sort=pushed&direction=desc&per_page=20`,
      { headers, signal: AbortSignal.timeout(10000) },
    );

    if (!reposRes.ok) {
      // Fall back to stale cache ONLY if it has real exact commit counts
      if (cached && cached.exactCommits && cached.repos.length > 0) {
        withCommits = cached.repos;
      } else if (reposRes.status === 403 || reposRes.status === 429) {
        // Fallback: use GitHub Search API (separate rate limit bucket), sorted by recently updated
        const searchRes = await fetch(
          `https://api.github.com/search/repositories?q=user:${encodeURIComponent(username)}+fork:false&sort=updated&order=desc&per_page=20`,
          { headers, signal: AbortSignal.timeout(10000) },
        );
        if (searchRes.ok) {
          const searchData = (await searchRes.json()) as any;
          const items: any[] = Array.isArray(searchData?.items) ? searchData.items : [];
          withCommits = items.map((r) => ({
            name: String(r.name || ''),
            description: String(r.description || ''),
            language: String(r.language || ''),
            topics: Array.isArray(r.topics) ? r.topics.slice(0, 8) : [],
            htmlUrl: String(r.html_url || ''),
            stars: Number(r.stargazers_count || 0),
            size: Number(r.size || 0),
            pushedAt: r.pushed_at ? new Date(r.pushed_at).getTime() : 0,
            commitCount: 0,
          }));
          if (withCommits.length > 0) {
            githubReposCache.set(cacheKey, {
              at: Date.now(),
              exactCommits: false,
              repos: withCommits,
            });
          }
        } else {
          const retryHint = formatRateLimitReset(reposRes);
          throw badRequest(
            `GitHub API rate limit reached (HTTP 403). Please try again ${retryHint}, or add GITHUB_TOKEN in api/.env for exact commit counts.`,
          );
        }
      } else {
        throw badRequest(
          `Could not fetch public GitHub repos for "${username}" (HTTP ${reposRes.status}).`,
        );
      }
    } else {
      const reposData = (await reposRes.json()) as any[];
      const ownRepos = Array.isArray(reposData)
        ? reposData.filter((r) => !r.fork).slice(0, 10)
        : [];

      if (ownRepos.length === 0) {
        throw badRequest(`No public non-fork repositories found for "${username}".`);
      }

      // Fetch exact commit counts for top 10 recently pushed non-fork repos
      withCommits = await Promise.all(
        ownRepos.map(async (r) => {
          let commitCount = 0;
          try {
            const commitsRes = await fetch(
              `https://api.github.com/repos/${encodeURIComponent(username)}/${encodeURIComponent(r.name)}/commits?per_page=1`,
              { headers, signal: AbortSignal.timeout(6000) },
            );
            if (commitsRes.ok) {
              const linkHeader = commitsRes.headers.get('link') || commitsRes.headers.get('Link');
              if (linkHeader) {
                const match = linkHeader.match(/page=(\d+)>; rel="last"/);
                commitCount = match?.[1] ? parseInt(match[1], 10) : 1;
              } else {
                const list = (await commitsRes.json()) as any[];
                commitCount = Array.isArray(list) ? list.length : 0;
              }
            }
          } catch {
            commitCount = 0;
          }

          return {
            name: String(r.name || ''),
            description: String(r.description || ''),
            language: String(r.language || ''),
            topics: Array.isArray(r.topics) ? r.topics.slice(0, 8) : [],
            htmlUrl: String(r.html_url || ''),
            stars: Number(r.stargazers_count || 0),
            size: Number(r.size || 0),
            pushedAt: r.pushed_at ? new Date(r.pushed_at).getTime() : 0,
            commitCount,
          };
        }),
      );

      const hasExact = withCommits.some((r) => r.commitCount > 0);
      githubReposCache.set(cacheKey, {
        at: Date.now(),
        exactCommits: hasExact,
        repos: withCommits,
      });
    }
  }

  if (withCommits.length === 0) {
    throw badRequest(`No public non-fork repositories found for "${username}".`);
  }

  // Sort strictly by highest exact commitCount first; when GitHub core API is rate-limited
  // (all commitCount === 0), rank by recently pushed + repo size
  const hasRealCommitCounts = withCommits.some((r) => r.commitCount > 0);
  const topRepos = [...withCommits]
    .sort((a, b) => {
      if (hasRealCommitCounts) {
        return b.commitCount - a.commitCount || b.stars - a.stars || b.pushedAt - a.pushedAt;
      }
      return b.pushedAt - a.pushedAt || b.size - a.size || b.stars - a.stars;
    })
    .slice(0, input.count);

  const systemPrompt = `You are Edith, an expert ATS-friendly Resume Writer.
Write crisp, factual 1-2 sentence resume project descriptions for the given real GitHub repositories.
RULES:
1. NEVER invent features, frameworks, or metrics not implied by the repo name, description, language, or topics.
2. Return ONLY valid JSON matching:
{
  "projects": [
    { "name": "exact repo name", "technologies": "comma-separated real languages/topics", "description": "concise factual description" }
  ]
}`;

  const aiRaw = await generateStructuredJson(
    systemPrompt,
    `Top GitHub repositories by commit count for @${username}:\n${JSON.stringify(topRepos, null, 2)}`,
    20000,
  );
  const aiParsed = aiGithubDescriptionsSchema.safeParse(aiRaw);

  const existingLinks = new Set(
    content.projects.map((p) => p.link.trim().toLowerCase()).filter(Boolean),
  );
  const existingNames = new Set(
    content.projects.map((p) => p.name.trim().toLowerCase()).filter(Boolean),
  );

  const newProjects = topRepos
    .filter(
      (repo) =>
        !existingLinks.has(repo.htmlUrl.toLowerCase()) &&
        !existingNames.has(repo.name.toLowerCase()),
    )
    .map((repo, idx) => {
      const aiMatch = aiParsed.success
        ? aiParsed.data.projects.find(
            (p) => p.name.toLowerCase() === repo.name.toLowerCase(),
          ) || aiParsed.data.projects[idx]
        : null;

      return {
        id: makeId(),
        name: repo.name,
        technologies:
          aiMatch?.technologies ||
          [repo.language, ...repo.topics].filter(Boolean).join(', '),
        link: repo.htmlUrl,
        description:
          aiMatch?.description ||
          repo.description ||
          `Developed ${repo.name}${repo.language ? ` using ${repo.language}` : ''} (${repo.commitCount} commits).`,
      };
    });

  const nextContent: ResumeContent = {
    ...content,
    personalInfo: {
      ...content.personalInfo,
      github: content.personalInfo.github || `https://github.com/${username}`,
    },
    projects: [...content.projects, ...newProjects],
  };

  const updated = await prisma.resume.update({
    where: { id: resumeId },
    data: { content: nextContent as any },
  });

  return {
    message:
      newProjects.length > 0
        ? `Added top ${newProjects.length} GitHub project(s) for @${username} by commit count.`
        : `Top GitHub project(s) for @${username} are already in your resume.`,
    importedCount: newProjects.length,
    repos: topRepos.map((r) => ({ name: r.name, commitCount: r.commitCount, htmlUrl: r.htmlUrl })),
    resume: updated,
  };
}

/* ─────────────────────────── ATS-Friendly PDF Export ─────────────────────────── */

const SECTION_LABELS: Record<SectionKey, string> = {
  summary: 'PROFESSIONAL SUMMARY',
  experience: 'WORK EXPERIENCE',
  projects: 'PROJECTS',
  education: 'EDUCATION',
  skills: 'SKILLS',
  certifications: 'CERTIFICATIONS',
  achievements: 'ACHIEVEMENTS',
  languages: 'LANGUAGES',
};

const TEMPLATE_STYLES: Record<
  ResumeTemplateType,
  {
    accent: string;
    headingFont: string;
    bodyFont: string;
    headerAlign: 'left' | 'center';
    ruleWidth: number;
  }
> = {
  MODERN: {
    accent: '#4F46E5',
    headingFont: 'Helvetica-Bold',
    bodyFont: 'Helvetica',
    headerAlign: 'left',
    ruleWidth: 1.5,
  },
  CLASSIC: {
    accent: '#1F2937',
    headingFont: 'Times-Bold',
    bodyFont: 'Times-Roman',
    headerAlign: 'center',
    ruleWidth: 1,
  },
  MINIMAL: {
    accent: '#111827',
    headingFont: 'Helvetica-Bold',
    bodyFont: 'Helvetica',
    headerAlign: 'left',
    ruleWidth: 0.6,
  },
};

export async function generateResumePdfBuffer(
  userId: string,
  resumeId: string,
): Promise<{ buffer: Buffer; filename: string }> {
  const resume = await getResume(userId, resumeId);
  const parsed = resumeContentSchema.safeParse(resume.content);
  const content = parsed.success ? parsed.data : emptyContent();
  const template = (resume.template || 'MODERN') as ResumeTemplateType;
  const style = TEMPLATE_STYLES[template] || TEMPLATE_STYLES.MODERN;

  const buffer = await new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 44,
      info: { Title: resume.title || 'Resume' },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const leftX = doc.page.margins.left;

    const ensureSpace = (needed = 50) => {
      if (doc.y + needed > doc.page.height - doc.page.margins.bottom) {
        doc.addPage();
      }
    };

    const drawSectionHeading = (title: string) => {
      ensureSpace(56);
      doc.moveDown(1.0);
      doc
        .font(style.headingFont)
        .fontSize(10.5)
        .fillColor(style.accent)
        .text(title, leftX, doc.y, { width: pageWidth, characterSpacing: 1.0 });
      const lineY = doc.y + 3;
      doc
        .strokeColor(template === 'MINIMAL' ? '#D1D5DB' : style.accent)
        .lineWidth(style.ruleWidth)
        .moveTo(leftX, lineY)
        .lineTo(leftX + pageWidth, lineY)
        .stroke();
      doc.y = lineY + 8;
      doc.font(style.bodyFont).fontSize(9.5).fillColor('#1F2937');
    };

    // ───── Header ─────
    const p = content.personalInfo;
    const contacts = [p.email, p.phone, p.address, p.linkedin, p.github, p.website].filter(Boolean);

    if (template === 'MODERN') {
      const headerStartY = doc.y;
      const nameX = leftX + 14;
      doc
        .font(style.headingFont)
        .fontSize(21)
        .fillColor('#111827')
        .text(p.fullName || resume.title, nameX, headerStartY, { width: pageWidth - 14 });
      if (p.jobTitle) {
        doc
          .font(style.bodyFont)
          .fontSize(11)
          .fillColor(style.accent)
          .text(p.jobTitle, nameX, doc.y + 2, { width: pageWidth - 14 });
      }
      const titleBlockBottomY = doc.y;
      // Left accent bar spans strictly the name + job title height with zero contact overlap
      doc
        .rect(leftX, headerStartY + 1, 4, Math.max(28, titleBlockBottomY - headerStartY))
        .fill(style.accent);

      if (contacts.length > 0) {
        doc.y = titleBlockBottomY + 8;
        doc
          .font(style.bodyFont)
          .fontSize(8.8)
          .fillColor('#4B5563')
          .text(contacts.join('  •  '), leftX, doc.y, {
            width: pageWidth,
            align: 'left',
            lineGap: 2.5,
          });
      }
    } else {
      doc
        .font(style.headingFont)
        .fontSize(template === 'CLASSIC' ? 22 : 20)
        .fillColor('#111827')
        .text(p.fullName || resume.title, leftX, doc.y, {
          width: pageWidth,
          align: style.headerAlign,
        });
      if (p.jobTitle) {
        doc
          .font(style.bodyFont)
          .fontSize(11)
          .fillColor('#4B5563')
          .text(p.jobTitle, leftX, doc.y + 2, {
            width: pageWidth,
            align: style.headerAlign,
          });
      }
      if (contacts.length > 0) {
        doc.moveDown(0.5);
        doc
          .font(style.bodyFont)
          .fontSize(8.8)
          .fillColor('#4B5563')
          .text(contacts.join('  •  '), leftX, doc.y, {
            width: pageWidth,
            align: style.headerAlign,
            lineGap: 2.5,
          });
      }
    }

    doc.moveDown(0.4);

    const order: SectionKey[] =
      content.sectionOrder && content.sectionOrder.length > 0
        ? content.sectionOrder
        : [...SECTION_KEYS];

    for (const key of order) {
      if (key === 'summary' && content.summary.trim()) {
        drawSectionHeading(SECTION_LABELS.summary);
        doc
          .font(style.bodyFont)
          .fontSize(9.6)
          .fillColor('#1F2937')
          .text(content.summary.trim(), leftX, doc.y, {
            width: pageWidth,
            lineGap: 3.2,
          });
      } else if (key === 'experience' && content.experience.length > 0) {
        drawSectionHeading(SECTION_LABELS.experience);
        for (const item of content.experience) {
          ensureSpace(50);
          const heading = [item.role, item.company].filter(Boolean).join(' — ');
          const meta = [
            item.location,
            [item.startDate, item.endDate].filter(Boolean).join(' – '),
          ]
            .filter(Boolean)
            .join(' | ');
          doc
            .font(style.headingFont)
            .fontSize(10.2)
            .fillColor('#111827')
            .text(heading || 'Role', leftX, doc.y, { width: pageWidth });
          if (meta) {
            doc
              .font(style.bodyFont)
              .fontSize(8.8)
              .fillColor('#6B7280')
              .text(meta, leftX, doc.y + 1.5, { width: pageWidth });
          }
          if (item.description.trim()) {
            doc
              .font(style.bodyFont)
              .fontSize(9.4)
              .fillColor('#1F2937')
              .text(item.description.trim(), leftX, doc.y + 3, {
                width: pageWidth,
                lineGap: 2.6,
              });
          }
          doc.moveDown(0.65);
        }
      } else if (key === 'projects' && content.projects.length > 0) {
        drawSectionHeading(SECTION_LABELS.projects);
        for (const item of content.projects) {
          ensureSpace(46);
          const titleLine = item.technologies
            ? `${item.name} (${item.technologies})`
            : item.name;
          doc
            .font(style.headingFont)
            .fontSize(10.2)
            .fillColor('#111827')
            .text(titleLine || 'Project', leftX, doc.y, { width: pageWidth });
          if (item.link) {
            doc
              .font(style.bodyFont)
              .fontSize(8.5)
              .fillColor(style.accent)
              .text(item.link, leftX, doc.y + 1.5, { width: pageWidth });
          }
          if (item.description.trim()) {
            doc
              .font(style.bodyFont)
              .fontSize(9.4)
              .fillColor('#1F2937')
              .text(item.description.trim(), leftX, doc.y + 2.5, {
                width: pageWidth,
                lineGap: 2.6,
              });
          }
          doc.moveDown(0.6);
        }
      } else if (key === 'education' && content.education.length > 0) {
        drawSectionHeading(SECTION_LABELS.education);
        const colWidths = [
          pageWidth * 0.34, // Degree / Course
          pageWidth * 0.34, // Institution / University
          pageWidth * 0.14, // CGPA / GPA
          pageWidth * 0.18, // Year / Duration
        ];
        const colX = [
          leftX,
          leftX + colWidths[0],
          leftX + colWidths[0] + colWidths[1],
          leftX + colWidths[0] + colWidths[1] + colWidths[2],
        ];
        const headerY = doc.y;
        const headerH = 22;
        ensureSpace(headerH + 30);

        // Table header background
        doc
          .rect(leftX, headerY, pageWidth, headerH)
          .fill(template === 'MODERN' ? '#EEF2FF' : '#F3F4F6');
        doc.font(style.headingFont).fontSize(8.5).fillColor('#111827');
        const headers = ['Degree / Course', 'Institution / Board', 'CGPA / GPA', 'Year'];
        headers.forEach((h, idx) => {
          doc.text(h, colX[idx] + 5, headerY + 7, {
            width: colWidths[idx] - 10,
            align: idx >= 2 ? 'center' : 'left',
          });
        });

        let curY = headerY + headerH;
        doc.font(style.bodyFont).fontSize(8.7).fillColor('#1F2937');

        for (const item of content.education) {
          const degreeLabel = [
            item.level && item.level !== 'UNIVERSITY' && item.level !== 'OTHER'
              ? item.level
              : '',
            item.degree,
          ]
            .filter(Boolean)
            .join(' — ');
          const instLabel = [item.institution, item.board].filter(Boolean).join(' • ');
          const yearLabel = [item.startDate, item.endDate].filter(Boolean).join(' – ');
          const rowTextHeights = [
            doc.heightOfString(degreeLabel || '-', { width: colWidths[0] - 10 }),
            doc.heightOfString(instLabel || '-', { width: colWidths[1] - 10 }),
            doc.heightOfString(item.cgpa || '-', { width: colWidths[2] - 10 }),
            doc.heightOfString(yearLabel || '-', { width: colWidths[3] - 10 }),
          ];
          const rowH = Math.max(24, Math.max(...rowTextHeights) + 12);
          if (curY + rowH > doc.page.height - doc.page.margins.bottom) {
            doc.addPage();
            curY = doc.y;
          }

          doc
            .strokeColor('#E5E7EB')
            .lineWidth(0.6)
            .moveTo(leftX, curY + rowH)
            .lineTo(leftX + pageWidth, curY + rowH)
            .stroke();

          doc.font(style.headingFont).fontSize(8.6).fillColor('#111827');
          doc.text(degreeLabel || '-', colX[0] + 5, curY + 6, { width: colWidths[0] - 10 });
          doc.font(style.bodyFont).fontSize(8.6).fillColor('#1F2937');
          doc.text(instLabel || '-', colX[1] + 5, curY + 6, { width: colWidths[1] - 10 });
          doc.text(item.cgpa || '-', colX[2] + 5, curY + 6, {
            width: colWidths[2] - 10,
            align: 'center',
          });
          doc.text(yearLabel || '-', colX[3] + 5, curY + 6, {
            width: colWidths[3] - 10,
            align: 'center',
          });
          curY += rowH;
        }
        doc.y = curY + 6;
      } else if (key === 'skills' && content.skills.length > 0) {
        drawSectionHeading(SECTION_LABELS.skills);
        doc
          .font(style.bodyFont)
          .fontSize(9.5)
          .fillColor('#1F2937')
          .text(content.skills.join('  •  '), leftX, doc.y, {
            width: pageWidth,
            lineGap: 3.5,
          });
      } else if (key === 'certifications' && content.certifications.length > 0) {
        drawSectionHeading(SECTION_LABELS.certifications);
        for (const item of content.certifications) {
          ensureSpace(26);
          const line = [item.name, item.issuer, item.date].filter(Boolean).join(' — ');
          doc
            .font(style.bodyFont)
            .fontSize(9.4)
            .fillColor('#1F2937')
            .text(`• ${line}`, leftX, doc.y, { width: pageWidth, lineGap: 2.5 });
          doc.moveDown(0.2);
        }
      } else if (key === 'achievements' && content.achievements.length > 0) {
        drawSectionHeading(SECTION_LABELS.achievements);
        for (const item of content.achievements) {
          ensureSpace(30);
          doc
            .font(style.headingFont)
            .fontSize(9.6)
            .fillColor('#111827')
            .text(`• ${item.title}`, leftX, doc.y, { width: pageWidth });
          if (item.description.trim()) {
            doc
              .font(style.bodyFont)
              .fontSize(9.2)
              .fillColor('#374151')
              .text(`  ${item.description.trim()}`, leftX, doc.y + 1, {
                width: pageWidth,
                lineGap: 2.2,
              });
          }
          doc.moveDown(0.25);
        }
      } else if (key === 'languages' && content.languages.length > 0) {
        drawSectionHeading(SECTION_LABELS.languages);
        const line = content.languages
          .map((l) => (l.proficiency ? `${l.name} (${l.proficiency})` : l.name))
          .filter(Boolean)
          .join('  •  ');
        doc
          .font(style.bodyFont)
          .fontSize(9.5)
          .fillColor('#1F2937')
          .text(line, leftX, doc.y, { width: pageWidth, lineGap: 3 });
      }
    }

    doc.end();
  });

  const safeTitle = (resume.title || 'resume')
    .replace(/[^a-zA-Z0-9-_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);

  return {
    buffer,
    filename: `${safeTitle || 'resume'}.pdf`,
  };
}
