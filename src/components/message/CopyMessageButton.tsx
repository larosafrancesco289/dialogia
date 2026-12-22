import { CheckIcon, ClipboardIcon } from '@heroicons/react/24/outline';
import { ActionButton } from '@/components/message/MessageActions';
import { useCopied } from '@/lib/hooks/useCopied';
import { useT } from '@/lib/i18n';

export function CopyMessageButton({ content }: { content: string }) {
  const t = useT();
  const { copied, copy } = useCopied();
  const Icon = copied ? CheckIcon : ClipboardIcon;
  return (
    <ActionButton
      icon={<Icon className="h-4 w-4" />}
      title={t(copied ? 'message.copied' : 'message.copy')}
      ariaLabel={t('message.copyLabel')}
      action="copy"
      onClick={() => void copy(content)}
      showFeedback={copied}
    />
  );
}
