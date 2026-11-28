import type { ReactNode } from "react";
import type { Profile, TemplateId } from "@/types/builder";

function contactBits(profile: Profile): string[] {
  const c = profile.contact;
  return [c.location, c.email, c.phone, c.linkedinUrl, c.githubUrl, c.portfolioUrl].map((s) => s.trim()).filter(Boolean);
}

export function ResumePaper({ profile, template }: { profile: Profile; template: TemplateId }) {
  const modern = template === "modern";
  const empty =
    !profile.contact.fullName &&
    !profile.summary &&
    profile.experiences.length === 0 &&
    profile.education.length === 0 &&
    profile.projects.length === 0;
  if (empty) {
    return <p className="text-sm text-neutral-500">Your resume preview will appear here as you type or import a file.</p>;
  }
  return (
    <article className={`${modern ? "font-sans" : "font-serif"} text-[13px] leading-snug text-neutral-900`}>
      <h2 className={`text-xl font-bold ${modern ? "text-left tracking-tight" : "text-center uppercase tracking-[0.14em]"}`}>
        {profile.contact.fullName || "Name"}
      </h2>
      {contactBits(profile).length ? (
        <p className={`mt-1 text-[11px] text-neutral-700 ${modern ? "text-left" : "text-center"}`}>{contactBits(profile).join("  |  ")}</p>
      ) : null}
      {modern ? <div className="mt-3 border-b-2 border-neutral-900" /> : null}
      {profile.summary ? <Section title="Summary"><p>{profile.summary}</p></Section> : null}
      {profile.experiences.length ? (
        <Section title="Experience">
          {profile.experiences.map((exp) => (
            <div key={exp.id} className="mb-3">
              <div className="flex justify-between gap-3">
                <span className="font-bold">{exp.company}</span>
                <span>{exp.location}</span>
              </div>
              <div className="flex justify-between gap-3 italic">
                <span>{exp.title}</span>
                <span className="not-italic">{[exp.startDate, exp.endDate || "Present"].filter(Boolean).join(" – ")}</span>
              </div>
              <ul className="mt-1 list-disc pl-4">
                {exp.bullets.map((bullet, index) => <li key={index}>{bullet}</li>)}
              </ul>
            </div>
          ))}
        </Section>
      ) : null}
      {profile.education.length ? (
        <Section title="Education">
          {profile.education.map((edu) => (
            <div key={edu.id} className="mb-2">
              <div className="flex justify-between gap-3 font-bold">
                <span>{edu.institution}</span>
                <span className="font-normal">{edu.location}</span>
              </div>
              <div className="flex justify-between gap-3 italic">
                <span>{edu.degree}</span>
                <span className="not-italic">{edu.graduationDate}</span>
              </div>
              {edu.gpa ? <p>GPA: {edu.gpa}</p> : null}
              {edu.honors.map((honor, index) => <p key={index}>{honor}</p>)}
            </div>
          ))}
        </Section>
      ) : null}
      {profile.skills.some((group) => group.items.length) ? (
        <Section title="Skills">
          {profile.skills.filter((group) => group.items.length).map((group, index) => (
            <p key={index}><span className="font-bold">{group.label}: </span>{group.items.join(", ")}</p>
          ))}
        </Section>
      ) : null}
      {profile.projects.length ? (
        <Section title="Projects">
          {profile.projects.map((project) => (
            <div key={project.id} className="mb-2">
              <p className="font-bold">{project.name}</p>
              {project.technologies.length ? <p className="italic">{project.technologies.join(", ")}</p> : null}
              <ul className="list-disc pl-4">{project.bullets.map((bullet, index) => <li key={index}>{bullet}</li>)}</ul>
            </div>
          ))}
        </Section>
      ) : null}
      {profile.certifications.length ? (
        <Section title="Achievements">
          <ul className="list-disc pl-4">{profile.certifications.map((item, index) => <li key={index}>{item}</li>)}</ul>
        </Section>
      ) : null}
      {profile.extras.map((section) => (
        <Section key={section.id} title={section.heading}>
          {section.entries.map((entry) => (
            <div key={entry.id} className="mb-2">
              {entry.title ? <p className="font-bold">{entry.title}</p> : null}
              <ul className="list-disc pl-4">{entry.bullets.map((bullet, index) => <li key={index}>{bullet}</li>)}</ul>
            </div>
          ))}
        </Section>
      ))}
    </article>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-4">
      <h3 className="border-b border-neutral-900 text-[11px] font-bold uppercase tracking-[0.12em]">{title}</h3>
      <div className="mt-1">{children}</div>
    </section>
  );
}
