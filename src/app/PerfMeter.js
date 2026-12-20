"use client";

import styles from "./page.module.css";
import { useFps } from "./useFps";

function pingClass(pingMs) {
  if (pingMs == null) {
    return styles.perfIdle;
  }
  if (pingMs < 80) {
    return styles.perfGood;
  }
  if (pingMs < 150) {
    return styles.perfOk;
  }
  return styles.perfBad;
}

export default function PerfMeter({ pingMs = null }) {
  const fps = useFps();

  return (
    <div className={styles.perfMeter} aria-live="off">
      <span className={pingClass(pingMs)}>
        Ping {pingMs == null ? "—" : `${pingMs} ms`}
      </span>
      <span>FPS {fps}</span>
    </div>
  );
}
