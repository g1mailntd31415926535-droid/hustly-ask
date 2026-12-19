import React from "react";
import { DemoToolbar } from "@/components/layout/DemoToolbar";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { NotificationCenter } from "@/components/notifications/NotificationCenter";

export default function NotificationsPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <DemoToolbar />
      <Navbar />
      <div className="flex-1">
        <NotificationCenter />
      </div>
      <Footer />
    </div>
  );
}
