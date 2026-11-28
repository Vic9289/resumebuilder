import { ProfileDocument } from "@/components/pdf/profile-document";
import { renderPdfWithRetry } from "@/lib/pdf-render";
import type { Profile, TemplateId } from "@/types/builder";

export function renderProfilePdf(profile: Profile, template: TemplateId): Promise<Buffer> {
  return renderPdfWithRetry(<ProfileDocument profile={profile} template={template} />);
}
