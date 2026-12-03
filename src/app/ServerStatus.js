"use client";

import { useEffect, useState } from "react";
import { healthUrl } from "./net";
import styles from "./page.module.css";

const CHECK_MS = 4000;
const HIDE_OK_MS = 2000;

export default function ServerStatus() {
  const [state, setState] = useState("checking");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CHECK_MS);
    let ignore = false;

    fetch(healthUrl(), { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok || body?.ok !== true) {
          throw new Error("down");
        }
        if (!ignore) {
          setState("ok");
        }
      })
      .catch(() => {
        if (!ignore) {
          setState("down");
        }
      })
      .finally(() => clearTimeout(timer));

    return () => {
      ignore = true;
      controller.abort();
    };
  }, [attempt]);

  useEffect(() => {
    if (state !== "ok") {
      return undefined;
    }
    const hide = setTimeout(() => setState("hidden"), HIDE_OK_MS);
    return () => clearTimeout(hide);
  }, [state]);

  if (state === "hidden") {
    return null;
  }

  const text =
    state === "checking"
      ? "Sprawdzam połączenie z serwerem…"
      : state === "ok"
        ? "Serwer gry działa."
        : "Brak połączenia z serwerem gry. Gra przez internet nie ruszy, dopóki serwer nie działa.";

  return (
    <div className={styles.serverStatus} data-state={state} role="status">
      <span>{text}</span>
      {state === "down" ? (
        <button
          type="button"
          className={styles.serverRetry}
          onClick={() => {
            setState("checking");
            setAttempt((value) => value + 1);
          }}
        >
          Sprawdź ponownie
        </button>
      ) : null}
    </div>
  );
}
