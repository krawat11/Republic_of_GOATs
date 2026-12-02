import { serve } from "inngest/next";
import { functions, inngest } from "@/inngest";

/** Inngest calls this route to run Clerk and Engine background jobs. */
export const { GET, POST, PUT } = serve({ client: inngest, functions });
