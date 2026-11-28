"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ResumePaper } from "@/components/builder/resume-paper";
import type { ExtraSection, LlmStatus, Profile, TemplateId } from "@/types/builder";
import type { Education, Experience, Project, SkillCategory } from "@/types/resume";

const inputClass = "w-full rounded-lg border border-border/70 bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring/30";

function nid(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

async function downloadPdf(profile: Profile, template: TemplateId) {
  const res = await fetch("/api/export", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ profile, template }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Export failed" }));
    throw new Error(err.error || "Export failed");
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${(profile.contact.fullName || "resume").replace(/[^a-zA-Z0-9]+/g, "_")}_resume.pdf`;
  a.click();
  URL.revokeObjectURL(url);
}

export function Builder() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [template, setTemplate] = useState<TemplateId>("classic");
  const [source, setSource] = useState("empty");
  const [llm, setLlm] = useState<LlmStatus | null>(null);
  const [saveState, setSaveState] = useState("Saved");
  const loaded = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch("/api/profile")
      .then((res) => res.json())
      .then((data) => {
        setProfile(data.profile);
        setTemplate(data.template || "classic");
        setSource(data.profileSource || "empty");
        setLlm(data.llm || null);
        loaded.current = true;
      })
      .catch(() => toast.error("Could not load your profile"));
  }, []);

  useEffect(() => {
    if (!loaded.current || !profile) return;
    const timer = setTimeout(() => {
      setSaveState("Saving…");
      fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile, template }),
      })
        .then((res) => {
          if (!res.ok) throw new Error("Save failed");
          setSaveState("Saved");
        })
        .catch(() => {
          setSaveState("Not saved");
          toast.error("Could not save the profile");
        });
    }, 500);
    return () => clearTimeout(timer);
  }, [profile, template]);

  if (!profile) return <main className="mx-auto max-w-6xl px-6 py-10 text-sm text-foreground/60">Loading profile…</main>;

  function patch(partial: Partial<Profile>) {
    setProfile((current) => (current ? { ...current, ...partial } : current));
  }

  async function onImport(file: File) {
    const form = new FormData();
    form.set("file", file);
    const res = await fetch("/api/profile/import", { method: "POST", body: form });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Import failed");
      return;
    }
    loaded.current = false;
    setProfile(data.profile);
    setSource("import");
    setTimeout(() => {
      loaded.current = true;
    }, 0);
    toast.success(data.warnings?.[0] || "Resume imported");
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-medium tracking-tight">Build your resume</h1>
          <p className="mt-1 max-w-xl text-sm text-foreground/60">
            {llm?.message} {source === "seed" ? "Your profile was preloaded from the local resume file." : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-foreground/50">{saveState}</span>
          <Button type="button" variant={template === "classic" ? "default" : "outline"} size="sm" onClick={() => setTemplate("classic")}>Classic</Button>
          <Button type="button" variant={template === "modern" ? "default" : "outline"} size="sm" onClick={() => setTemplate("modern")}>Modern</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()}>Import</Button>
          <Button type="button" size="sm" onClick={() => downloadPdf(profile, template).catch((err) => toast.error(err.message))}>Export PDF</Button>
          <input ref={fileRef} hidden type="file" accept=".pdf,.docx,.txt" onChange={(e) => { const file = e.target.files?.[0]; if (file) onImport(file); e.target.value = ""; }} />
        </div>
      </div>
      <div className="grid items-start gap-8 lg:grid-cols-2">
        <div className="space-y-6">
          <section className="space-y-3">
            <h2 className="text-xs font-medium uppercase tracking-wide text-foreground/50">Contact</h2>
            <div className="grid gap-2 sm:grid-cols-2">
              <input className={inputClass} placeholder="Full name" value={profile.contact.fullName} onChange={(e) => patch({ contact: { ...profile.contact, fullName: e.target.value } })} />
              <input className={inputClass} placeholder="Email" value={profile.contact.email} onChange={(e) => patch({ contact: { ...profile.contact, email: e.target.value } })} />
              <input className={inputClass} placeholder="Phone" value={profile.contact.phone} onChange={(e) => patch({ contact: { ...profile.contact, phone: e.target.value } })} />
              <input className={inputClass} placeholder="Location" value={profile.contact.location} onChange={(e) => patch({ contact: { ...profile.contact, location: e.target.value } })} />
              <input className={inputClass} placeholder="LinkedIn URL" value={profile.contact.linkedinUrl} onChange={(e) => patch({ contact: { ...profile.contact, linkedinUrl: e.target.value } })} />
              <input className={inputClass} placeholder="GitHub URL" value={profile.contact.githubUrl} onChange={(e) => patch({ contact: { ...profile.contact, githubUrl: e.target.value } })} />
              <input className={`${inputClass} sm:col-span-2`} placeholder="Portfolio URL" value={profile.contact.portfolioUrl} onChange={(e) => patch({ contact: { ...profile.contact, portfolioUrl: e.target.value } })} />
            </div>
          </section>
          <section className="space-y-2">
            <h2 className="text-xs font-medium uppercase tracking-wide text-foreground/50">Summary</h2>
            <textarea className={`${inputClass} min-h-24`} placeholder="Short summary" value={profile.summary} onChange={(e) => patch({ summary: e.target.value })} />
          </section>
          <ExperienceEditor items={profile.experiences} onChange={(experiences) => patch({ experiences })} />
          <EducationEditor items={profile.education} onChange={(education) => patch({ education })} />
          <SkillsEditor items={profile.skills} onChange={(skills) => patch({ skills })} />
          <ProjectsEditor items={profile.projects} onChange={(projects) => patch({ projects })} />
          <section className="space-y-2">
            <h2 className="text-xs font-medium uppercase tracking-wide text-foreground/50">Achievements</h2>
            <textarea className={`${inputClass} min-h-20`} placeholder="One per line" value={profile.certifications.join("\n")} onChange={(e) => patch({ certifications: e.target.value.split("\n").map((line) => line.trim()).filter(Boolean) })} />
          </section>
          <ExtrasEditor items={profile.extras} onChange={(extras) => patch({ extras })} />
        </div>
        <div className="lg:sticky lg:top-6">
          <div className="max-h-[calc(100vh-5rem)] overflow-auto rounded-xl bg-neutral-100 p-4">
            <div className="mx-auto max-w-[760px] bg-white px-8 py-8 shadow-sm">
              <ResumePaper profile={profile} template={template} />
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

function ExperienceEditor({ items, onChange }: { items: Experience[]; onChange: (items: Experience[]) => void }) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-medium uppercase tracking-wide text-foreground/50">Experience</h2>
        <Button type="button" variant="outline" size="xs" onClick={() => onChange([...items, { id: nid("exp"), company: "", title: "", location: "", startDate: "", endDate: "", bullets: [], technologies: [] }])}>Add</Button>
      </div>
      {items.map((exp) => (
        <div key={exp.id} className="space-y-2 rounded-xl border border-border/60 p-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <input className={inputClass} placeholder="Company" value={exp.company} onChange={(e) => onChange(items.map((item) => item.id === exp.id ? { ...item, company: e.target.value } : item))} />
            <input className={inputClass} placeholder="Title" value={exp.title} onChange={(e) => onChange(items.map((item) => item.id === exp.id ? { ...item, title: e.target.value } : item))} />
            <input className={inputClass} placeholder="Location" value={exp.location} onChange={(e) => onChange(items.map((item) => item.id === exp.id ? { ...item, location: e.target.value } : item))} />
            <div className="grid grid-cols-2 gap-2">
              <input className={inputClass} placeholder="Start" value={exp.startDate} onChange={(e) => onChange(items.map((item) => item.id === exp.id ? { ...item, startDate: e.target.value } : item))} />
              <input className={inputClass} placeholder="End" value={exp.endDate} onChange={(e) => onChange(items.map((item) => item.id === exp.id ? { ...item, endDate: e.target.value } : item))} />
            </div>
          </div>
          <textarea className={`${inputClass} min-h-20`} placeholder="Bullets, one per line" value={exp.bullets.join("\n")} onChange={(e) => onChange(items.map((item) => item.id === exp.id ? { ...item, bullets: e.target.value.split("\n").filter((line) => line.trim()) } : item))} />
          <button type="button" className="text-xs text-foreground/50 hover:text-foreground" onClick={() => onChange(items.filter((item) => item.id !== exp.id))}>Remove</button>
        </div>
      ))}
    </section>
  );
}

function EducationEditor({ items, onChange }: { items: Education[]; onChange: (items: Education[]) => void }) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-medium uppercase tracking-wide text-foreground/50">Education</h2>
        <Button type="button" variant="outline" size="xs" onClick={() => onChange([...items, { id: nid("edu"), institution: "", degree: "", location: "", graduationDate: "", gpa: "", honors: [] }])}>Add</Button>
      </div>
      {items.map((edu) => (
        <div key={edu.id} className="grid gap-2 rounded-xl border border-border/60 p-3 sm:grid-cols-2">
          <input className={inputClass} placeholder="School" value={edu.institution} onChange={(e) => onChange(items.map((item) => item.id === edu.id ? { ...item, institution: e.target.value } : item))} />
          <input className={inputClass} placeholder="Degree" value={edu.degree} onChange={(e) => onChange(items.map((item) => item.id === edu.id ? { ...item, degree: e.target.value } : item))} />
          <input className={inputClass} placeholder="Graduation" value={edu.graduationDate} onChange={(e) => onChange(items.map((item) => item.id === edu.id ? { ...item, graduationDate: e.target.value } : item))} />
          <input className={inputClass} placeholder="GPA" value={edu.gpa} onChange={(e) => onChange(items.map((item) => item.id === edu.id ? { ...item, gpa: e.target.value } : item))} />
          <textarea className={`${inputClass} sm:col-span-2`} placeholder="Coursework or honors" value={edu.honors.join("\n")} onChange={(e) => onChange(items.map((item) => item.id === edu.id ? { ...item, honors: e.target.value.split("\n").filter((line) => line.trim()) } : item))} />
          <button type="button" className="text-left text-xs text-foreground/50" onClick={() => onChange(items.filter((item) => item.id !== edu.id))}>Remove</button>
        </div>
      ))}
    </section>
  );
}

function SkillsEditor({ items, onChange }: { items: SkillCategory[]; onChange: (items: SkillCategory[]) => void }) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-medium uppercase tracking-wide text-foreground/50">Skills</h2>
        <Button type="button" variant="outline" size="xs" onClick={() => onChange([...items, { label: "", items: [] }])}>Add</Button>
      </div>
      {items.map((group, index) => (
        <div key={index} className="grid gap-2 sm:grid-cols-[160px_1fr_auto]">
          <input className={inputClass} placeholder="Label" value={group.label} onChange={(e) => onChange(items.map((item, i) => i === index ? { ...item, label: e.target.value } : item))} />
          <input className={inputClass} placeholder="Comma-separated skills" value={group.items.join(", ")} onChange={(e) => onChange(items.map((item, i) => i === index ? { ...item, items: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) } : item))} />
          <button type="button" className="text-xs text-foreground/50" onClick={() => onChange(items.filter((_, i) => i !== index))}>Remove</button>
        </div>
      ))}
    </section>
  );
}

function ProjectsEditor({ items, onChange }: { items: Project[]; onChange: (items: Project[]) => void }) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-medium uppercase tracking-wide text-foreground/50">Projects</h2>
        <Button type="button" variant="outline" size="xs" onClick={() => onChange([...items, { id: nid("proj"), name: "", description: "", url: "", technologies: [], bullets: [] }])}>Add</Button>
      </div>
      {items.map((project) => (
        <div key={project.id} className="space-y-2 rounded-xl border border-border/60 p-3">
          <input className={inputClass} placeholder="Project name" value={project.name} onChange={(e) => onChange(items.map((item) => item.id === project.id ? { ...item, name: e.target.value } : item))} />
          <input className={inputClass} placeholder="Technologies, comma-separated" value={project.technologies.join(", ")} onChange={(e) => onChange(items.map((item) => item.id === project.id ? { ...item, technologies: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) } : item))} />
          <textarea className={`${inputClass} min-h-16`} placeholder="Bullets, one per line" value={project.bullets.join("\n")} onChange={(e) => onChange(items.map((item) => item.id === project.id ? { ...item, bullets: e.target.value.split("\n").filter((line) => line.trim()) } : item))} />
          <button type="button" className="text-xs text-foreground/50" onClick={() => onChange(items.filter((item) => item.id !== project.id))}>Remove</button>
        </div>
      ))}
    </section>
  );
}

function ExtrasEditor({ items, onChange }: { items: ExtraSection[]; onChange: (items: ExtraSection[]) => void }) {
  if (!items.length) return null;
  return (
    <section className="space-y-3">
      <h2 className="text-xs font-medium uppercase tracking-wide text-foreground/50">Other sections</h2>
      {items.map((section) => (
        <div key={section.id} className="space-y-2 rounded-xl border border-border/60 p-3">
          <input className={inputClass} value={section.heading} onChange={(e) => onChange(items.map((item) => item.id === section.id ? { ...item, heading: e.target.value } : item))} />
          {section.entries.map((entry) => (
            <div key={entry.id} className="space-y-1">
              <input className={inputClass} placeholder="Title" value={entry.title} onChange={(e) => onChange(items.map((item) => item.id === section.id ? { ...item, entries: item.entries.map((row) => row.id === entry.id ? { ...row, title: e.target.value } : row) } : item))} />
              <textarea className={`${inputClass} min-h-16`} value={entry.bullets.join("\n")} onChange={(e) => onChange(items.map((item) => item.id === section.id ? { ...item, entries: item.entries.map((row) => row.id === entry.id ? { ...row, bullets: e.target.value.split("\n").filter((line) => line.trim()) } : row) } : item))} />
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}
