import { Document, Page, View, Text, Link } from "@react-pdf/renderer";
import type {
  TailoredResume,
  TailoredExperience,
  TailoredProject,
  Education,
  ContactInfo,
  SkillCategory,
} from "@/types/resume";
import { SECTION_ORDER, type SectionKey } from "@/constants/role-config";
import { styles } from "./pdf-styles";

function contactLine(contact: ContactInfo): string {
  return [
    contact.location,
    contact.email,
    contact.phone,
    contact.linkedinUrl,
    contact.githubUrl,
    contact.portfolioUrl,
  ]
    .map((s) => (s || "").trim())
    .filter(Boolean)
    .join(" | ");
}

function Header({ contact }: { contact: ContactInfo }) {
  const line = contactLine(contact);
  const name = (contact.fullName || "").trim();
  return (
    <View style={styles.headerBlock}>
      {name ? <Text style={styles.name}>{name}</Text> : null}
      {line ? <Text style={styles.contactLine}>{line}</Text> : null}
    </View>
  );
}

function SectionTitle({ title }: { title: string }) {
  return <Text style={styles.sectionHeader}>{title}</Text>;
}

function SummarySection({ summary }: { summary: string }) {
  if (!summary) return null;
  return (
    <View style={styles.section}>
      <SectionTitle title="Summary" />
      <Text style={styles.bodyText}>{summary}</Text>
    </View>
  );
}

function Bullet({ children }: { children: string }) {
  return (
    <View style={styles.bulletRow}>
      <Text style={styles.bulletDot}>•</Text>
      <Text style={styles.bulletText}>{children}</Text>
    </View>
  );
}

function ExperienceEntry({ exp, isLast }: { exp: TailoredExperience; isLast: boolean }) {
  return (
    <View style={isLast ? undefined : styles.entryBlock}>
      <View style={styles.entryRow}>
        <Text style={styles.entryTitle}>{exp.company}</Text>
        {exp.location ? <Text style={styles.entryDate}>{exp.location}</Text> : null}
      </View>
      <View style={styles.entryRowSecond}>
        <Text style={styles.entrySubtitle}>{exp.title}</Text>
        <Text style={styles.entryDate}>
          {exp.startDate} – {exp.endDate || "Present"}
        </Text>
      </View>
      {(exp.bullets || []).map((b, i) => (
        <Bullet key={i}>{b}</Bullet>
      ))}
    </View>
  );
}

function ExperienceSection({ experiences }: { experiences: TailoredExperience[] }) {
  if (!experiences || experiences.length === 0) return null;
  return (
    <View style={styles.section}>
      <SectionTitle title="Experience" />
      {experiences.map((exp, i) => (
        <ExperienceEntry key={exp.originalId || i} exp={exp} isLast={i === experiences.length - 1} />
      ))}
    </View>
  );
}

function SkillLine({ label, items }: { label: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <Text style={styles.skillRow}>
      <Text style={styles.skillLabel}>{label}: </Text>
      <Text style={styles.skillValue}>{items.join(", ")}</Text>
    </Text>
  );
}

function SkillsSection({ skills }: { skills: SkillCategory[] }) {
  const filled = (skills || []).filter((c) => c && c.label && c.items && c.items.length > 0);
  if (filled.length === 0) return null;

  return (
    <View style={styles.section}>
      <SectionTitle title="Skills" />
      {filled.map((c, i) => (
        <SkillLine key={i} label={c.label} items={c.items} />
      ))}
    </View>
  );
}

function ProjectEntry({ project, isLast }: { project: TailoredProject; isLast: boolean }) {
  const href = project.url
    ? project.url.startsWith("http")
      ? project.url
      : `https://${project.url}`
    : null;
  return (
    <View style={isLast ? undefined : styles.entryBlock}>
      <View style={styles.entryRow}>
        {href ? (
          <Link src={href} style={styles.entryTitle}>
            {project.name}
          </Link>
        ) : (
          <Text style={styles.entryTitle}>{project.name}</Text>
        )}
      </View>
      {project.technologies.length > 0 ? (
        <View style={styles.entryRowSecond}>
          <Text style={styles.entrySubtitle}>{project.technologies.join(", ")}</Text>
        </View>
      ) : null}
      {(project.bullets || []).map((b, i) => (
        <Bullet key={i}>{b}</Bullet>
      ))}
    </View>
  );
}

function ProjectsSection({ projects }: { projects: TailoredProject[] }) {
  if (!projects || projects.length === 0) return null;
  return (
    <View style={styles.section}>
      <SectionTitle title="Projects" />
      {projects.map((p, i) => (
        <ProjectEntry key={p.originalId || i} project={p} isLast={i === projects.length - 1} />
      ))}
    </View>
  );
}

function EducationEntry({ edu, isLast }: { edu: Education; isLast: boolean }) {
  const hasDetails = Boolean(edu.gpa) || (edu.honors && edu.honors.length > 0);
  return (
    <View style={isLast ? undefined : styles.entryBlock}>
      <View style={styles.entryRow}>
        <Text style={styles.entryTitle}>{edu.institution}</Text>
        {edu.location ? <Text style={styles.entryDate}>{edu.location}</Text> : null}
      </View>
      <View style={hasDetails ? styles.entryRowSecond : styles.entryRow}>
        <Text style={styles.entrySubtitle}>{edu.degree}</Text>
        <Text style={styles.entryDate}>{edu.graduationDate}</Text>
      </View>
      {edu.gpa ? <Bullet>{`GPA: ${edu.gpa}`}</Bullet> : null}
      {edu.honors && edu.honors.length > 0
        ? edu.honors.map((h, i) => <Bullet key={i}>{h}</Bullet>)
        : null}
    </View>
  );
}

function EducationSection({ education }: { education: Education[] }) {
  if (!education || education.length === 0) return null;
  return (
    <View style={styles.section}>
      <SectionTitle title="Education" />
      {education.map((edu, i) => (
        <EducationEntry key={edu.id || i} edu={edu} isLast={i === education.length - 1} />
      ))}
    </View>
  );
}

function CertificationsSection({ certifications }: { certifications: string[] }) {
  if (!certifications || certifications.length === 0) return null;
  return (
    <View style={styles.section}>
      <SectionTitle title="Certifications" />
      {certifications.map((cert, i) => (
        <Bullet key={i}>{cert}</Bullet>
      ))}
    </View>
  );
}

function renderSection(key: SectionKey, resume: TailoredResume) {
  switch (key) {
    case "summary":
      return <SummarySection key={key} summary={resume.summary} />;
    case "experience":
      return <ExperienceSection key={key} experiences={resume.selectedExperiences} />;
    case "skills":
      return <SkillsSection key={key} skills={resume.skills} />;
    case "projects":
      return <ProjectsSection key={key} projects={resume.selectedProjects} />;
    case "education":
      return <EducationSection key={key} education={resume.selectedEducation} />;
    case "certifications":
      return <CertificationsSection key={key} certifications={resume.certifications} />;
    default:
      return null;
  }
}

export function ResumeDocument({ resume }: { resume: TailoredResume }) {
  const sectionOrder = SECTION_ORDER[resume.roleType];

  return (
    <Document
      title={`${resume.contact.fullName || "Resume"} - Resume`}
      author={resume.contact.fullName || ""}
    >
      <Page size="LETTER" style={styles.page}>
        <Header contact={resume.contact} />
        {sectionOrder.map((sectionKey) => renderSection(sectionKey, resume))}
      </Page>
    </Document>
  );
}
