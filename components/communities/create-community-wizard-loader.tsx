"use client";

import dynamic from "next/dynamic";

// The wizard restores its draft from sessionStorage and shows the real app host, so it only renders in the browser.
const CreateCommunityWizard = dynamic(
  () => import("./create-community-wizard").then((module) => module.CreateCommunityWizard),
  { ssr: false },
);

export function CreateCommunityWizardLoader() {
  return <CreateCommunityWizard />;
}
