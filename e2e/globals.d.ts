/** Dev-only hook from src/main.ts; loosely typed so tests may reach private fields. */
interface Window {
  __game?: Record<string, any>;
}
