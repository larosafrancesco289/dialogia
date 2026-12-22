import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MessagePanels } from '@/components/message/MessagePanels';
import { TranscriptProvider, type Transcript } from '@/components/message/transcript';
import { createAssistantMessage } from '@/lib/messages/createMessage';
import { resolveDisplayPreferences } from '@/lib/settings/chatDefaults';
import type { Message } from '@/lib/types';
import { makeChat } from '../../../tests/helpers/makeChat';

const transcript: Transcript = {
  chat: makeChat({ id: 'chat-1' }),
  models: [],
  isMobile: false,
  busy: true,
  display: resolveDisplayPreferences(),
  debugMode: false,
  actions: {} as Transcript['actions'],
};

const panelsOf = (message: Partial<Message>) =>
  renderToStaticMarkup(
    createElement(
      TranscriptProvider,
      { value: transcript },
      createElement(MessagePanels, {
        message: { ...createAssistantMessage({ chatId: 'chat-1', content: '' }), ...message },
        isWriting: true,
        isLast: true,
      }),
    ),
  );

test('asking for reasoning shows nothing until the model has thought something', () => {
  assert.equal(panelsOf({ genSettings: { reasoningEffort: 'medium' } }), '');
});

test('the reasoning line is up once there is reasoning, or a tool call', () => {
  assert.match(panelsOf({ reasoning: 'Checking whether this needs work.' }), /Thinking/);
  assert.notEqual(
    panelsOf({
      toolCalls: [{ id: 't1', name: 'web_search', timestamp: 1, status: 'pending', input: {} }],
      activity: [
        {
          id: 't1',
          type: 'tool_call',
          name: 'web_search',
          timestamp: 1,
          status: 'pending',
          input: {},
        },
      ],
    }),
    '',
  );
});
