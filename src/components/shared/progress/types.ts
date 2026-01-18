/**
 * Shared Progress Panel Types
 * Provides common interfaces for all progress panel implementations
 */

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

export type StepStatus =
  | 'pending'
  | 'in_progress'
  | 'completed'
  | 'failed'
  | 'PENDING'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'FAILED';

export type TaskStatus = 'running' | 'completed' | 'failed' | 'cancelled';

export interface StepState {
  name: string;
  status: StepStatus;
  current: number;
  total: number;
  message?: string;
}

export interface BaseProgressEvent {
  id: string;
  type: string;
  timestamp: string | Date;
  message?: string;
  step: {
    status: StepStatus;
    current: number;
    total: number;
  };
  detail?: unknown;
}

export interface ProgressPanelConfig<TEventType extends string> {
  /** Theme accent color (hex) */
  accentColor: string;
  /** Step order for this panel */
  stepOrder: TEventType[];
  /** Step labels map */
  stepLabels: Record<TEventType, string>;
  /** Title shown when running */
  runningTitle: string;
  /** Terminal event types */
  terminalEvents: TEventType[];
  /** Warning timeout in seconds (default 15 * 60) */
  warningTimeoutSeconds?: number;
  /** Whether to show detail items expansion (like HN's content fetching) */
  showDetailItems?: boolean;
  /** Detail item event type (if showDetailItems is true) */
  detailItemEventType?: TEventType;
}

export interface ProgressPanelProps {
  jobId: string;
  onComplete?: () => void;
  onCancel?: () => void;
  loadHistory?: boolean;
}

export interface GenericProgressPanelProps<
  TEvent extends BaseProgressEvent,
  TEventType extends string,
> extends ProgressPanelProps {
  config: ProgressPanelConfig<TEventType>;
  useHistoryQuery: (
    jobId: string,
    enabled: boolean
  ) => {
    data: { events: TEvent[] } | null | undefined;
    isLoading: boolean;
  };
  useSubscription: (
    jobId: string,
    lastEventId: string | null,
    callbacks: {
      onStarted: () => void;
      onData: (event: TEvent) => void;
      onError: (err: unknown) => void;
    }
  ) => void;
  useCancelMutation: () => {
    mutate: () => void;
    isPending: boolean;
  };
  onInvalidate?: () => void;
}
