// Module: composer/submit
// Responsibility: What Enter does with the composer's words: run them as a slash command, or
// send them, opening a chat first if there is none.

import { changeNextMessage, type NextMessageTarget } from '@/lib/composer/nextMessage';
import { DEFAULT_MODEL_ID } from '@/lib/constants';
import type { NoticeTone, UiNextOverrides } from '@/lib/contracts/ui';
import { t } from '@/lib/i18n';
import {
  findModelById,
  getSelectableReasoningEfforts,
  isReasoningSupported,
  resolveDynamicModelId,
} from '@/lib/models';
import {
  ReasoningEffortEnum,
  type DraftAttachment,
  type ModelDescriptor,
  type ReasoningEffort,
} from '@/lib/types';

type CommandContext = NextMessageTarget & {
  models: ModelDescriptor[];
  nextOverrides: UiNextOverrides;
  setNotice: (notice?: string, tone?: NoticeTone) => void;
  defaultModelId?: string;
};

type ComposerSubmitOptions = CommandContext & {
  newChat: () => Promise<void>;
  sendMessage: (text: string, opts: { attachments?: DraftAttachment[] }) => Promise<void>;
  /**
   * Whether the message could go out now. Asked before a chat is opened or the
   * draft cleared: a send that stops at a missing key would otherwise leave an
   * empty chat and take the text with it.
   */
  canSend?: () => boolean;
};

type SubmitArgs = {
  text: string;
  attachments: DraftAttachment[];
  onBeforeSend?: () => void;
  onAfterSend?: () => void;
  onCommandHandled?: () => void;
};

export type ComposerSubmitResult = 'sent' | 'command' | 'noop' | 'blocked';

/**
 * A command's work. `accept` is called once, before anything is awaited, so the composer
 * clears at once and text typed while a setting saves is kept.
 */
type Command = (arg: string, ctx: CommandContext, accept: () => void) => Promise<void> | void;

// Maps, not objects: `/constructor` is something a person can type.
const SWITCH = new Map<string, boolean | 'toggle'>([
  ['on', true],
  ['off', false],
  ['toggle', 'toggle'],
  ['', 'toggle'],
]);

const search: Command = async (arg, ctx, accept) => {
  accept();
  const current = ctx.chat?.settings.features.search ?? ctx.nextOverrides.search;
  const wanted = SWITCH.get(arg);
  const enabled = wanted === 'toggle' ? !current?.enabled : !!wanted;
  await changeNextMessage(ctx, { search: { enabled } });
  const said = ctx.chat
    ? (['slash.searchOn', 'slash.searchOff'] as const)
    : (['slash.searchOnNext', 'slash.searchOffNext'] as const);
  ctx.setNotice(t(said[enabled ? 0 : 1]), 'success');
};

const reasoning: Command = async (arg, ctx, accept) => {
  const effort = arg.toLowerCase() as ReasoningEffort;
  accept();
  const modelId = ctx.chat?.settings.modelId || ctx.nextOverrides.modelId;
  const model = findModelById(
    ctx.models,
    modelId || resolveDynamicModelId(ctx.defaultModelId || DEFAULT_MODEL_ID, ctx.models),
  );
  if (!isReasoningSupported(model)) return ctx.setNotice(t('slash.noThinking'), 'info');
  const selectable = getSelectableReasoningEfforts(model);
  const level = t(`effort.${effort}`);
  if (selectable.length > 0 && !selectable.includes(effort)) {
    return ctx.setNotice(t('slash.effortUnavailable', { level }), 'info');
  }
  await changeNextMessage(ctx, { effort });
  ctx.setNotice(t('slash.effortSet', { level }), 'success');
};

const model: Command = async (arg, ctx, accept) => {
  const chosen =
    findModelById(ctx.models, arg) ??
    ctx.models.find(({ name }) => name?.toLowerCase() === arg.toLowerCase());
  // Handled, not sent, and left in the composer so a typo can be fixed.
  if (!chosen) return ctx.setNotice(t('slash.noSuchModel', { name: arg }));
  accept();
  await changeNextMessage(ctx, { modelId: chosen.id });
  ctx.setNotice(t('slash.modelSet', { name: chosen.name || chosen.id }), 'success');
};

const help: Command = (_arg, ctx, accept) => {
  accept();
  ctx.setNotice(t('slash.helpText'), 'info');
};

const isEffort = (arg: string) =>
  (Object.values(ReasoningEffortEnum) as string[]).includes(arg.toLowerCase());

/** Each command and the arguments it takes; anything else typed after it is a message. */
const COMMANDS = new Map<string, { run: Command; takes: (arg: string) => boolean }>([
  ['search', { run: search, takes: (arg) => SWITCH.has(arg) }],
  ['reasoning', { run: reasoning, takes: isEffort }],
  ['model', { run: model, takes: (arg) => !!arg }],
  ['help', { run: help, takes: () => true }],
]);
const ALIASES = new Map([
  ['web', 'search'],
  ['think', 'reasoning'],
  ['m', 'model'],
]);

/** Runs the words as a command; false when they are not one. */
async function runCommand(text: string, ctx: CommandContext, accept: () => void) {
  const [, name = '', arg = ''] = /^\/(\S*)\s*([\s\S]*)$/.exec(text) ?? [];
  const typed = name.toLowerCase();
  const command = COMMANDS.get(ALIASES.get(typed) ?? typed);
  if (!command?.takes(arg)) return false;
  await command.run(arg, ctx, accept);
  return true;
}

export async function submitComposer(
  options: ComposerSubmitOptions,
  { text, attachments, onBeforeSend, onAfterSend, onCommandHandled }: SubmitArgs,
): Promise<ComposerSubmitResult> {
  const words = text.trim();
  // An attachment on its own is a message; the model is asked about it.
  if (!words && attachments.length === 0) return 'noop';
  if (await runCommand(words, options, () => onCommandHandled?.())) return 'command';
  if (options.canSend && !options.canSend()) return 'blocked';
  if (!options.chat) await options.newChat();
  onBeforeSend?.();
  await options.sendMessage(words, { attachments });
  onAfterSend?.();
  return 'sent';
}
