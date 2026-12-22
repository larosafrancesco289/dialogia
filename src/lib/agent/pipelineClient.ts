// Module: agent/pipelineClient
// Responsibility: Provide overridable hooks for provider-aware client functions used by the agent.

import { getChatTransport } from '@/lib/transport/registry';
import type {
  ChatTransport,
  TransportChatParams,
  TransportStreamParams,
} from '@/lib/transport/types';

type ChatParams = TransportChatParams;
type StreamParams = TransportStreamParams;

type ChatHandler = (params: ChatParams) => ReturnType<ChatTransport['chatCompletion']>;
type StreamHandler = (params: StreamParams) => ReturnType<ChatTransport['streamChatCompletion']>;

export type PipelineClient = {
  chatCompletion: ChatHandler;
  streamChatCompletion: StreamHandler;
};

const defaultChatRouter: ChatHandler = (params) =>
  getChatTransport(params.auth?.endpoint.kind).chatCompletion(params);

const defaultStreamRouter: StreamHandler = (params) =>
  getChatTransport(params.auth?.endpoint.kind).streamChatCompletion(params);

export function createPipelineClient(overrides?: Partial<PipelineClient>): PipelineClient {
  return {
    chatCompletion: overrides?.chatCompletion ?? defaultChatRouter,
    streamChatCompletion: overrides?.streamChatCompletion ?? defaultStreamRouter,
  };
}

export function getChatCompletion(client?: PipelineClient): ChatHandler {
  return client?.chatCompletion ?? defaultChatRouter;
}

export function getStreamChatCompletion(client?: PipelineClient): StreamHandler {
  return client?.streamChatCompletion ?? defaultStreamRouter;
}
