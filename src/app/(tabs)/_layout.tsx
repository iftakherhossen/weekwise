import AppTabs from "@/components/app-tabs";

// The tab group layout — the four tabs (Week, Focus,
// Notifications, Profile) with the custom green tab bar.
// The (tabs) group adds no URL segment, so the routes stay
// /, /focus, /notifications and /profile. Lists lives under
// /profile/lists as a Profile sub-page.
export default function TabsLayout() {
  return <AppTabs />;
}
