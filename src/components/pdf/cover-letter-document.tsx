import { Document, Page, View, Text, StyleSheet } from "@react-pdf/renderer";
import type { CoverLetter } from "@/types/resume";

const FONT_FAMILY = "Helvetica";
const FONT_FAMILY_BOLD = "Helvetica-Bold";

const COLORS = {
  text: "#1a1a1a",
  secondary: "#444444",
};

const styles = StyleSheet.create({
  page: {
    fontFamily: FONT_FAMILY,
    fontSize: 11,
    color: COLORS.text,
    paddingTop: 54,
    paddingBottom: 54,
    paddingLeft: 54,
    paddingRight: 54,
    lineHeight: 1.5,
  },
  date: {
    fontSize: 11,
    marginBottom: 24,
  },
  greeting: {
    fontSize: 11,
    marginBottom: 16,
  },
  paragraph: {
    fontSize: 11,
    lineHeight: 1.5,
    marginBottom: 12,
  },
  closing: {
    fontSize: 11,
    marginTop: 16,
    marginBottom: 4,
  },
  candidateName: {
    fontFamily: FONT_FAMILY_BOLD,
    fontSize: 11,
    marginTop: 24,
  },
});

function formatDate(): string {
  const now = new Date();
  const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  return `${months[now.getMonth()]} ${now.getDate()}, ${now.getFullYear()}`;
}

export function CoverLetterDocument({ coverLetter }: { coverLetter: CoverLetter }) {
  return (
    <Document
      title={`${coverLetter.candidateName} - ${coverLetter.jobTitle} Cover Letter`}
      author={coverLetter.candidateName}
    >
      <Page size="LETTER" style={styles.page}>
        <Text style={styles.date}>{formatDate()}</Text>

        <Text style={styles.greeting}>
          Dear {coverLetter.contactName},
        </Text>

        {coverLetter.paragraphs.map((paragraph, i) => (
          <Text key={i} style={styles.paragraph}>
            {paragraph}
          </Text>
        ))}

        <View>
          <Text style={styles.closing}>Sincerely,</Text>
          <Text style={styles.candidateName}>{coverLetter.candidateName}</Text>
        </View>
      </Page>
    </Document>
  );
}
