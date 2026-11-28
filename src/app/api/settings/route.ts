import { NextRequest, NextResponse } from "next/server";
import { isTemplate, parseBoardLines, updateStore } from "@/lib/store";
import { liveApplyEnabled, llmStatus } from "@/lib/llm";
import type { SearchCriteria } from "@/types/builder";

export const dynamic = "force-dynamic";

export async function GET() {
  const store = await updateStore(async (current) => current);
  return NextResponse.json({
    settings: store.settings,
    llm: llmStatus(),
    liveApply: liveApplyEnabled(),
  });
}

export async function PUT(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  const store = await updateStore(async (current) => {
    if (isTemplate(body.template)) current.settings.template = body.template;
    if (typeof body.autoApply === "boolean") current.settings.autoApply = body.autoApply;
    if (body.criteria) current.settings.criteria = normalizeCriteria(body.criteria, current.settings.criteria);
    if (typeof body.boardsText === "string") {
      const boards = parseBoardLines(body.boardsText);
      if (boards.length) current.settings.criteria.boards = boards;
    }
    return current;
  });
  return NextResponse.json({ settings: store.settings, liveApply: liveApplyEnabled() });
}

function normalizeCriteria(input: Partial<SearchCriteria>, current: SearchCriteria): SearchCriteria {
  const remote = input.remote === "remote" || input.remote === "onsite" || input.remote === "any" ? input.remote : current.remote;
  return {
    titles: arrayOf(input.titles, current.titles),
    locations: arrayOf(input.locations, current.locations),
    keywords: arrayOf(input.keywords, current.keywords),
    remote,
    boards: Array.isArray(input.boards) && input.boards.length ? input.boards.filter(validBoard) : current.boards,
  };
}

function arrayOf(value: unknown, fallback: string[]): string[] {
  if (!Array.isArray(value)) return fallback;
  return value.filter((item): item is string => typeof item === "string");
}

function validBoard(board: { source?: string; token?: string }): board is SearchCriteria["boards"][number] {
  return (board.source === "greenhouse" || board.source === "lever" || board.source === "ashby") && typeof board.token === "string";
}
