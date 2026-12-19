import React from "react";
import { DemoToolbar } from "@/components/layout/DemoToolbar";
import { CompetitionDetail } from "@/components/competitions/CompetitionDetail";
import { HACK_HUSTLY_ID, HACK_HUSTLY_SHORT_CODE } from "@/lib/constants";
import rawUiMeta from "@/data/competition-ui-meta.json";
import type { CompetitionUiMeta } from "@/types/api";

function resolveShortCode(shortCode: string): string {
  if (shortCode === HACK_HUSTLY_SHORT_CODE) return HACK_HUSTLY_ID;
  const entries = Object.entries(rawUiMeta as Record<string, CompetitionUiMeta>);
  const found = entries.find(([, meta]) => meta.short_code === shortCode);
  return found ? found[0] : HACK_HUSTLY_ID;
}

export default async function ShortlinkCompetitionPage({
  params,
}: {
  params: Promise<{ shortCode: string }>;
}) {
  const { shortCode } = await params;
  const competitionId = resolveShortCode(shortCode);

  return (
    <div className="flex min-h-dvh flex-col bg-[#0d0d0d]">
      <DemoToolbar />
      <CompetitionDetail competitionId={competitionId} />
    </div>
  );
}
