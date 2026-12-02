import { Suspense } from "react";
import "@/styles/interface.css";
import { SiteNav } from "@/components/site/SiteNav";
import { SiteFooter } from "@/components/site/SiteFooter";
import { RulebookProvider } from "@/components/site/Rulebook";
import { RulebookContent } from "@/components/site/RulebookContent";
import { SignInSheetProvider } from "@/components/site/SignInSheet";
import { ViewerBridge, ViewerProvider } from "@/components/site/ViewerContext";
import { markRulebookSeenAction } from "./actions";
import { authMode, getSiteViewer } from "./_lib/viewer";

/**
 * The site shell. Everything here prerenders as the guest view; the viewer streams in behind
 * the Suspense boundary and lights up the nav, vote box and seconds.
 */
export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <ViewerProvider authMode={authMode}>
      <SignInSheetProvider>
        <RulebookProvider content={<RulebookContent />} markSeen={markRulebookSeenAction}>
          <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-button focus:bg-ink focus:px-4 focus:py-2 focus:text-butter">
            Skip to content
          </a>
          <SiteNav />
          <main id="main">{children}</main>
          <SiteFooter />
        </RulebookProvider>
      </SignInSheetProvider>
      <Suspense>
        <ViewerSlot />
      </Suspense>
    </ViewerProvider>
  );
}

async function ViewerSlot() {
  const viewer = await getSiteViewer();
  return <ViewerBridge viewer={viewer} />;
}
