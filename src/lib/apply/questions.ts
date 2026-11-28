import type { FieldOption, QuestionType, ScreeningQuestion } from "@/types/builder";
import type { Profile } from "@/types/builder";
import { load } from "cheerio";
import { uid } from "@/lib/text";

export interface QuestionDraftInput {
  label: string;
  fieldName: string;
  required?: boolean;
  type?: QuestionType;
  options?: FieldOption[];
}

const DEMOGRAPHIC = /gender|race|ethnic|veteran|disability|equal opportunity|pronoun|hispanic|protected veteran|demographic/i;
const SPONSOR = /sponsor|visa|immigration|work authorization|authorized to work|legally authorized|right to work/i;
const LEGAL = /privacy|acknowled|attest|consent|policy|candidate privacy/i;
const HEARD = /how did you hear|where did you hear|how did you learn/i;
const WHY = /why (do you|are you)|why .* join|what excites|interest in/i;
const WORKED_HERE = /previously (worked|employ)|ever worked|worked for|worked at/i;
const SALARY = /salary|compensation|pay expectation|desired pay/i;
const START = /start date|notice period|when can you start/i;
const YEARS = /years of (professional |work )?experience|how many years/i;

export function toOptions(values: unknown[]): FieldOption[] {
  const options: FieldOption[] = [];
  for (const value of values) {
    if (typeof value === "string" && value.trim()) {
      options.push({ label: value.trim(), value: value.trim() });
    } else if (value && typeof value === "object") {
      const row = value as { label?: unknown; value?: unknown; name?: unknown };
      const label = String(row.label ?? row.name ?? row.value ?? "").trim();
      const stored = String(row.value ?? row.label ?? "").trim();
      if (label) options.push({ label, value: stored || label });
    }
  }
  return options;
}

export function draftQuestion(
  input: QuestionDraftInput,
  profile: Profile,
  job: { company: string; title: string }
): ScreeningQuestion {
  const label = input.label.trim();
  const required = Boolean(input.required);
  let draft = "";
  let needsUser = false;
  let reason: string | undefined;

  const linkedin = /linkedin/i.test(label);
  const github = /github/i.test(label);
  const website = /website|portfolio|blog|other url/i.test(label);
  const phone = /phone/i.test(label);
  const location = /city|location|where (do you|are you)|based/i.test(label);
  const name = /^(full name|name|preferred name)$/i.test(label);

  if (DEMOGRAPHIC.test(label)) {
    needsUser = true;
    reason = "Demographic questions are left blank for you.";
  } else if (SPONSOR.test(label)) {
    needsUser = true;
    reason = "Work authorization has to be confirmed by you.";
  } else if (LEGAL.test(label)) {
    needsUser = true;
    reason = "Legal acknowledgements need your confirmation.";
  } else if (SALARY.test(label) || START.test(label)) {
    needsUser = true;
    reason = "Compensation and start date are left for you.";
  } else if (YEARS.test(label)) {
    draft = estimateYears(profile);
    needsUser = true;
    reason = draft
      ? "Estimated from the dates on your profile. Confirm it before submitting."
      : "Could not estimate years of experience from your dates.";
  } else if (WORKED_HERE.test(label)) {
    const worked = profile.experiences.some((exp) => exp.company.toLowerCase().includes(job.company.toLowerCase()));
    draft = worked ? "Yes" : "No";
    needsUser = true;
    reason = "Confirm whether you have worked at this company.";
  } else if (HEARD.test(label)) {
    draft = "Company careers page";
  } else if (WHY.test(label)) {
    const recent = profile.experiences[0];
    draft = recent
      ? `I am interested in the ${job.title} role at ${job.company}. My recent work as ${recent.title} at ${recent.company} is the closest match on my profile.`
      : `I am interested in the ${job.title} role at ${job.company}.`;
  } else if (linkedin) {
    draft = profile.contact.linkedinUrl;
    needsUser = required && !draft;
    if (needsUser) reason = "Add a LinkedIn URL to your profile or type one here.";
  } else if (github) {
    draft = profile.contact.githubUrl;
    needsUser = required && !draft;
    if (needsUser) reason = "Add a GitHub URL or type one here.";
  } else if (website) {
    draft = profile.contact.portfolioUrl;
    needsUser = required && !draft;
    if (needsUser) reason = "This link is blank on your profile.";
  } else if (phone) {
    draft = profile.contact.phone;
    needsUser = required && !draft;
    if (needsUser) reason = "Phone is blank on your profile.";
  } else if (location) {
    draft = profile.contact.location;
    needsUser = required && !draft;
    if (needsUser) reason = "Location is blank on your profile.";
  } else if (name) {
    draft = profile.contact.fullName;
    needsUser = required && !draft;
  } else if (required) {
    needsUser = true;
    reason = "No confident answer from your profile.";
  }

  const answer = needsUser ? "" : draft;
  return {
    id: input.fieldName || uid("q"),
    label,
    fieldName: input.fieldName,
    required,
    type: input.type || "text",
    options: input.options,
    draft,
    answer,
    needsUser,
    reason,
  };
}

function estimateYears(profile: Profile): string {
  const years = profile.experiences
    .flatMap((exp) => [exp.startDate, exp.endDate])
    .map((value) => value.match(/\d{4}/)?.[0])
    .map((value) => (value ? Number(value) : NaN))
    .filter((value) => Number.isFinite(value));
  if (!years.length) return "";
  const span = new Date().getFullYear() - Math.min(...years);
  if (span < 0 || span > 60) return "";
  return String(span);
}

export function questionsFromGreenhouse(rawQuestions: unknown, profile: Profile, job: { company: string; title: string }): ScreeningQuestion[] {
  if (!Array.isArray(rawQuestions)) return [];
  const skip = /^(first name|last name|email|phone|resume\/cv|cover letter)$/i;
  const questions: ScreeningQuestion[] = [];
  for (const item of rawQuestions) {
    if (!item || typeof item !== "object") continue;
    const row = item as { label?: string; required?: boolean; fields?: { name?: string; type?: string; values?: unknown[] }[] };
    const label = (row.label || "").trim();
    if (!label || skip.test(label)) continue;
    const field = (row.fields || []).find((entry) => entry?.type !== "input_file") || row.fields?.[0];
    if (!field?.name || field.type === "input_file") continue;
    const type = field.type?.includes("multi_value_multi")
      ? "multiselect"
      : field.type?.includes("multi_value")
        ? "select"
        : field.type === "textarea"
          ? "textarea"
          : "text";
    questions.push(
      draftQuestion(
        {
          label,
          fieldName: field.name,
          required: Boolean(row.required),
          type,
          options: toOptions(field.values || []),
        },
        profile,
        job
      )
    );
  }
  return questions;
}

export function questionsFromAshbyForm(sections: unknown, profile: Profile, job: { company: string; title: string }): ScreeningQuestion[] {
  if (!Array.isArray(sections)) return [];
  const questions: ScreeningQuestion[] = [];
  for (const section of sections) {
    const entries = (section as { fieldEntries?: unknown[] })?.fieldEntries;
    if (!Array.isArray(entries)) continue;
    for (const entry of entries) {
      const row = entry as { isRequired?: boolean; field?: { title?: string; path?: string; type?: string; selectableValues?: unknown[] } };
      const field = row.field;
      if (!field?.title || !field.path) continue;
      if (field.path === "_systemfield_resume" || field.type === "File") continue;
      if (field.path === "_systemfield_name" || field.path === "_systemfield_email") continue;
      const type: QuestionType =
        field.type === "ValueSelect" ? "select" : field.type === "MultiValueSelect" ? "multiselect" : field.type === "LongText" ? "textarea" : "text";
      questions.push(
        draftQuestion(
          {
            label: field.title,
            fieldName: field.path,
            required: Boolean(row.isRequired),
            type,
            options: toOptions(field.selectableValues || []),
          },
          profile,
          job
        )
      );
    }
  }
  return questions;
}

export function questionsFromLeverHtml(html: string, profile: Profile, job: { company: string; title: string }): ScreeningQuestion[] {
  const $ = load(html);
  const partials: QuestionDraftInput[] = [];
  let pendingLabel = "";
  const grouped = new Map<string, QuestionDraftInput>();
  $("input, textarea, select").each((_, el) => {
    const tag = (el as { tagName?: string }).tagName?.toLowerCase() || "input";
    const type = ($(el).attr("type") || tag).toLowerCase();
    const name = $(el).attr("name") || "";
    if (type === "hidden") {
      const raw = decodeHtmlAttr($(el).attr("value") || "");
      try {
        const obj = JSON.parse(raw) as { text?: string };
        if (typeof obj.text === "string" && obj.text.trim()) pendingLabel = obj.text.trim();
      } catch {
        /* not a question card */
      }
      return;
    }
    if (!name || type === "file" || type === "submit") return;
    if (["name", "email", "phone", "org", "location", "resume", "pronouns"].includes(name)) return;
    if (name.startsWith("urls[") || name.startsWith("surveysResponses")) return;
    if (type === "checkbox" || type === "radio") {
      const value = $(el).attr("value") || "";
      const existing = grouped.get(name);
      if (existing) {
        if (value) existing.options?.push({ label: value, value });
        if (existing.label === name && pendingLabel) existing.label = pendingLabel;
      } else {
        grouped.set(name, {
          label: pendingLabel || name,
          fieldName: name,
          required: true,
          type: "select",
          options: value ? [{ label: value, value }] : [],
        });
      }
      return;
    }
    if (tag === "select") {
      const options: FieldOption[] = [];
      $(el)
        .find("option")
        .each((__, option) => {
          const value = $(option).attr("value") || $(option).text();
          const label = $(option).text().trim();
          if (label) options.push({ label, value: value || label });
        });
      partials.push({ label: pendingLabel || name, fieldName: name, required: $(el).attr("required") !== undefined, type: "select", options });
      pendingLabel = "";
      return;
    }
    partials.push({
      label: $(el).attr("aria-label") || pendingLabel || name,
      fieldName: name,
      required: $(el).attr("required") !== undefined,
      type: tag === "textarea" ? "textarea" : "text",
    });
    pendingLabel = "";
  });
  return [...partials, ...grouped.values()].map((item) => draftQuestion(item, profile, job));
}

function decodeHtmlAttr(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

export function blockingQuestions(questions: ScreeningQuestion[]): ScreeningQuestion[] {
  return questions.filter((q) => q.required && q.needsUser && !q.answer.trim() && q.type !== "file");
}

export function resolveAnswer(question: ScreeningQuestion): string {
  const answer = question.answer.trim();
  if (!answer || !question.options?.length) return answer;
  const hit = question.options.find(
    (option) => option.label.toLowerCase() === answer.toLowerCase() || option.value.toLowerCase() === answer.toLowerCase()
  );
  return hit ? hit.value : answer;
}
