"use client";

import { useEffect, useState } from "react";
import styles from "./page.module.css";
import { UPDATE } from "./updates";

const SEEN_KEY = "bomb-it-seen-update";

function updateId() {
  return Number.isFinite(UPDATE?.id) ? UPDATE.id : null;
}

function updateText() {
  return typeof UPDATE?.text === "string" ? UPDATE.text.trim() : "";
}

export default function UpdateNotice() {
  const [open, setOpen] = useState(false);
  const id = updateId();
  const text = updateText();

  useEffect(() => {
    if (id == null || !text) {
      return;
    }
    const seen = Number(window.localStorage.getItem(SEEN_KEY));
    if (!Number.isFinite(seen) || seen < id) {
      setOpen(true);
    }
  }, [id, text]);

  function close() {
    if (id != null) {
      window.localStorage.setItem(SEEN_KEY, String(id));
    }
    setOpen(false);
  }

  if (!open) {
    return null;
  }

  return (
    <div className={styles.updateBackdrop} role="presentation" onClick={close}>
      <section
        className={styles.updateCard}
        role="dialog"
        aria-modal="true"
        aria-labelledby="update-title"
        onClick={(event) => event.stopPropagation()}
      >
        <p className={styles.updateKicker}>Update {id}</p>
        <h2 id="update-title" className={styles.updateTitle}>
          Co nowego
        </h2>
        <p className={styles.updateText}>{text}</p>
        <button type="button" className={styles.menuButton} onClick={close}>
          Zamknij
        </button>
      </section>
    </div>
  );
}
