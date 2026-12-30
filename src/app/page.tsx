import { redirect } from "next/navigation";
import { SUPABASE_CONFIGURED } from "@/lib/constants";

export default function RootPage() {
  if (!SUPABASE_CONFIGURED) redirect("/dashboard");
  redirect("/dashboard");
}
