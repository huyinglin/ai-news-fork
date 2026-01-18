/**
 * useProgressState Hook
 * Manages common state for progress panels
 */

'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  BaseProgressEvent,
  ConnectionStatus,
  StepState,
  StepStatus,
  TaskStatus,
} from './types';

interface UseProgressStateOptions<TEventType extends string> {
  stepOrder: TEventType[];
  stepLabels: Record<TEventType, string>;
  terminalEvents: TEventType[];
}

interface UseProgressStateResult<TEvent extends BaseProgressEvent, TEventType extends string> {
  events: TEvent[];
  setEvents: React.Dispatch<React.SetStateAction<TEvent[]>>;
  connectionStatus: ConnectionStatus;
  setConnectionStatus: React.Dispatch<React.SetStateAction<ConnectionStatus>>;
  elapsed: number;
  stepStates: Map<TEventType, StepState>;
  currentStatus: TaskStatus;
  isRunning: boolean;
  lastEventIdRef: React.MutableRefObject<string | null>;
  startTimeRef: React.MutableRefObject<Date | null>;
  historyLoadedRef: React.MutableRefObject<boolean>;
  handleNewEvent: (event: TEvent) => void;
  loadHistoricalEvents: (events: TEvent[]) => void;
}

export function useProgressState<TEvent extends BaseProgressEvent, TEventType extends string>(
  options: UseProgressStateOptions<TEventType>
): UseProgressStateResult<TEvent, TEventType> {
  const { stepOrder, stepLabels } = options;

  const [events, setEvents] = useState<TEvent[]>([]);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('connecting');
  const [elapsed, setElapsed] = useState(0);

  const lastEventIdRef = useRef<string | null>(null);
  const startTimeRef = useRef<Date | null>(null);
  const historyLoadedRef = useRef(false);

  // Elapsed time tracking
  useEffect(() => {
    if (!startTimeRef.current) return;

    const interval = setInterval(() => {
      if (startTimeRef.current) {
        setElapsed(Math.floor((Date.now() - startTimeRef.current.getTime()) / 1000));
      }
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  // Compute current status first (needed for stepStates)
  const lastEventType = useMemo(() => {
    const lastEvent = events[events.length - 1];
    return lastEvent?.type as TEventType | undefined;
  }, [events]);

  const isCancelled = useMemo(() => {
    return lastEventType === 'CANCELLED' || lastEventType === ('cancelled' as TEventType);
  }, [lastEventType]);

  // Compute step states
  const stepStates = useMemo(() => {
    const states = new Map<TEventType, StepState>();

    for (const step of stepOrder) {
      states.set(step, {
        name: stepLabels[step] ?? step,
        status: 'pending' as StepStatus,
        current: 0,
        total: 0,
      });
    }

    for (const event of events) {
      const eventType = event.type as TEventType;
      const existing = states.get(eventType);
      if (existing) {
        states.set(eventType, {
          ...existing,
          status: event.step.status,
          current: event.step.current,
          total: event.step.total,
          message: event.message,
        });
      }
    }

    // When cancelled, update any in_progress steps to pending to stop spinners
    if (isCancelled) {
      for (const [key, state] of states) {
        // Handle both lowercase and uppercase status formats
        const normalizedStatus = state.status.toLowerCase();
        if (normalizedStatus === 'in_progress') {
          states.set(key, {
            ...state,
            status: 'pending' as StepStatus,
            message: undefined,
          });
        }
      }
    }

    return states;
  }, [events, stepOrder, stepLabels, isCancelled]);

  // Compute current status
  const currentStatus = useMemo((): TaskStatus => {
    const lastEvent = events[events.length - 1];
    if (!lastEvent) return 'running';

    const eventType = lastEvent.type as TEventType;
    if (eventType === 'COMPLETED' || eventType === ('completed' as TEventType)) return 'completed';
    if (eventType === 'FAILED' || eventType === ('failed' as TEventType)) return 'failed';
    if (eventType === 'CANCELLED' || eventType === ('cancelled' as TEventType)) return 'cancelled';

    return 'running';
  }, [events]);

  const isRunning = currentStatus === 'running';

  // Handle new event from subscription
  const handleNewEvent = useCallback((event: TEvent) => {
    setEvents((prev) => {
      if (prev.some((e) => e.id === event.id)) {
        return prev;
      }
      return [...prev, event];
    });

    lastEventIdRef.current = event.id;

    if (!startTimeRef.current) {
      startTimeRef.current = new Date();
    }
  }, []);

  // Load historical events
  const loadHistoricalEvents = useCallback((historicalEvents: TEvent[]) => {
    if (historicalEvents.length === 0) return;

    setEvents(historicalEvents);
    const lastEvent = historicalEvents[historicalEvents.length - 1];
    lastEventIdRef.current = lastEvent?.id ?? null;

    if (historicalEvents[0]) {
      startTimeRef.current = new Date(historicalEvents[0].timestamp);
    }
  }, []);

  return {
    events,
    setEvents,
    connectionStatus,
    setConnectionStatus,
    elapsed,
    stepStates,
    currentStatus,
    isRunning,
    lastEventIdRef,
    startTimeRef,
    historyLoadedRef,
    handleNewEvent,
    loadHistoricalEvents,
  };
}
