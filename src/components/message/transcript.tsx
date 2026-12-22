// Module: message/transcript
// Responsibility: What every message of the open chat needs to know and can ask for.
// Held in context, and changed only when one of these does, so a word arriving in one
// reply re-renders that reply alone.

import { createContext, useContext } from 'react';
import type { Chat, ChatUiSettings, ModelDescriptor } from '@/lib/types';

export type LightboxImage = { src: string; name?: string };

/** Everything a message can ask of its chat. None of these changes identity while a chat is open. */
export type TranscriptActions = {
  startEditing: (messageId: string) => void;
  stopEditing: () => void;
  saveEdit: (messageId: string, content: string) => void;
  /** Edits the question a reply answers (the way on from a refusal). */
  editQuestionBefore: (replyId: string) => void;
  branch: (messageId: string) => void;
  regenerate: (replyId: string, modelId?: string) => void;
  askToDeleteVersion: (replyId: string) => void;
  openImages: (images: LightboxImage[], index: number) => void;
  /** A phone's long press: the message's actions, in a sheet. */
  openSheet: (messageId: string) => void;
};

export type Transcript = {
  chat: Chat;
  models: ModelDescriptor[];
  isMobile: boolean;
  /** A reply is being written in this chat, here or in another tab. */
  busy: boolean;
  display: ChatUiSettings;
  debugMode: boolean;
  actions: TranscriptActions;
};

const TranscriptContext = createContext<Transcript | null>(null);

export const TranscriptProvider = TranscriptContext.Provider;

export function useTranscript(): Transcript {
  const transcript = useContext(TranscriptContext);
  if (!transcript) throw new Error('A message is shown outside a transcript');
  return transcript;
}
