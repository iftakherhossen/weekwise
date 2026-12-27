import { Stack } from "expo-router";

// The Profile sub-pages (Settings, Summary, Rule Book, Lists) live in
// a Stack under /profile. The Stack header is hidden — each sub-page has
// its own "← Back" button, the same pattern as the task detail page
// (src/app/task/[id].tsx). The bottom tab bar stays visible.
export default function ProfileLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
