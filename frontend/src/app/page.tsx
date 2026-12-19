import React from "react";
import { DemoToolbar } from "@/components/layout/DemoToolbar";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { HomeDiscovery } from "@/components/competitions/HomeDiscovery";

export default function HomePage() {
  return (
    <div className="hustly-home-wash flex min-h-dvh flex-col">
      <DemoToolbar />
      <Navbar />
      <div className="flex-1">
        <HomeDiscovery />
      </div>
      <Footer />
    </div>
  );
}
