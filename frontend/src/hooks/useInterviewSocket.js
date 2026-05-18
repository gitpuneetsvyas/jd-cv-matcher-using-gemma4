import { useRef, useCallback, useState, useEffect } from 'react';

function wsUrl() {
  // Connect directly to Express in dev (avoids Vite WS proxy edge cases in browsers)
  if (import.meta.env.DEV) {
    return 'ws://localhost:3001/api/interview/ws';
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/api/interview/ws`;
}

export function useInterviewSocket(pairId) {
  const wsRef = useRef(null);
  const timeoutRef = useRef(null);
  const startPromiseRef = useRef(null);
  const pairIdRef = useRef(pairId);

  const [connected, setConnected] = useState(false);
  const [messages, setMessages] = useState([]);
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [sessionEnded, setSessionEnded] = useState(false);
  const [sessionId, setSessionId] = useState(null);
  const [lockedModel, setLockedModel] = useState(null);
  const [awaitingFirstQuestion, setAwaitingFirstQuestion] = useState(false);
  const [isStarting, setIsStarting] = useState(false);

  pairIdRef.current = pairId;

  const clearStartTimeout = () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  };

  const closeSocket = useCallback(() => {
    clearStartTimeout();
    if (wsRef.current) {
      wsRef.current.onclose = null;
      wsRef.current.close();
      wsRef.current = null;
    }
    setConnected(false);
  }, []);

  const connect = useCallback((forceNew = false) => {
    if (!forceNew && wsRef.current?.readyState === WebSocket.CONNECTING) {
      return wsRef.current;
    }

    closeSocket();

    const ws = new WebSocket(wsUrl());
    wsRef.current = ws;

    ws.onopen = () => setConnected(true);
    ws.onclose = () => {
      setConnected(false);
      if (wsRef.current === ws) wsRef.current = null;
    };
    ws.onerror = () => setConnected(false);

    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);

      if (msg.type === 'session_started') {
        setSessionId(msg.sessionId);
        setLockedModel(msg.model_used);
        setTimeRemaining(msg.timeRemainingSec ?? 0);
        setSessionEnded(false);
        setAwaitingFirstQuestion(true);
        setMessages([
          {
            role: 'system',
            content: 'Interview session started. Generating your first question...',
          },
        ]);
        setIsStarting(false);
        clearStartTimeout();
        startPromiseRef.current?.resolve?.();
        startPromiseRef.current = null;
        return;
      }

      if (msg.type === 'assistant_message') {
        setTimeRemaining((prev) => msg.timeRemainingSec ?? prev);
        setAwaitingFirstQuestion(false);
        setMessages((prev) => {
          const filtered = prev.filter(
            (m) => !m.content?.includes('Generating your first question')
          );
          return [
            ...filtered,
            {
              role: 'assistant',
              content: msg.text,
              verification: msg.model_verification,
            },
          ];
        });
        return;
      }

      if (msg.type === 'session_ended') {
        setSessionEnded(true);
        setAwaitingFirstQuestion(false);
        setIsStarting(false);
        clearStartTimeout();
        if (msg.lastMessage) {
          setMessages((prev) => [
            ...prev,
            { role: 'assistant', content: msg.lastMessage },
          ]);
        }
        setMessages((prev) => [
          ...prev,
          { role: 'system', content: `Session ended: ${msg.summary}` },
        ]);
        return;
      }

      if (msg.type === 'error') {
        setIsStarting(false);
        setAwaitingFirstQuestion(false);
        clearStartTimeout();
        const err = new Error(msg.message || 'Interview error');
        startPromiseRef.current?.reject?.(err);
        startPromiseRef.current = null;
        setMessages((prev) => [
          ...prev,
          { role: 'system', content: `Error: ${msg.message}` },
        ]);
      }
    };

    return ws;
  }, [closeSocket]);

  const startInterview = useCallback(
    (targetPairId, modelName) => {
      setIsStarting(true);
      setSessionEnded(false);
      setSessionId(null);
      setMessages([]);
      setAwaitingFirstQuestion(false);
      clearStartTimeout();

      return new Promise((resolve, reject) => {
        startPromiseRef.current = { resolve, reject };

        const ws = connect(true);
        const payload = JSON.stringify({
          type: 'start_interview',
          pairId: targetPairId,
          model_name: modelName,
        });

        const fail = (message) => {
          clearStartTimeout();
          const err = new Error(message);
          if (startPromiseRef.current) {
            startPromiseRef.current.reject(err);
            startPromiseRef.current = null;
          }
          setIsStarting(false);
        };

        const send = () => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(payload);
          }
        };

        let connectTimeout = setTimeout(() => {
          if (ws.readyState !== WebSocket.OPEN) {
            fail(
              'Cannot connect to interview server. Run: cd backend && node src/server.js (port 3001)'
            );
          }
        }, 10000);

        const onOpen = () => {
          clearTimeout(connectTimeout);
          send();
        };

        if (ws.readyState === WebSocket.OPEN) {
          onOpen();
        } else {
          ws.addEventListener('open', onOpen, { once: true });
        }

        ws.addEventListener(
          'error',
          () => {
            clearTimeout(connectTimeout);
            fail('WebSocket connection failed. Is the backend running on port 3001?');
          },
          { once: true }
        );

        // No session_started within 90s
        timeoutRef.current = setTimeout(() => {
          if (startPromiseRef.current) {
            fail(
              'Interview start timed out (90s). Try gemma2:2b for faster responses, or check backend logs.'
            );
          }
        }, 90000);
      });
    },
    [connect]
  );

  const sendMessage = useCallback(
    (text) => {
      if (!sessionId) throw new Error('Interview session not ready yet');
      if (awaitingFirstQuestion) throw new Error('Please wait for the first question');
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
        throw new Error('Connection lost. Click Retry to reconnect.');
      }
      setMessages((prev) => [...prev, { role: 'user', content: text }]);
      wsRef.current.send(JSON.stringify({ type: 'user_message', text }));
    },
    [sessionId, awaitingFirstQuestion]
  );

  const resetSession = useCallback(() => {
    closeSocket();
    setSessionId(null);
    setLockedModel(null);
    setMessages([]);
    setTimeRemaining(0);
    setSessionEnded(false);
    setAwaitingFirstQuestion(false);
    setIsStarting(false);
    startPromiseRef.current = null;
  }, [closeSocket]);

  const sessionReady = Boolean(sessionId) && !sessionEnded;

  return {
    connected,
    messages,
    timeRemaining,
    sessionEnded,
    sessionId,
    sessionReady,
    lockedModel,
    awaitingFirstQuestion,
    isStarting,
    startInterview,
    sendMessage,
    resetSession,
  };
}
