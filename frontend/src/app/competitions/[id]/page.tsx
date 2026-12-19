import React from "react";
import { DemoToolbar } from "@/components/layout/DemoToolbar";
import { CompetitionDetail } from "@/components/competitions/CompetitionDetail";

export default async function CompetitionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <div className="flex min-h-dvh flex-col bg-[#0d0d0d]">
      <DemoToolbar />
      <CompetitionDetail competitionId={id} />
    </div>
  );
}
