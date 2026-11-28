import { Document, Font, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { Profile, TemplateId } from "@/types/builder";

Font.registerHyphenationCallback((word: string) => [word]);

function makeStyles(template: TemplateId) {
  const modern = template === "modern";
  const font = modern ? "Helvetica" : "Times-Roman";
  const bold = modern ? "Helvetica-Bold" : "Times-Bold";
  const italic = modern ? "Helvetica-Oblique" : "Times-Italic";
  return StyleSheet.create({
    page: {
      fontFamily: font,
      fontSize: 10.5,
      color: "#111111",
      paddingTop: 36,
      paddingBottom: 32,
      paddingHorizontal: modern ? 40 : 52,
      lineHeight: 1.25,
    },
    name: {
      fontFamily: bold,
      fontSize: modern ? 18 : 15,
      textAlign: modern ? "left" : "center",
      textTransform: modern ? "none" : "uppercase",
      letterSpacing: modern ? 0 : 1.4,
      marginBottom: 3,
    },
    contact: {
      fontSize: 9.5,
      textAlign: modern ? "left" : "center",
      marginBottom: 10,
      color: "#222222",
    },
    rule: { borderBottomWidth: modern ? 1.5 : 0.6, borderBottomColor: "#111111", marginBottom: 8 },
    section: { marginBottom: 8 },
    heading: {
      fontFamily: bold,
      fontSize: 10.5,
      textTransform: "uppercase",
      letterSpacing: 1.1,
      borderBottomWidth: 0.6,
      borderBottomColor: "#111111",
      paddingBottom: 1,
      marginBottom: 4,
    },
    row: { flexDirection: "row", justifyContent: "space-between", marginBottom: 1 },
    strong: { fontFamily: bold, fontSize: 10.5 },
    italic: { fontFamily: italic, fontSize: 10.5 },
    muted: { fontSize: 10, textAlign: "right" },
    body: { fontSize: 10.5, lineHeight: 1.3, marginBottom: 2 },
    bulletRow: { flexDirection: "row", paddingLeft: 8, marginBottom: 1 },
    dot: { width: 10, fontSize: 10.5 },
    bullet: { flex: 1, fontSize: 10.5, lineHeight: 1.28 },
    block: { marginBottom: 6 },
  });
}

function contactLine(profile: Profile): string {
  const c = profile.contact;
  return [c.location, c.email, c.phone, c.linkedinUrl, c.githubUrl, c.portfolioUrl].map((s) => s.trim()).filter(Boolean).join("  |  ");
}

export function ProfileDocument({ profile, template }: { profile: Profile; template: TemplateId }) {
  const styles = makeStyles(template);
  return (
    <Document title={`${profile.contact.fullName || "Resume"}`} author={profile.contact.fullName || ""}>
      <Page size="LETTER" style={styles.page}>
        <Text style={styles.name}>{profile.contact.fullName || "Name"}</Text>
        {contactLine(profile) ? <Text style={styles.contact}>{contactLine(profile)}</Text> : null}
        {template === "modern" ? <View style={styles.rule} /> : null}
        {profile.summary ? (
          <View style={styles.section}>
            <Text style={styles.heading}>Summary</Text>
            <Text style={styles.body}>{profile.summary}</Text>
          </View>
        ) : null}
        {profile.experiences.length ? (
          <View style={styles.section}>
            <Text style={styles.heading}>Experience</Text>
            {profile.experiences.map((exp) => (
              <View key={exp.id} style={styles.block} wrap={false}>
                <View style={styles.row}>
                  <Text style={styles.strong}>{exp.company}</Text>
                  <Text style={styles.muted}>{exp.location}</Text>
                </View>
                <View style={styles.row}>
                  <Text style={styles.italic}>{exp.title}</Text>
                  <Text style={styles.muted}>{[exp.startDate, exp.endDate || "Present"].filter(Boolean).join(" – ")}</Text>
                </View>
                {exp.bullets.map((bullet, index) => (
                  <View key={index} style={styles.bulletRow}>
                    <Text style={styles.dot}>•</Text>
                    <Text style={styles.bullet}>{bullet}</Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        ) : null}
        {profile.education.length ? (
          <View style={styles.section}>
            <Text style={styles.heading}>Education</Text>
            {profile.education.map((edu) => (
              <View key={edu.id} style={styles.block} wrap={false}>
                <View style={styles.row}>
                  <Text style={styles.strong}>{edu.institution}</Text>
                  <Text style={styles.muted}>{edu.location}</Text>
                </View>
                <View style={styles.row}>
                  <Text style={styles.italic}>{edu.degree}</Text>
                  <Text style={styles.muted}>{edu.graduationDate}</Text>
                </View>
                {edu.gpa ? <Text style={styles.body}>GPA: {edu.gpa}</Text> : null}
                {edu.honors.map((honor, index) => (
                  <Text key={index} style={styles.body}>{honor}</Text>
                ))}
              </View>
            ))}
          </View>
        ) : null}
        {profile.skills.some((group) => group.items.length) ? (
          <View style={styles.section}>
            <Text style={styles.heading}>Skills</Text>
            {profile.skills.filter((group) => group.items.length).map((group, index) => (
              <Text key={index} style={styles.body}>
                <Text style={styles.strong}>{group.label}: </Text>
                {group.items.join(", ")}
              </Text>
            ))}
          </View>
        ) : null}
        {profile.projects.length ? (
          <View style={styles.section}>
            <Text style={styles.heading}>Projects</Text>
            {profile.projects.map((project) => (
              <View key={project.id} style={styles.block} wrap={false}>
                <Text style={styles.strong}>{project.name}</Text>
                {project.technologies.length ? <Text style={styles.italic}>{project.technologies.join(", ")}</Text> : null}
                {project.bullets.map((bullet, index) => (
                  <View key={index} style={styles.bulletRow}>
                    <Text style={styles.dot}>•</Text>
                    <Text style={styles.bullet}>{bullet}</Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        ) : null}
        {profile.certifications.length ? (
          <View style={styles.section}>
            <Text style={styles.heading}>Achievements</Text>
            {profile.certifications.map((item, index) => (
              <View key={index} style={styles.bulletRow}>
                <Text style={styles.dot}>•</Text>
                <Text style={styles.bullet}>{item}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {profile.extras.map((section) => (
          <View key={section.id} style={styles.section}>
            <Text style={styles.heading}>{section.heading}</Text>
            {section.entries.map((entry) => (
              <View key={entry.id} style={styles.block} wrap={false}>
                {entry.title ? <Text style={styles.strong}>{entry.title}</Text> : null}
                {entry.bullets.map((bullet, index) => (
                  <View key={index} style={styles.bulletRow}>
                    <Text style={styles.dot}>•</Text>
                    <Text style={styles.bullet}>{bullet}</Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        ))}
      </Page>
    </Document>
  );
}
