export const GAME_PORT = 8787;

// Tryb i adres ustawia scripts/frontend.js przy npm run dev / build.
const mode = process.env.NEXT_PUBLIC_BOMB_IT_MODE || "local";
const awsHost = process.env.NEXT_PUBLIC_BOMB_IT_HOST || "";

export function wsUrl() {
  if (typeof window !== "undefined" && window.BOMB_IT_WS_URL) {
    return window.BOMB_IT_WS_URL;
  }

  if (mode === "aws") {
    if (
      typeof window !== "undefined" &&
      window.location.protocol === "https:"
    ) {
      return `wss://${window.location.host}/ws`;
    }
    return `ws://${awsHost}:${GAME_PORT}`;
  }

  if (typeof window === "undefined") {
    return `ws://127.0.0.1:${GAME_PORT}`;
  }
  const host = window.location.hostname;
  if (host === "localhost" || host === "127.0.0.1" || host === "[::1]") {
    return `ws://127.0.0.1:${GAME_PORT}`;
  }
  return `ws://${host}:${GAME_PORT}`;
}
