"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import styles from "./page.module.css";
import tintStyles from "./ActorSprite.module.css";
import { cellToPixels, wallBlockSize } from "./board";
import { teamById } from "./teams";
import { useWalkAnimation } from "./useWalkAnimation";

function liveServerNow(clock) {
  if (!clock) {
    return Date.now();
  }
  return clock.serverNow + (Date.now() - clock.receivedAt);
}

function sameCell(a, b) {
  return a?.row === b?.row && a?.col === b?.col;
}

function stepProgress(clock, movedAt, interval) {
  if (!clock || typeof movedAt !== "number" || movedAt <= 0) {
    return 1;
  }
  return Math.min(
    1,
    Math.max(0, (liveServerNow(clock) - movedAt) / (interval || 300)),
  );
}

export default function ActorSprite({ actor, highlight = false, clock = null }) {
  const { displaySrc, bobCycleKey } = useWalkAnimation(actor);
  const bobRef = useRef(null);
  const nodeRef = useRef(null);
  const fromRef = useRef(actor?.position ?? null);
  const toRef = useRef(actor?.position ?? null);
  const progressRef = useRef(1);
  const clockRef = useRef(clock);
  const movedAtRef = useRef(actor?.movedAt ?? 0);
  const intervalRef = useRef(actor?.moveIntervalMs ?? 300);

  useLayoutEffect(() => {
    clockRef.current = clock;
    movedAtRef.current = actor?.movedAt ?? 0;
    intervalRef.current = actor?.moveIntervalMs ?? 300;
  });

  useEffect(() => {
    const node = bobRef.current;
    if (!node || bobCycleKey === 0) {
      return;
    }
    node.classList.remove(tintStyles.spriteBob);
    void node.offsetWidth;
    node.classList.add(tintStyles.spriteBob);
  }, [bobCycleKey]);

  useLayoutEffect(() => {
    const pos = actor?.position;
    if (!pos) {
      return undefined;
    }
    if (!sameCell(toRef.current, pos)) {
      fromRef.current = toRef.current ?? pos;
      toRef.current = pos;
      progressRef.current = 0;
    }

    const node = nodeRef.current;
    if (!node) {
      return undefined;
    }

    const paint = () => {
      const from = fromRef.current ?? pos;
      const to = toRef.current ?? pos;
      const fromPx = cellToPixels(from.row, from.col);
      const toPx = cellToPixels(to.row, to.col);
      let t = stepProgress(
        clockRef.current,
        movedAtRef.current,
        intervalRef.current,
      );
      t = Math.max(progressRef.current, t);
      progressRef.current = t;
      node.style.left = `${fromPx.x + (toPx.x - fromPx.x) * t}px`;
      node.style.top = `${fromPx.y + (toPx.y - fromPx.y) * t}px`;
      return t;
    };

    paint();
    let raf = 0;
    const loop = () => {
      const t = paint();
      if (t < 1) {
        raf = window.requestAnimationFrame(loop);
      }
    };
    raf = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(raf);
  }, [
    actor?.position?.row,
    actor?.position?.col,
    actor?.movedAt,
    actor?.moveIntervalMs,
    clock,
  ]);

  if (!actor?.position) {
    return null;
  }

  const { x, y } = cellToPixels(actor.position.row, actor.position.col);
  const team = teamById(actor.team);
  const interval = actor.moveIntervalMs ?? 300;
  const useServerAnim = typeof actor.movedAt === "number" && actor.movedAt > 0;

  return (
    <div
      ref={nodeRef}
      className={`${actor.kind === "bot" ? styles.bot : styles.player} ${
        highlight ? styles.actorFocus : ""
      } ${team ? tintStyles.teamRing : ""}`}
      style={{
        // Pozycję przy animacji z czasem serwera ustawia rAF, żeby React nie
        // nadpisał interpolacji przy każdym snapshocie.
        ...(useServerAnim
          ? null
          : {
              left: `${x}px`,
              top: `${y}px`,
              transition: `left ${interval}ms linear, top ${interval}ms linear`,
            }),
        width: `${wallBlockSize}px`,
        height: `${wallBlockSize}px`,
        ...(team ? { "--team": team.color } : null),
      }}
    >
      {team ? (
        <span className={tintStyles.teamBadge} aria-hidden="true">
          {team.short}
        </span>
      ) : null}
      <div
        ref={bobRef}
        className={tintStyles.spriteBob}
        style={{ "--move-interval": `${interval}ms` }}
      >
        <img
          className={styles.playerSprite}
          src={displaySrc}
          alt=""
          draggable={false}
        />
      </div>
    </div>
  );
}
