// Module: composer/useAttachmentIntake
// Responsibility: Files on their way into a draft, however they come: picked, pasted or
// dropped. What cannot be taken is said, never dropped in silence.

import { useRef, type ClipboardEvent, type DragEvent } from 'react';
import {
  acceptedKinds,
  sortAttachmentPick,
  toAudioAttachment,
  toImageAttachment,
  toPdfAttachment,
  toTextAttachment,
} from '@/lib/attachments/ui';
import { readDraft, writeDraft } from '@/lib/composer/drafts';
import { t } from '@/lib/i18n';
import type { DraftAttachment } from '@/lib/types';

export function useAttachmentIntake({
  scope,
  canSee,
  canHear,
  onSkipped,
}: {
  /** The draft the files go into (`composer/drafts`). */
  scope: string;
  canSee: boolean;
  canHear: boolean;
  onSkipped: (message: string) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const take = async (files: File[]) => {
    if (!files.length) return;
    const count = (kind: DraftAttachment['kind']) =>
      readDraft(scope).attachments.filter((attachment) => attachment.kind === kind).length;
    const pick = sortAttachmentPick(files, {
      canVision: canSee,
      canAudio: canHear,
      existing: {
        pdf: count('pdf'),
        text: count('text'),
        image: count('image'),
        audio: count('audio'),
      },
    });
    if (pick.notice) onSkipped(pick.notice);
    const read = await Promise.all([
      ...pick.pdfs.map((file) => toPdfAttachment(file)),
      ...pick.texts.map((file) => toTextAttachment(file)),
      ...pick.images.map(async (file) => ({ attachment: await toImageAttachment(file) })),
      ...pick.audio.map(async (file) => ({ attachment: await toAudioAttachment(file) })),
    ]);
    // What reading the files found out is said once they are read, with the above.
    const found = read.flatMap((result) => ('notice' in result && result.notice) || []);
    if (found.length) onSkipped([pick.notice, ...found].filter(Boolean).join(' '));
    const taken = read.flatMap(({ attachment }) => attachment ?? []);
    // Into the draft they were given to, though another chat may be open by now.
    if (taken.length) {
      writeDraft(scope, { attachments: [...readDraft(scope).attachments, ...taken] });
    }
  };

  return {
    fileInputRef,
    hint: t('attach.hint', { kinds: acceptedKinds(canSee, canHear) }),
    openPicker: () => fileInputRef.current?.click(),
    onPick: async (input: HTMLInputElement) => {
      await take([...(input.files ?? [])]);
      // Emptied, so the same file can be picked again.
      input.value = '';
    },
    onPaste: (event: ClipboardEvent) => {
      const files = [...event.clipboardData.items].flatMap((item) => item.getAsFile() ?? []);
      if (!files.length) return;
      event.preventDefault();
      void take(files);
    },
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      void take([...event.dataTransfer.files]);
    },
  };
}
