"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { wsUrl } from "./net";

const SESSION_KEY = "bomb-it-room";
const REJOIN_WINDOW_MS = 20_000;

function readSession() {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const parsed = JSON.parse(window.sessionStorage.getItem(SESSION_KEY) || "");
    if (
      parsed &&
      typeof parsed.code === "string" &&
      typeof parsed.token === "string" &&
      parsed.token
    ) {
      return {
        code: parsed.code,
        token: parsed.token,
        nick: typeof parsed.nick === "string" && parsed.nick ? parsed.nick : "Gracz",
      };
    }
  } catch {
    return null;
  }
  return null;
}

function writeSession(session) {
  window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

function clearSession() {
  window.sessionStorage.removeItem(SESSION_KEY);
}

function sessionEnded(message) {
  return (
    message.includes("wygasło") ||
    message.includes("usunął") ||
    message.includes("Nie ma takiego pokoju")
  );
}

export function useServerClock(clock) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, []);

  if (!clock) {
    return now;
  }
  return clock.serverNow + (now - clock.receivedAt);
}

export function useRoom() {
  const [connection, setConnection] = useState("idle");
  const [snapshot, setSnapshot] = useState(null);
  const [you, setYou] = useState(null);
  const [code, setCode] = useState(null);
  const [error, setError] = useState(null);
  const [clock, setClock] = useState(null);
  const [pingMs, setPingMs] = useState(null);
  const wsRef = useRef(null);
  const seqRef = useRef(0);
  const directionRef = useRef(null);
  const nickRef = useRef("Gracz");
  const leftRef = useRef(false);
  const rejoinUntilRef = useRef(0);
  const rejoinTimerRef = useRef(0);
  const pingTimerRef = useRef(0);
  const connectRef = useRef(null);
  const latestStateRef = useRef(null);
  const latestClockRef = useRef(null);
  const stateRafRef = useRef(0);

  const cancelStateFlush = useCallback(() => {
    if (stateRafRef.current) {
      window.cancelAnimationFrame(stateRafRef.current);
      stateRafRef.current = 0;
    }
  }, []);

  const flushLatestState = useCallback(() => {
    stateRafRef.current = 0;
    const message = latestStateRef.current;
    if (!message) {
      return;
    }
    setClock(latestClockRef.current);
    setSnapshot(message);
    setYou(message.you ?? null);
    if (message.roomId) {
      setCode(message.roomId);
    }
    setConnection("live");
  }, []);

  const queueState = useCallback(
    (message) => {
      const previous = latestStateRef.current;
      if (
        previous &&
        typeof message.serverNow === "number" &&
        typeof previous.serverNow === "number" &&
        message.serverNow <= previous.serverNow
      ) {
        return;
      }
      latestStateRef.current = message;
      const receivedAt = Date.now();
      const previousClock = latestClockRef.current;
      let serverNow = message.serverNow;
      if (
        previousClock &&
        typeof serverNow === "number" &&
        typeof previousClock.serverNow === "number"
      ) {
        const previousLive =
          previousClock.serverNow + (receivedAt - previousClock.receivedAt);
        if (serverNow < previousLive) {
          serverNow = previousLive;
        }
      }
      latestClockRef.current = {
        serverNow,
        receivedAt,
      };
      if (!stateRafRef.current) {
        stateRafRef.current = window.requestAnimationFrame(flushLatestState);
      }
    },
    [flushLatestState],
  );

  const stopPing = useCallback(() => {
    if (pingTimerRef.current) {
      window.clearInterval(pingTimerRef.current);
      pingTimerRef.current = 0;
    }
  }, []);

  const startPing = useCallback(
    (ws) => {
      stopPing();
      const sendPing = () => {
        if (wsRef.current !== ws || ws.readyState !== WebSocket.OPEN) {
          return;
        }
        ws.send(JSON.stringify({ type: "ping", t: Date.now() }));
      };
      sendPing();
      pingTimerRef.current = window.setInterval(sendPing, 1000);
    },
    [stopPing],
  );

  const closeSocket = useCallback(() => {
    const ws = wsRef.current;
    wsRef.current = null;
    stopPing();
    cancelStateFlush();
    if (!ws) {
      return;
    }
    ws.onopen = null;
    ws.onmessage = null;
    ws.onclose = null;
    ws.onerror = null;
    ws.close();
  }, [cancelStateFlush, stopPing]);

  const stopRejoin = useCallback(() => {
    rejoinUntilRef.current = 0;
    if (rejoinTimerRef.current) {
      window.clearTimeout(rejoinTimerRef.current);
      rejoinTimerRef.current = 0;
    }
  }, []);

  const scheduleRejoin = useCallback(() => {
    const session = readSession();
    if (!session || leftRef.current) {
      setConnection((current) => (current === "idle" ? current : "closed"));
      return;
    }
    if (!rejoinUntilRef.current) {
      rejoinUntilRef.current = Date.now() + REJOIN_WINDOW_MS;
    }
    if (Date.now() > rejoinUntilRef.current) {
      setConnection("closed");
      return;
    }
    if (rejoinTimerRef.current) {
      return;
    }
    setConnection("reconnecting");
    rejoinTimerRef.current = window.setTimeout(() => {
      rejoinTimerRef.current = 0;
      connectRef.current?.(
        {
          type: "join",
          code: session.code,
          nick: session.nick,
          token: session.token,
        },
        { reconnect: true },
      );
    }, 1200);
  }, []);

  const connect = useCallback(
    (firstMessage, { reconnect = false } = {}) => {
      closeSocket();
      leftRef.current = false;
      if (typeof firstMessage?.nick === "string" && firstMessage.nick) {
        nickRef.current = firstMessage.nick;
      }
      if (!reconnect) {
        stopRejoin();
        setError(null);
        setSnapshot(null);
        setClock(null);
        setPingMs(null);
        setYou(null);
        setCode(null);
        setConnection("connecting");
        latestStateRef.current = null;
        latestClockRef.current = null;
        cancelStateFlush();
      } else {
        setConnection("reconnecting");
      }
      seqRef.current = 0;
      directionRef.current = null;

      const ws = new WebSocket(wsUrl());
      wsRef.current = ws;

      ws.onopen = () => {
        if (wsRef.current !== ws) {
          return;
        }
        ws.send(JSON.stringify(firstMessage));
        startPing(ws);
      };

      ws.onmessage = (event) => {
        if (wsRef.current !== ws) {
          return;
        }
        let message;
        try {
          message = JSON.parse(event.data);
        } catch {
          return;
        }

        if (message.type === "pong") {
          if (typeof message.t === "number") {
            setPingMs(Math.max(0, Date.now() - message.t));
          }
          return;
        }

        if (message.type === "welcome") {
          const roomCode = message.code ?? message.roomId ?? null;
          setYou(message.you);
          setCode(roomCode);
          setConnection("live");
          seqRef.current = 0;
          stopRejoin();
          if (roomCode && message.token) {
            writeSession({
              code: roomCode,
              token: message.token,
              nick: nickRef.current,
            });
          }
          return;
        }

        if (message.type === "state") {
          queueState(message);
          return;
        }

        if (message.type === "error") {
          const text = message.message || "Błąd serwera.";
          setError(text);
          stopRejoin();
          if (sessionEnded(text)) {
            clearSession();
          }
          setConnection("idle");
          closeSocket();
          return;
        }

        if (message.type === "bye") {
          clearSession();
          stopRejoin();
          setConnection("closed");
          closeSocket();
        }
      };

      ws.onclose = () => {
        if (wsRef.current !== ws) {
          return;
        }
        wsRef.current = null;
        stopPing();
        scheduleRejoin();
      };
    },
    [cancelStateFlush, closeSocket, queueState, scheduleRejoin, startPing, stopPing, stopRejoin],
  );

  connectRef.current = connect;

  useEffect(() => {
    // Wejście na stronę zaczyna od menu. Zapisany pokój służy tylko
    // do ponownego połączenia, gdy karta zostaje otwarta.
    clearSession();
    return () => {
      stopRejoin();
      closeSocket();
    };
  }, [closeSocket, stopRejoin]);

  const play = useCallback(
    ({
      nick = "Ty",
      zone = false,
      botCount = 3,
      color = "blue",
      settings = null,
    } = {}) => {
      connect({
        type: "create",
        nick,
        zone: Boolean(zone),
        fillBots: true,
        botCount,
        color,
        settings,
      });
    },
    [connect],
  );

  const createRoom = useCallback(
    ({ nick = "Ty", zone = false, fillBots = false, settings = null } = {}) => {
      connect({
        type: "create",
        nick,
        zone: Boolean(zone),
        fillBots: Boolean(fillBots),
        settings,
        lobby: true,
      });
    },
    [connect],
  );

  const join = useCallback(
    ({ code: roomCode, nick = "Ty" } = {}) => {
      connect({
        type: "join",
        code: roomCode,
        nick,
      });
    },
    [connect],
  );

  const send = useCallback((payload) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      return;
    }
    ws.send(JSON.stringify(payload));
  }, []);

  const setFillBots = useCallback(
    (fillBots) => send({ type: "settings", fillBots }),
    [send],
  );

  const setReady = useCallback(
    (ready) => send({ type: "ready", ready }),
    [send],
  );

  const updateSettings = useCallback(
    (patch) => send({ type: "settings", ...patch }),
    [send],
  );

  const transferHost = useCallback(
    (to) => send({ type: "transferHost", to }),
    [send],
  );

  const kick = useCallback((id) => send({ type: "kick", id }), [send]);

  const retry = useCallback(() => {
    const session = readSession();
    if (!session) {
      return;
    }
    rejoinUntilRef.current = Date.now() + REJOIN_WINDOW_MS;
    connect(
      {
        type: "join",
        code: session.code,
        nick: session.nick,
        token: session.token,
      },
      { reconnect: true },
    );
  }, [connect]);

  const restart = useCallback(() => {
    seqRef.current = 0;
    send({ type: "restart" });
  }, [send]);

  const sendInput = useCallback((action) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      return;
    }
    seqRef.current += 1;
    ws.send(
      JSON.stringify({
        type: "input",
        direction: directionRef.current,
        action,
        seq: seqRef.current,
      }),
    );
  }, []);

  const setDirection = useCallback(
    (direction) => {
      const previous = directionRef.current;
      const same =
        previous === direction ||
        (previous == null && direction == null) ||
        (previous != null &&
          direction != null &&
          previous.row === direction.row &&
          previous.col === direction.col);
      if (same) {
        return;
      }
      directionRef.current = direction;
      sendInput(null);
    },
    [sendInput],
  );

  const pressBomb = useCallback(() => {
    sendInput("bomb");
  }, [sendInput]);

  const disconnect = useCallback(() => {
    leftRef.current = true;
    stopRejoin();
    clearSession();
    send({ type: "leave" });
    closeSocket();
    setConnection("idle");
    setSnapshot(null);
    setClock(null);
    setPingMs(null);
    setYou(null);
    setCode(null);
    setError(null);
    latestStateRef.current = null;
    latestClockRef.current = null;
    cancelStateFlush();
    seqRef.current = 0;
    directionRef.current = null;
  }, [cancelStateFlush, closeSocket, send, stopRejoin]);

  return {
    connection,
    snapshot,
    you,
    code,
    error,
    clock,
    pingMs,
    play,
    createRoom,
    join,
    restart,
    setFillBots,
    setReady,
    updateSettings,
    transferHost,
    kick,
    retry,
    canRetry: typeof window !== "undefined" && Boolean(readSession()),
    setDirection,
    pressBomb,
    disconnect,
  };
}
