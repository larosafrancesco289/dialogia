import { lazy, Suspense, useState } from 'react';
import { ResponseContextPanel } from '@/components/message/ResponseContextPanel';
import { useTranscript } from '@/components/message/transcript';
import type { Message } from '@/lib/types';
import { resolveDeveloperPanel } from '@/lib/ui/developerPanel';
import type { SearchSourcesData } from '@/lib/ui/responseActivity';

// Behind two switches in Settings that most people never turn on.
const DebugPanel = lazy(() =>
  import('@/components/message/DebugPanel').then((mod) => ({ default: mod.DebugPanel })),
);

type MessagePanelsProps = {
  message: Message;
  sources?: SearchSourcesData;
  /** The request this reply was asked with, while the debug view captures them. */
  requestBody?: string;
  isWriting: boolean;
  isLast: boolean;
};

/** How the reply came about, above its words: its thinking, tools and sources. */
export function MessagePanels({
  message,
  sources,
  requestBody,
  isWriting,
  isLast,
}: MessagePanelsProps) {
  const { display, debugMode } = useTranscript();
  // Shut or opened by hand, it stays so; until then it follows the setting.
  const [reasoningOpen, setReasoningOpen] = useState<boolean>();
  const [debugOpen, setDebugOpen] = useState(false);
  const { toolCalls = [], reasoning = '' } = message;
  const expanded = reasoningOpen ?? display.showThinkingByDefault;
  const hasContext = !!reasoning.trim() || !!sources || toolCalls.length > 0;
  const developer = resolveDeveloperPanel({
    debugMode,
    debugBody: requestBody,
    showToolCallLog: display.showToolCallLog,
    toolCallCount: toolCalls.length,
  });
  return (
    <>
      {hasContext && (
        <ResponseContextPanel
          reasoning={reasoning}
          toolCalls={toolCalls}
          activity={message.activity}
          sources={sources}
          expanded={expanded}
          onToggle={() => setReasoningOpen(!expanded)}
          isStreaming={isWriting}
          answering={!!message.content.trim()}
        />
      )}
      {developer && (
        <Suspense fallback={null}>
          <DebugPanel
            body={developer.body}
            toolCalls={toolCalls}
            showToolCalls={developer.showToolCalls}
            showRawJson={display.showDebugRawJson}
            highlightToolCalls={isLast}
            expanded={debugOpen}
            onToggle={() => setDebugOpen((open) => !open)}
          />
        </Suspense>
      )}
    </>
  );
}
