import type { ApplicationPayload } from "@/types/builder";

export async function submitGreenhouse(
  payload: ApplicationPayload,
  resumePdf: Buffer
): Promise<{ ok: boolean; status: number; body: string }> {
  const form = new FormData();
  for (const field of payload.fields) {
    if (field.kind === "file" || field.kind === "note") continue;
    if (!field.value) continue;
    form.append(field.name, field.value);
  }
  form.append("resume", new Blob([new Uint8Array(resumePdf)], { type: "application/pdf" }), payload.resume.filename);
  const res = await fetch(payload.endpoint, { method: "POST", body: form });
  const body = await res.text();
  return { ok: res.ok, status: res.status, body: body.slice(0, 2000) };
}
