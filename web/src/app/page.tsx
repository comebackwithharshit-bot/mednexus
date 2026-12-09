import { Suspense } from "react";
import { MednexusApp } from "@/components/MednexusApp";
import { loadServerAuthAndWorkspace } from "@/lib/supabase/session-server";

async function HomeWorkspaceLoader() {
  const initialBootstrap = await loadServerAuthAndWorkspace();
  return <MednexusApp initialBootstrap={initialBootstrap} />;
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[var(--mnx-canvas)] text-[var(--mnx-text-secondary)] text-[14px]">
          Initializing MEDNEXUS Intelligence Workspace…
        </div>
      }
    >
      <HomeWorkspaceLoader />
    </Suspense>
  );
}
