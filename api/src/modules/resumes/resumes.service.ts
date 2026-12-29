import crypto from 'crypto';
import PDFDocument from 'pdfkit';
import { prisma } from '../../lib/prisma';
import { badRequest, notFound } from '../../lib/errors';
import { generateStructuredJson } from '../ai/ai.service';
import {
  aiTextResultSchema,
  resumeContentSchema,
  SECTION_KEYS,
  type AiImproveInput,
  type CreateResumeInput,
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

/**
 * Retrieve ONLY real, existing profile information for the authenticated user.
 * Never invents missing education, experience, skills, or certifications.
 */
export async function getProfileSeed(userId: string): Promise<ResumeContent> {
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
    jobTitle: user.role || user.employmentRole || '',
    email: user.email || '',
    phone: user.mobileNumber || user.whatsapp || '',
    address: addressParts.join(', '),
    linkedin: '',
    github: githubMatch ? `https://github.com/${githubMatch[1]}` : '',
    website: '',
  };

  // Seed education from structured Education records, or fallback scalar fields
  if (user.educations.length > 0) {
    content.education = user.educations.map((ed) => ({
      id: makeId(),
      degree: [ed.examDegreeTitle, ed.educationLevel].filter(Boolean).join(' — '),
      institution: ed.institutionName || '',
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
    }));
  } else if (user.university || user.education || user.degree) {
    content.education = [
      {
        id: makeId(),
        degree: user.degree || user.education || '',
        institution: user.university || '',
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

  // If user has a scalar experience string, seed one editable entry ONLY when non-empty
  if (user.experience && user.experience.trim().length > 0) {
    content.experience = [
      {
        id: makeId(),
        role: user.role || user.employmentRole || '',
        company: '',
        location: '',
        startDate: '',
        endDate: '',
        description: user.experience.trim(),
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
      ? await getProfileSeed(userId)
      : emptyContent();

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
      ensureSpace(40);
      doc.moveDown(0.55);
      doc
        .font(style.headingFont)
        .fontSize(10.5)
        .fillColor(style.accent)
        .text(title, leftX, doc.y, { width: pageWidth, characterSpacing: 0.8 });
      const lineY = doc.y + 1.5;
      doc
        .strokeColor(template === 'MINIMAL' ? '#D1D5DB' : style.accent)
        .lineWidth(style.ruleWidth)
        .moveTo(leftX, lineY)
        .lineTo(leftX + pageWidth, lineY)
        .stroke();
      doc.moveDown(0.35);
      doc.font(style.bodyFont).fontSize(9.5).fillColor('#1F2937');
    };

    // ───── Header ─────
    const p = content.personalInfo;
    if (template === 'MODERN') {
      doc
        .rect(leftX, doc.y, 4, 42)
        .fill(style.accent);
      const nameX = leftX + 12;
      doc
        .font(style.headingFont)
        .fontSize(20)
        .fillColor('#111827')
        .text(p.fullName || resume.title, nameX, doc.y, { width: pageWidth - 12 });
      if (p.jobTitle) {
        doc
          .font(style.bodyFont)
          .fontSize(10.5)
          .fillColor(style.accent)
          .text(p.jobTitle, nameX, doc.y, { width: pageWidth - 12 });
      }
    } else {
      doc
        .font(style.headingFont)
        .fontSize(template === 'CLASSIC' ? 21 : 19)
        .fillColor('#111827')
        .text(p.fullName || resume.title, leftX, doc.y, {
          width: pageWidth,
          align: style.headerAlign,
        });
      if (p.jobTitle) {
        doc
          .font(style.bodyFont)
          .fontSize(10.5)
          .fillColor('#4B5563')
          .text(p.jobTitle, leftX, doc.y, {
            width: pageWidth,
            align: style.headerAlign,
          });
      }
    }

    const contacts = [p.email, p.phone, p.address, p.linkedin, p.github, p.website].filter(Boolean);
    if (contacts.length > 0) {
      doc.moveDown(0.25);
      doc
        .font(style.bodyFont)
        .fontSize(8.5)
        .fillColor('#4B5563')
        .text(contacts.join('  •  '), leftX, doc.y, {
          width: pageWidth,
          align: style.headerAlign,
        });
    }

    doc.moveDown(0.35);

    const order: SectionKey[] =
      content.sectionOrder && content.sectionOrder.length > 0
        ? content.sectionOrder
        : [...SECTION_KEYS];

    for (const key of order) {
      if (key === 'summary' && content.summary.trim()) {
        drawSectionHeading(SECTION_LABELS.summary);
        doc
          .font(style.bodyFont)
          .fontSize(9.5)
          .fillColor('#1F2937')
          .text(content.summary.trim(), leftX, doc.y, {
            width: pageWidth,
            lineGap: 2,
          });
      } else if (key === 'experience' && content.experience.length > 0) {
        drawSectionHeading(SECTION_LABELS.experience);
        for (const item of content.experience) {
          ensureSpace(45);
          const heading = [item.role, item.company].filter(Boolean).join(' — ');
          const meta = [
            item.location,
            [item.startDate, item.endDate].filter(Boolean).join(' – '),
          ]
            .filter(Boolean)
            .join(' | ');
          doc
            .font(style.headingFont)
            .fontSize(10)
            .fillColor('#111827')
            .text(heading || 'Role', leftX, doc.y, { width: pageWidth });
          if (meta) {
            doc
              .font(style.bodyFont)
              .fontSize(8.5)
              .fillColor('#6B7280')
              .text(meta, leftX, doc.y, { width: pageWidth });
          }
          if (item.description.trim()) {
            doc
              .font(style.bodyFont)
              .fontSize(9.3)
              .fillColor('#1F2937')
              .text(item.description.trim(), leftX, doc.y + 1, {
                width: pageWidth,
                lineGap: 1.5,
              });
          }
          doc.moveDown(0.35);
        }
      } else if (key === 'projects' && content.projects.length > 0) {
        drawSectionHeading(SECTION_LABELS.projects);
        for (const item of content.projects) {
          ensureSpace(40);
          const titleLine = item.technologies
            ? `${item.name} (${item.technologies})`
            : item.name;
          doc
            .font(style.headingFont)
            .fontSize(10)
            .fillColor('#111827')
            .text(titleLine || 'Project', leftX, doc.y, { width: pageWidth });
          if (item.link) {
            doc
              .font(style.bodyFont)
              .fontSize(8.2)
              .fillColor(style.accent)
              .text(item.link, leftX, doc.y, { width: pageWidth });
          }
          if (item.description.trim()) {
            doc
              .font(style.bodyFont)
              .fontSize(9.3)
              .fillColor('#1F2937')
              .text(item.description.trim(), leftX, doc.y + 1, {
                width: pageWidth,
                lineGap: 1.5,
              });
          }
          doc.moveDown(0.3);
        }
      } else if (key === 'education' && content.education.length > 0) {
        drawSectionHeading(SECTION_LABELS.education);
        for (const item of content.education) {
          ensureSpace(36);
          const line = [item.degree, item.institution].filter(Boolean).join(' — ');
          const meta = [
            item.location,
            [item.startDate, item.endDate].filter(Boolean).join(' – '),
          ]
            .filter(Boolean)
            .join(' | ');
          doc
            .font(style.headingFont)
            .fontSize(10)
            .fillColor('#111827')
            .text(line || 'Education', leftX, doc.y, { width: pageWidth });
          if (meta) {
            doc
              .font(style.bodyFont)
              .fontSize(8.5)
              .fillColor('#6B7280')
              .text(meta, leftX, doc.y, { width: pageWidth });
          }
          if (item.details.trim()) {
            doc
              .font(style.bodyFont)
              .fontSize(9)
              .fillColor('#374151')
              .text(item.details.trim(), leftX, doc.y, { width: pageWidth });
          }
          doc.moveDown(0.25);
        }
      } else if (key === 'skills' && content.skills.length > 0) {
        drawSectionHeading(SECTION_LABELS.skills);
        doc
          .font(style.bodyFont)
          .fontSize(9.5)
          .fillColor('#1F2937')
          .text(content.skills.join('  •  '), leftX, doc.y, {
            width: pageWidth,
            lineGap: 2,
          });
      } else if (key === 'certifications' && content.certifications.length > 0) {
        drawSectionHeading(SECTION_LABELS.certifications);
        for (const item of content.certifications) {
          ensureSpace(24);
          const line = [item.name, item.issuer, item.date].filter(Boolean).join(' — ');
          doc
            .font(style.bodyFont)
            .fontSize(9.3)
            .fillColor('#1F2937')
            .text(`• ${line}`, leftX, doc.y, { width: pageWidth });
        }
      } else if (key === 'achievements' && content.achievements.length > 0) {
        drawSectionHeading(SECTION_LABELS.achievements);
        for (const item of content.achievements) {
          ensureSpace(28);
          doc
            .font(style.headingFont)
            .fontSize(9.5)
            .fillColor('#111827')
            .text(`• ${item.title}`, leftX, doc.y, { width: pageWidth });
          if (item.description.trim()) {
            doc
              .font(style.bodyFont)
              .fontSize(9)
              .fillColor('#374151')
              .text(`  ${item.description.trim()}`, leftX, doc.y, {
                width: pageWidth,
              });
          }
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
          .text(line, leftX, doc.y, { width: pageWidth });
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
