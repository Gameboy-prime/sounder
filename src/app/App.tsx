import { WelcomeScreen } from "../ui/shared/WelcomeScreen";

/** Screen identifiers — no URL router; the app shell owns this value. */
export type Screen = "welcome" | "compose" | "learn" | "phrases" | "settings" | "about";

export function App() {
  // Placeholder: always render the welcome screen until navigation is built.
  return <WelcomeScreen />;
}
