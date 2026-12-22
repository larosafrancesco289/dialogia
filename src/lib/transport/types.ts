import type { Usage } from '@/lib/api/normalizers';
import type {
  ModelMessage,
  PluginConfig,
  ToolDefinition,
  ToolCall,
} from '@/lib/transport/contracts';
import type { ProviderSort } from '@/lib/models/providerSort';
import type { ChatCompletion } from '@/lib/transport/completions';
import type { ModelDescriptor } from '@/lib/transport/models';
import type { TransportAuth } from '@/lib/auth/transport';
import type { ReasoningEffort } from '@/lib/types/enums';

export type ToolCallDelta = {
  index: number;
  id?: string;
  type?: 'function';
  function?: {
    name?: string;
    arguments?: string;
  };
};

export type FinishReason = 'stop' | 'tool_calls' | 'length' | 'content_filter';

export type StreamDoneExtras = {
  usage?: Usage;
  annotations?: unknown;
  finishReason?: FinishReason;
  // Provider stop_details payload (Anthropic sends the refusal policy here).
  stopDetails?: unknown;
  toolCalls?: ToolCall[];
  reasoningDetails?: unknown;
};

export type StreamCallbacks = {
  onStart?: () => void;
  onToken?: (delta: string) => void;
  onReasoningToken?: (delta: string) => void;
  onImage?: (dataUrl: string) => void;
  onAnnotations?: (annotations: unknown) => void;
  onToolCallDelta?: (deltas: ToolCallDelta[]) => void;
  /** Settles once the reply is saved; a transport awaits it before it resolves. */
  onDone?: (full: string, extras?: StreamDoneExtras) => void | Promise<void>;
  onError?: (err: Error) => void;
};

export type TransportChatParams = {
  auth: TransportAuth;
  model: string;
  messages: ModelMessage[];
  modalities?: Array<'image' | 'text'>;
  temperature?: number;
  topP?: number;
  maxTokens?: number;
  reasoningEffort?: ReasoningEffort;
  reasoningTokens?: number;
  disableReasoning?: boolean;
  tools?: ToolDefinition[];
  toolChoice?: 'auto' | 'none' | { type: 'function'; function: { name: string } };
  parallelToolCalls?: boolean;
  signal?: AbortSignal;
  providerSort?: ProviderSort;
  zdrOnly?: boolean;
  plugins?: PluginConfig[];
  origin?: string;
};

export type TransportStreamParams = TransportChatParams & { callbacks?: StreamCallbacks };

export type TransportFetchModelsOptions = {
  origin?: string;
  signal?: AbortSignal;
};

/** Asking a provider what it serves, and whether a key is good. */
export type ModelCatalog = {
  fetchModels: (
    auth: TransportAuth,
    opts?: TransportFetchModelsOptions,
  ) => Promise<ModelDescriptor[]>;
  /**
   * Throws `unauthorized` for a key the provider refuses. A provider without
   * it refuses a bad key on its model list, which is asked instead.
   */
  checkKey?: (auth: TransportAuth) => Promise<void>;
};

/** Talking to a provider's models. Loaded with the turn that needs it. */
export type ChatTransport = {
  chatCompletion: (params: TransportChatParams) => Promise<ChatCompletion>;
  streamChatCompletion: (params: TransportStreamParams) => Promise<void>;
};
