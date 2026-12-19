import React, { Suspense } from "react";
import { DemoToolbar } from "@/components/layout/DemoToolbar";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { OrganizerDashboard } from "@/components/organizer/OrganizerDashboard";

export default function OrganizerPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <DemoToolbar />
      <Navbar />
      <div className="flex-1">
        <Suspense
          fallback={
            <div className="mx-auto max-w-[1440px] px-6 py-12 text-sm text-zinc-400">
              Đang tải Organizer AI Inbox...
            </div>
          }
        >
          <OrganizerDashboard />
        </Suspense>
      </div>
      <Footer />
    </div>
  );
}
