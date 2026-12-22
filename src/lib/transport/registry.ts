// Module: transport/registry
// Responsibility: The client that talks to each kind of provider's models. The set of kinds
// is closed; the endpoints of each are the person's own (`transport/endpointRegistry`).

import { chatCompletion as askAnthropic } from '@/lib/anthropic/chat';
import { streamChatCompletion as streamAnthropic } from '@/lib/anthropic/stream';
import { chatCompletion as askOpenAiStyle } from '@/lib/openrouter/chat';
import { streamChatCompletion as streamOpenAiStyle } from '@/lib/openrouter/stream';
import type { TransportKind } from '@/lib/transport/endpoints';
import type { ChatTransport } from '@/lib/transport/types';

// A person's own server speaks OpenRouter's protocol with two things taken away: the body
// carries only what the endpoint's capabilities declare (`openrouter/endpointBody`), and
// the courtesy headers are dropped (`openrouter/http`). The rest is the same wire protocol
// and must not be forked.
const openAiStyle: ChatTransport = {
  chatCompletion: askOpenAiStyle,
  streamChatCompletion: streamOpenAiStyle,
};

const TRANSPORTS: Record<TransportKind, ChatTransport> = {
  anthropic: { chatCompletion: askAnthropic, streamChatCompletion: streamAnthropic },
  openrouter: openAiStyle,
  'openai-compatible': openAiStyle,
};

export const getChatTransport = (kind: TransportKind = 'openrouter'): ChatTransport =>
  TRANSPORTS[kind];
