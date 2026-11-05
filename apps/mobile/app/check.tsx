import React, { useEffect } from "react";
import { Redirect, useLocalSearchParams } from "expo-router";
import { useAuth } from "../src/lib/auth";
import { setPendingUrl } from "../src/lib/pending";
import { Loading } from "../src/ui";

/** Deep link: truveliq://check?url=<link>. Prefills the Submit screen (after sign-in if needed). */
export default function Check() {
  const { url } = useLocalSearchParams<{ url?: string }>();
  const { signedIn, loading } = useAuth();
  const value = Array.isArray(url) ? url[0] : url;
  useEffect(() => { if (value && !signedIn) setPendingUrl(value); }, [value, signedIn]);
  if (loading) return <Loading />;
  if (signedIn) return <Redirect href={{ pathname: "/submit", params: value ? { url: value } : {} }} />;
  return <Redirect href="/welcome" />;
}
