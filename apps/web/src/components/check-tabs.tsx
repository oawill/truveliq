"use client";
import { Suspense } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@truvexa/ui";
import { CheckForm } from "./check-form";
import { ClaimTextCheck } from "./claim-text-check";

export function CheckTabs() {
  return (
    <Suspense fallback={null}>
      <Tabs defaultValue="link">
        <TabsList aria-label="Choose what to check">
          <TabsTrigger value="link">Check a video link</TabsTrigger>
          <TabsTrigger value="text">Check a claim by text</TabsTrigger>
        </TabsList>
        <TabsContent value="link"><CheckForm /></TabsContent>
        <TabsContent value="text"><ClaimTextCheck /></TabsContent>
      </Tabs>
    </Suspense>
  );
}
