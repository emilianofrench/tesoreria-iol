"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { PageLoading } from "@/components/app/MissingData";
import { api } from "@/lib/api-client";

/** `/` redirige a /onboarding si no hay onboarding, o a /plan si lo hay. */
export default function Home() {
  const router = useRouter();
  useEffect(() => {
    api
      .getOnboarding({ silent: true })
      .then((o) => router.replace(o ? "/plan" : "/onboarding"))
      .catch(() => router.replace("/onboarding"));
  }, [router]);
  return <PageLoading />;
}
