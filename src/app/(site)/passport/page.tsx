import { Suspense } from "react";
import { redirect } from "next/navigation";
import { PageSkeleton } from "@/components/site/PageSkeleton";
import { getSiteViewer } from "../_lib/viewer";

/** /passport: your own passport, or the home page for guests. */
export default function MyPassport() {
  return (
    <Suspense fallback={<PageSkeleton cards={2} />}>
      <Go />
    </Suspense>
  );
}

async function Go(): Promise<null> {
  const viewer = await getSiteViewer();
  redirect(viewer ? `/passport/${viewer.username}` : "/");
}
