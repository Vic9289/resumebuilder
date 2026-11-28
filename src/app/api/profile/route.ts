import { NextRequest, NextResponse } from "next/server";
import { isTemplate, updateStore } from "@/lib/store";
import { llmStatus } from "@/lib/llm";
import type { Profile } from "@/types/builder";

export const dynamic = "force-dynamic";

export async function GET() {
  const store = await updateStore(async (current) => current);
  return NextResponse.json({
    profile: store.profile,
    template: store.settings.template,
    profileSource: store.settings.profileSource,
    llm: llmStatus(),
  });
}

export async function PUT(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const profile = body?.profile as Profile | undefined;
  if (!profile?.contact || typeof profile.contact.fullName !== "string") {
    return NextResponse.json({ error: "Profile contact is required." }, { status: 400 });
  }
  const store = await updateStore(async (current) => {
    current.profile = {
      ...profile,
      summary: profile.summary || "",
      experiences: profile.experiences || [],
      education: profile.education || [],
      skills: profile.skills || [],
      projects: profile.projects || [],
      certifications: profile.certifications || [],
      extras: profile.extras || [],
    };
    if (isTemplate(body.template)) current.settings.template = body.template;
    if (current.settings.profileSource === "empty") current.settings.profileSource = "manual";
    return current;
  });
  return NextResponse.json({ profile: store.profile, template: store.settings.template, profileSource: store.settings.profileSource });
}
