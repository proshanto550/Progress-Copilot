import type {
  ResumeContent,
  ResumeSectionKey,
  ResumeTemplate,
} from '../../lib/types';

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

export function ResumePreview({
  title,
  template,
  content,
}: {
  title: string;
  template: ResumeTemplate;
  content: ResumeContent;
}) {
  const p = content.personalInfo;
  const contacts = [p.email, p.phone, p.address, p.linkedin, p.github, p.website].filter(
    Boolean,
  );
  const order =
    content.sectionOrder && content.sectionOrder.length > 0
      ? content.sectionOrder
      : DEFAULT_ORDER;

  const isClassic = template === 'CLASSIC';
  const isModern = template === 'MODERN';
  const isMinimal = template === 'MINIMAL';

  const headingCls = isModern
    ? 'text-[11px] font-bold uppercase tracking-[0.12em] text-indigo-700 border-b-2 border-indigo-600 pb-0.5 mb-2'
    : isClassic
      ? 'text-[11px] font-bold uppercase tracking-[0.12em] text-gray-900 border-b border-gray-800 pb-0.5 mb-2'
      : 'text-[11px] font-bold uppercase tracking-[0.14em] text-gray-900 border-b border-gray-300 pb-0.5 mb-2';

  return (
    <div
      className={[
        'mx-auto w-full max-w-[794px] bg-white text-gray-900 shadow-lg rounded-lg p-7 sm:p-10 border border-gray-200 min-h-[700px]',
        isClassic ? 'font-serif' : 'font-sans',
      ].join(' ')}
    >
      {/* ───── Header ───── */}
      <header
        className={[
          'mb-5',
          isModern ? 'border-l-4 border-indigo-600 pl-3.5' : '',
          isClassic ? 'text-center' : 'text-left',
        ].join(' ')}
      >
        <h1
          className={[
            'font-extrabold text-gray-900 leading-tight',
            isClassic ? 'text-[26px]' : isMinimal ? 'text-[23px]' : 'text-[25px]',
          ].join(' ')}
        >
          {p.fullName || title || 'Your Name'}
        </h1>
        {p.jobTitle && (
          <p
            className={[
              'text-sm mt-0.5 font-medium',
              isModern ? 'text-indigo-700' : 'text-gray-600',
            ].join(' ')}
          >
            {p.jobTitle}
          </p>
        )}
        {contacts.length > 0 && (
          <p className="mt-1.5 text-[11px] text-gray-600 leading-relaxed break-words">
            {contacts.join('  •  ')}
          </p>
        )}
      </header>

      {/* ───── Ordered Sections ───── */}
      <div className="space-y-6">
        {order.map((key) => {
          if (key === 'summary' && content.summary.trim()) {
            return (
              <section key={key}>
                <h2 className={headingCls}>{SECTION_LABELS.summary}</h2>
                <p className="text-[12px] text-gray-800 leading-[1.65] whitespace-pre-line">
                  {content.summary.trim()}
                </p>
              </section>
            );
          }

          if (key === 'experience' && content.experience.length > 0) {
            return (
              <section key={key}>
                <h2 className={headingCls}>{SECTION_LABELS.experience}</h2>
                <div className="space-y-2.5">
                  {content.experience.map((item) => {
                    const dates = [item.startDate, item.endDate].filter(Boolean).join(' – ');
                    return (
                      <div key={item.id}>
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <h3 className="text-[12.5px] font-bold text-gray-900">
                            {[item.role, item.company].filter(Boolean).join(' — ') ||
                              'Role'}
                          </h3>
                          {(item.location || dates) && (
                            <span className="text-[11px] text-gray-500">
                              {[item.location, dates].filter(Boolean).join(' | ')}
                            </span>
                          )}
                        </div>
                        {item.description.trim() && (
                          <p className="mt-0.5 text-[11.5px] text-gray-800 leading-relaxed whitespace-pre-line">
                            {item.description.trim()}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          }

          if (key === 'projects' && content.projects.length > 0) {
            return (
              <section key={key}>
                <h2 className={headingCls}>{SECTION_LABELS.projects}</h2>
                <div className="space-y-2">
                  {content.projects.map((item) => (
                    <div key={item.id}>
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="text-[12.5px] font-bold text-gray-900">
                          {item.name || 'Project'}
                          {item.technologies && (
                            <span className="font-normal text-gray-600">
                              {' '}
                              ({item.technologies})
                            </span>
                          )}
                        </h3>
                        {item.link && (
                          <span
                            className={[
                              'text-[10.5px] truncate max-w-[200px]',
                              isModern ? 'text-indigo-600' : 'text-gray-600',
                            ].join(' ')}
                          >
                            {item.link}
                          </span>
                        )}
                      </div>
                      {item.description.trim() && (
                        <p className="mt-0.5 text-[11.5px] text-gray-800 leading-relaxed whitespace-pre-line">
                          {item.description.trim()}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            );
          }

          if (key === 'education' && content.education.length > 0) {
            return (
              <section key={key}>
                <h2 className={headingCls}>{SECTION_LABELS.education}</h2>
                <div className="overflow-hidden rounded border border-gray-200">
                  <table className="w-full border-collapse text-[11px]">
                    <thead>
                      <tr className={isModern ? 'bg-indigo-50 text-gray-900' : 'bg-gray-100 text-gray-900'}>
                        <th className="text-left font-bold px-2.5 py-1.5 border-b border-gray-200">
                          Degree / Course
                        </th>
                        <th className="text-left font-bold px-2.5 py-1.5 border-b border-gray-200">
                          Institution / Board
                        </th>
                        <th className="text-center font-bold px-2 py-1.5 border-b border-gray-200 whitespace-nowrap">
                          CGPA / GPA
                        </th>
                        <th className="text-center font-bold px-2 py-1.5 border-b border-gray-200 whitespace-nowrap">
                          Year
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {content.education.map((item) => {
                        const degreeLabel = [
                          item.level && item.level !== 'UNIVERSITY' && item.level !== 'OTHER'
                            ? item.level
                            : '',
                          item.degree,
                        ]
                          .filter(Boolean)
                          .join(' — ');
                        const instLabel = [item.institution, item.board]
                          .filter(Boolean)
                          .join(' • ');
                        const yearLabel = [item.startDate, item.endDate]
                          .filter(Boolean)
                          .join(' – ');
                        return (
                          <tr key={item.id} className="border-b last:border-b-0 border-gray-200">
                            <td className="px-2.5 py-1.5 font-semibold text-gray-900 align-top">
                              {degreeLabel || '—'}
                              {item.details.trim() && (
                                <div className="font-normal text-[10px] text-gray-600 mt-0.5">
                                  {item.details.trim()}
                                </div>
                              )}
                            </td>
                            <td className="px-2.5 py-1.5 text-gray-800 align-top">
                              {instLabel || '—'}
                            </td>
                            <td className="px-2 py-1.5 text-center text-gray-800 align-top whitespace-nowrap">
                              {item.cgpa || '—'}
                            </td>
                            <td className="px-2 py-1.5 text-center text-gray-700 align-top whitespace-nowrap">
                              {yearLabel || '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            );
          }

          if (key === 'skills' && content.skills.length > 0) {
            return (
              <section key={key}>
                <h2 className={headingCls}>{SECTION_LABELS.skills}</h2>
                <p className="text-[11.5px] text-gray-800 leading-relaxed">
                  {content.skills.join('  •  ')}
                </p>
              </section>
            );
          }

          if (key === 'certifications' && content.certifications.length > 0) {
            return (
              <section key={key}>
                <h2 className={headingCls}>{SECTION_LABELS.certifications}</h2>
                <ul className="space-y-1 text-[11.5px] text-gray-800">
                  {content.certifications.map((c) => (
                    <li key={c.id}>
                      • {[c.name, c.issuer, c.date].filter(Boolean).join(' — ')}
                    </li>
                  ))}
                </ul>
              </section>
            );
          }

          if (key === 'achievements' && content.achievements.length > 0) {
            return (
              <section key={key}>
                <h2 className={headingCls}>{SECTION_LABELS.achievements}</h2>
                <ul className="space-y-1 text-[11.5px] text-gray-800">
                  {content.achievements.map((a) => (
                    <li key={a.id}>
                      <span className="font-semibold">• {a.title}</span>
                      {a.description.trim() && (
                        <span className="text-gray-700"> — {a.description.trim()}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            );
          }

          if (key === 'languages' && content.languages.length > 0) {
            return (
              <section key={key}>
                <h2 className={headingCls}>{SECTION_LABELS.languages}</h2>
                <p className="text-[11.5px] text-gray-800">
                  {content.languages
                    .map((l) => (l.proficiency ? `${l.name} (${l.proficiency})` : l.name))
                    .filter(Boolean)
                    .join('  •  ')}
                </p>
              </section>
            );
          }

          return null;
        })}
      </div>
    </div>
  );
}
