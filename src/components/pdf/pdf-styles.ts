import { StyleSheet, Font } from "@react-pdf/renderer";

// Disable hyphenation - ATS cannot parse split words
Font.registerHyphenationCallback((word: string) => [word]);

const FONT = "Times-Roman";
const FONT_BOLD = "Times-Bold";
const FONT_ITALIC = "Times-Italic";

const C = {
  text: "#111111",
  secondary: "#333333",
  muted: "#555555",
  border: "#888888",
};

// Consistent spacing scale (in points)
const SP = {
  xs: 1.5,
  sm: 2.5,
  md: 4,
  lg: 6,
  xl: 8,
  xxl: 11,
};

export const styles = StyleSheet.create({
  // Page
  page: {
    fontFamily: FONT,
    fontSize: 10.5,
    color: C.text,
    paddingTop: 36,
    paddingBottom: 26,
    paddingLeft: 54,
    paddingRight: 54,
    lineHeight: 1.12,
  },

  // Header - name + contact
  headerBlock: {
    marginBottom: SP.xl,
    width: "100%",
  },
  name: {
    width: "100%",
    fontFamily: FONT_BOLD,
    fontSize: 15,
    textAlign: "center",
    textTransform: "uppercase",
    lineHeight: 1.1,
    marginBottom: 3,
    letterSpacing: 1.6,
  },
  contactLine: {
    width: "100%",
    fontSize: 9.5,
    textAlign: "center",
    color: C.text,
    lineHeight: 1.3,
  },

  // Section wrapper
  section: {
    marginBottom: 5,
  },

  // Section header (EXPERIENCE, SKILLS, etc.)
  sectionHeader: {
    fontFamily: FONT_BOLD,
    fontSize: 10.5,
    textTransform: "uppercase",
    borderBottomWidth: 0.5,
    borderBottomColor: C.text,
    borderBottomStyle: "solid",
    paddingBottom: 1,
    marginBottom: SP.sm,
    letterSpacing: 1.4,
  },

  // Entry header row (title + date)
  entryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: SP.xs,
  },
  // Second entry row (position + dates) needs breathing room before bullets
  entryRowSecond: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: SP.xs,
  },
  entryTitle: {
    fontFamily: FONT_BOLD,
    fontSize: 10.5,
    color: C.text,
    textDecoration: "none",
  },
  entryDate: {
    fontSize: 10.5,
    color: C.text,
    textAlign: "right",
    flexShrink: 0,
  },

  // Entry subtitle (italic position/degree on second row)
  entrySubtitle: {
    fontFamily: FONT_ITALIC,
    fontSize: 10.5,
    color: C.text,
  },

  // Bullet points - hanging indent (bullet + text in flex row)
  bulletRow: {
    flexDirection: "row",
    paddingLeft: 14,
    marginBottom: 1,
  },
  bulletDot: {
    fontSize: 10.5,
    width: 10,
    lineHeight: 1.18,
  },
  bulletText: {
    flex: 1,
    fontSize: 10.5,
    lineHeight: 1.18,
  },

  // Entry block spacing (between experience entries, project entries, etc.)
  entryBlock: {
    marginBottom: SP.md,
  },

  // Skills
  skillRow: {
    fontSize: 10.5,
    marginBottom: SP.xs,
    lineHeight: 1.22,
  },
  skillLabel: {
    fontFamily: FONT_BOLD,
    fontSize: 10.5,
  },
  skillValue: {
    fontSize: 10.5,
  },

  // Education detail (GPA fallback; coursework uses bullet rows)
  educationDetail: {
    fontSize: 10.5,
    color: C.text,
    marginBottom: SP.xs,
    paddingLeft: 12,
  },

  // Summary body text
  bodyText: {
    fontSize: 10.5,
    lineHeight: 1.35,
    marginBottom: 0,
  },

  // Certifications
  certificationText: {
    fontSize: 10.5,
    lineHeight: 1.3,
  },

  // Project tech tags
  projectTech: {
    fontFamily: FONT_ITALIC,
    fontSize: 10.5,
    color: C.text,
  },
  projectUrl: {
    fontSize: 9,
    color: C.muted,
  },
});
