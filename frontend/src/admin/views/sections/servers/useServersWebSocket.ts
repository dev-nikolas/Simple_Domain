import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ServersOverviewResponse,
  buildServersWsUrl,
  controlPlaneService,
} from '../../../../services/controlPlaneService';

export type WsConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

const INITIAL_BACKOFF_MS = 1000;
const MAX_BACKOFF_MS = 30000;

function isOverviewPayload(value: unknown): value is ServersOverviewResponse {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return 'services' in candidate || 'nodes' in candidate;
}

function extractOverviewSnapshot(raw: string): ServersOverviewResponse | null {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (isOverviewPayload(parsed)) return parsed;
    if (isOverviewPayload(parsed.data)) {
      return {
        ...parsed.data,
        timestamp:
          parsed.data.timestamp ??
          (typeof parsed.timestamp === 'string' ? parsed.timestamp : undefined),
      };
    }
    if (isOverviewPayload(parsed.payload)) return parsed.payload;
    return null;
  } catch {
    return null;
  }
}

export interface UseServersWebSocketOptions {
  onSnapshot: (snapshot: ServersOverviewResponse) => void;
  onError?: (message: string | null) => void;
}

export function useServersWebSocket({ onSnapshot, onError }: UseServersWebSocketOptions) {
  const [wsState, setWsState] = useState<WsConnectionState>('connecting');
  const [lastValidSnapshotAt, setLastValidSnapshotAt] = useState<string | null>(null);

  const isMountedRef = useRef(true);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const backoffAttemptRef = useRef(0);
  const connectIdRef = useRef(0);

  const onSnapshotRef = useRef(onSnapshot);
  onSnapshotRef.current = onSnapshot;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const clearReconnectTimer = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, []);

  const detachAndCloseSocket = useCallback(() => {
    const existing = wsRef.current;
    if (!existing) return;
    existing.onopen = null;
    existing.onmessage = null;
    existing.onerror = null;
    existing.onclose = null;
    if (existing.readyState === WebSocket.OPEN || existing.readyState === WebSocket.CONNECTING) {
      existing.close();
    }
    wsRef.current = null;
  }, []);

  const connect = useCallback(
    async (isReconnect: boolean) => {
      if (!isMountedRef.current) return;
      clearReconnectTimer();
      detachAndCloseSocket();

      const myConnectId = ++connectIdRef.current;
      setWsState(isReconnect ? 'reconnecting' : 'connecting');

      const scheduleReconnect = () => {
        if (!isMountedRef.current || connectIdRef.current !== myConnectId) return;
        const delayMs = Math.min(INITIAL_BACKOFF_MS * 2 ** backoffAttemptRef.current, MAX_BACKOFF_MS);
        backoffAttemptRef.current += 1;
        setWsState('reconnecting');
        reconnectTimerRef.current = window.setTimeout(() => {
          void connect(true);
        }, delayMs);
      };

      try {
        const { ticket } = await controlPlaneService.getWsTicket();
        if (!isMountedRef.current || connectIdRef.current !== myConnectId) return;

        const ws = new WebSocket(buildServersWsUrl(ticket));
        wsRef.current = ws;

        ws.onopen = () => {
          if (!isMountedRef.current || connectIdRef.current !== myConnectId) return;
          backoffAttemptRef.current = 0;
          setWsState('connected');
          onErrorRef.current?.(null);
        };

        ws.onmessage = (event) => {
          if (!isMountedRef.current || connectIdRef.current !== myConnectId) return;
          if (typeof event.data !== 'string') return;
          const snapshot = extractOverviewSnapshot(event.data);
          if (!snapshot) return;
          onSnapshotRef.current(snapshot);
          setLastValidSnapshotAt(snapshot.timestamp || new Date().toISOString());
          onErrorRef.current?.(null);
        };

        ws.onerror = () => {
          // Let onclose drive reconnection so backoff only advances once per failed socket.
        };

        ws.onclose = () => {
          if (!isMountedRef.current || connectIdRef.current !== myConnectId) return;
          wsRef.current = null;
          scheduleReconnect();
        };
      } catch (err) {
        if (!isMountedRef.current || connectIdRef.current !== myConnectId) return;
        const status = (err as { status?: number } | null)?.status;
        const msg = err instanceof Error ? err.message : 'Error al conectar WebSocket de servidores';
        onErrorRef.current?.(msg);
        if (status === 401 || status === 403) {
          setWsState('disconnected');
          return;
        }
        scheduleReconnect();
      }
    },
    [clearReconnectTimer, detachAndCloseSocket]
  );

  useEffect(() => {
    isMountedRef.current = true;
    void connect(false);
    return () => {
      isMountedRef.current = false;
      connectIdRef.current += 1;
      clearReconnectTimer();
      detachAndCloseSocket();
    };
  }, [clearReconnectTimer, connect, detachAndCloseSocket]);

  const reconnectNow = useCallback(() => {
    backoffAttemptRef.current = 0;
    void connect(wsState !== 'connecting');
  }, [connect, wsState]);

  const markSnapshotValid = useCallback((timestamp?: string) => {
    setLastValidSnapshotAt(timestamp || new Date().toISOString());
  }, []);

  return {
    wsState,
    lastValidSnapshotAt,
    reconnectNow,
    markSnapshotValid,
  };
}
