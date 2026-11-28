import { NextRequest, NextResponse } from "next/server";
import { searchJobs } from "@/lib/boards/fetch-jobs";
import { updateStore } from "@/lib/store";
import type { SearchCriteria } from "@/types/builder";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const result = await updateStore(async (store) => {
    if (body?.criteria) store.settings.criteria = mergeCriteria(store.settings.criteria, body.criteria);
    const found = await searchJobs(store.settings.criteria);
    return { ...found, criteria: store.settings.criteria };
  });
  return NextResponse.json(result);
}

function mergeCriteria(current: SearchCriteria, input: Partial<SearchCriteria>): SearchCriteria {
  return {
    titles: Array.isArray(input.titles) ? input.titles.filter((item) => typeof item === "string") : current.titles,
    locations: Array.isArray(input.locations) ? input.locations.filter((item) => typeof item === "string") : current.locations,
    keywords: Array.isArray(input.keywords) ? input.keywords.filter((item) => typeof item === "string") : current.keywords,
    remote: input.remote === "remote" || input.remote === "onsite" || input.remote === "any" ? input.remote : current.remote,
    boards:
      Array.isArray(input.boards) && input.boards.length
        ? input.boards.filter(
            (board): board is SearchCriteria["boards"][number] =>
              !!board &&
              (board.source === "greenhouse" || board.source === "lever" || board.source === "ashby") &&
              typeof board.token === "string"
          )
        : current.boards,
  };
}
