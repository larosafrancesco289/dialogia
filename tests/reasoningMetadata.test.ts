import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  clampReasoningEffort,
  getDefaultReasoningEffort,
  getModelReasoningInfo,
  getSelectableReasoningEfforts,
} from '@/lib/models/capabilities';
import { resolveDynamicModelId, resolveFirstAvailableModelId } from '@/lib/models/dynamicDefaults';
import { resolveDefaultModelId, resolveTutorModelId } from '@/lib/models/defaultModels';
import type { ModelDescriptor } from '@/lib/types';

const buildModel = (id: string, raw: Record<string, unknown>): ModelDescriptor => ({
  id,
  name: id,
  raw: { supported_parameters: ['reasoning'], ...raw },
});

const FABLE_OR = buildModel('anthropic/claude-fable-5', {
  reasoning: {
    supported_efforts: ['max', 'xhigh', 'high', 'medium', 'low'],
    default_effort: 'high',
    default_enabled: true,
    mandatory: true,
  },
});

const CAPPED_MODEL = buildModel('provider/capped', {
  reasoning: {
    supported_efforts: ['high', 'medium', 'low'],
    default_effort: 'medium',
    default_enabled: true,
    mandatory: false,
  },
});

const OFF_BY_DEFAULT = buildModel('provider/off-by-default', {
  reasoning: {
    supported_efforts: ['high', 'medium', 'low'],
    default_effort: 'medium',
    default_enabled: false,
    mandatory: false,
  },
});

test('getModelReasoningInfo normalizes the OpenRouter reasoning object', () => {
  const info = getModelReasoningInfo(FABLE_OR);
  assert.deepEqual(info?.supportedEfforts, ['low', 'medium', 'high', 'xhigh', 'max']);
  assert.equal(info?.defaultEffort, 'high');
  assert.equal(info?.mandatory, true);
});

test('selectable efforts follow metadata and drop none for mandatory reasoning', () => {
  assert.deepEqual(getSelectableReasoningEfforts(FABLE_OR), [
    'low',
    'medium',
    'high',
    'xhigh',
    'max',
  ]);
  assert.deepEqual(getSelectableReasoningEfforts(CAPPED_MODEL), ['none', 'low', 'medium', 'high']);
});

const supportsXhigh = (model: ModelDescriptor) =>
  getSelectableReasoningEfforts(model).includes('xhigh');

test('xhigh support comes from metadata, with legacy id fallback', () => {
  assert.equal(supportsXhigh(FABLE_OR), true);
  assert.equal(supportsXhigh(CAPPED_MODEL), false);
  // No reasoning object: fall back to known-model id patterns.
  assert.equal(supportsXhigh(buildModel('anthropic/claude-fable-5', {})), true);
  assert.equal(supportsXhigh(buildModel('provider/other', {})), false);
});

test('provider default effort respects default_enabled', () => {
  assert.equal(getDefaultReasoningEffort(FABLE_OR), 'high');
  assert.equal(getDefaultReasoningEffort(CAPPED_MODEL), 'medium');
  assert.equal(getDefaultReasoningEffort(OFF_BY_DEFAULT), 'none');
  assert.equal(getDefaultReasoningEffort(buildModel('provider/no-meta', {})), undefined);
});

test("Anthropic's documented default (high) beats OpenRouter's gateway medium", () => {
  // OpenRouter really publishes default_effort "medium" for Claude models;
  // the model author's documented default is high.
  const fableGatewayMedium = buildModel('anthropic/claude-fable-5', {
    reasoning: {
      supported_efforts: ['max', 'xhigh', 'high', 'medium', 'low'],
      default_effort: 'medium',
      mandatory: true,
    },
  });
  assert.equal(getDefaultReasoningEffort(fableGatewayMedium), 'high');
});

test('Opus 5.5, Haiku 5.5 and Sonnet 5.6 default to medium, whatever the gateway says', () => {
  const gateway = (id: string, effort: string) =>
    buildModel(id, {
      reasoning: {
        supported_efforts: ['max', 'xhigh', 'high', 'medium', 'low'],
        default_effort: effort,
      },
    });
  // OpenRouter publishes "high" for Opus 5.5; Anthropic documents "medium".
  assert.equal(getDefaultReasoningEffort(gateway('anthropic/claude-opus-5.5', 'high')), 'medium');
  assert.equal(
    getDefaultReasoningEffort(gateway('anthropic/claude-haiku-5.5', 'medium')),
    'medium',
  );
  assert.equal(getDefaultReasoningEffort(gateway('anthropic/claude-sonnet-5.5', 'high')), 'high');
  assert.equal(getDefaultReasoningEffort(gateway('anthropic/claude-sonnet-5.6', 'high')), 'medium');
});

test('clampReasoningEffort steps to the nearest supported level', () => {
  assert.equal(clampReasoningEffort('xhigh', CAPPED_MODEL), 'high');
  assert.equal(clampReasoningEffort('minimal', CAPPED_MODEL), 'low');
  // Mandatory reasoning: 'none' clamps up to the weakest supported level.
  assert.equal(clampReasoningEffort('none', FABLE_OR), 'low');
  // Legacy metadata without a reasoning object keeps the old xhigh demotion.
  assert.equal(clampReasoningEffort('xhigh', buildModel('provider/no-meta', {})), 'high');
  // Unknown model (index still hydrating): value passes through untouched.
  assert.equal(clampReasoningEffort('xhigh', undefined), 'xhigh');
});

const orModel = (
  id: string,
  opts: { completion?: number; created?: number } = {},
): ModelDescriptor => ({
  id,
  name: id,
  pricing: { prompt: 0.000001, completion: opts.completion ?? 0.00001, currency: 'usd' },
  raw: { created: opts.created ?? 0 },
});

const alias = (id: string, target: string): ModelDescriptor => ({
  id,
  name: id,
  raw: { alias_target: { slug: target, name: target } },
});

test("a family resolves to the model OpenRouter's alias points to", () => {
  const models = [
    orModel('openai/gpt-6-sol', { created: 300 }),
    orModel('openai/gpt-6-luna', { created: 301 }),
    alias('~openai/gpt-sol-latest', 'openai/gpt-6-sol'),
  ];
  assert.equal(resolveDynamicModelId('~openai/gpt-sol-latest', models), 'openai/gpt-6-sol');
});

test('without the alias entry, a family resolves by name to its newest member', () => {
  const models = [
    orModel('anthropic/claude-opus-5', { created: 100 }),
    orModel('anthropic/claude-opus-5.5', { created: 300 }),
    orModel('anthropic/claude-opus-5.5:batch', { created: 400 }),
    orModel('anthropic/claude-fable-5.1', { created: 500 }),
    orModel('openai/gpt-6-luna-pro', { created: 600 }),
    orModel('openai/gpt-6-luna', { created: 200 }),
  ];
  assert.equal(
    resolveDynamicModelId('~anthropic/claude-opus-latest', models),
    'anthropic/claude-opus-5.5',
  );
  assert.equal(resolveDynamicModelId('~openai/gpt-luna-latest', models), 'openai/gpt-6-luna');
});

test('on a Claude API key a family resolves among its newest-first list', () => {
  const direct = (id: string, created_at: string): ModelDescriptor => ({
    id: `anthropic-direct/${id}`,
    name: id,
    raw: { created_at },
  });
  const models = [
    direct('claude-opus-5-5', '2026-09-22T00:00:00Z'),
    direct('claude-haiku-4-5-20251001', '2025-10-01T00:00:00Z'),
    direct('claude-opus-5', '2026-07-24T00:00:00Z'),
  ];
  assert.equal(
    resolveDynamicModelId('~anthropic/claude-opus-latest', models),
    'anthropic-direct/claude-opus-5-5',
  );
  assert.equal(
    resolveDynamicModelId('~anthropic/claude-haiku-latest', models),
    'anthropic-direct/claude-haiku-4-5-20251001',
  );
});

test("the app's retired aliases map to families, and pins cover an empty list", () => {
  // Which model each pin names changes with every release; that it is a
  // concrete id from the alias's own provider does not.
  for (const [alias, provider] of [
    ['~openai/gpt-latest', 'openai'],
    ['~anthropic/frontier', 'anthropic'],
    ['~x-ai/grok-latest', 'x-ai'],
  ]) {
    assert.match(resolveDynamicModelId(alias, []), new RegExp(`^${provider}/[^~]+$`), alias);
  }
  assert.equal(resolveDynamicModelId('openai/gpt-5.5', []), 'openai/gpt-5.5');
  // An alias the app does not know is a provider's own requestable id.
  assert.equal(
    resolveDynamicModelId('~deepseek/deepseek-pro-latest', []),
    '~deepseek/deepseek-pro-latest',
  );
});

test('the first available preference wins, and a custom server is the last resort', () => {
  const builtIn = (id: string) => id === 'openrouter' || id === 'anthropic';
  const custom = { ...orModel('mine/local'), endpointId: 'mine' };
  const opus = { ...orModel('anthropic-direct/claude-opus-5-5'), endpointId: 'anthropic' };
  assert.equal(
    resolveFirstAvailableModelId(
      ['~openai/gpt-luna-latest', '~anthropic/claude-opus-latest'],
      [custom, opus],
      builtIn,
    ),
    'anthropic-direct/claude-opus-5-5',
  );
  const sonnet = { ...orModel('anthropic-direct/claude-sonnet-5'), endpointId: 'anthropic' };
  assert.equal(
    resolveFirstAvailableModelId(['~openai/gpt-luna-latest'], [custom, sonnet], builtIn),
    'anthropic-direct/claude-sonnet-5',
  );
  assert.equal(
    resolveFirstAvailableModelId(['~openai/gpt-luna-latest'], [custom], builtIn),
    'mine/local',
  );
});

test('new chats start with Claude Haiku on either key, and GPT Luna where Haiku is missing', () => {
  const or = (id: string) => ({ ...orModel(id), endpointId: 'openrouter' });
  const direct = (id: string) => ({ ...orModel(id), endpointId: 'anthropic' });
  assert.equal(
    resolveDefaultModelId([
      or('openai/gpt-6-luna'),
      or('anthropic/claude-haiku-5.5'),
      {
        ...alias('~anthropic/claude-haiku-latest', 'anthropic/claude-haiku-5.5'),
        endpointId: 'openrouter',
      },
    ]),
    'anthropic/claude-haiku-5.5',
  );
  assert.equal(
    resolveDefaultModelId([
      direct('anthropic-direct/claude-opus-5-5'),
      direct('anthropic-direct/claude-haiku-5-5'),
    ]),
    'anthropic-direct/claude-haiku-5-5',
  );
  assert.equal(resolveDefaultModelId([or('openai/gpt-6-luna')]), 'openai/gpt-6-luna');
});

test('the tutor starts with Claude Sonnet 5.6 on a Claude key and Haiku 5.5 elsewhere', () => {
  const or = (id: string) => ({ ...orModel(id), endpointId: 'openrouter' });
  const direct = (id: string) => ({ ...orModel(id), endpointId: 'anthropic' });
  const router = [or('openai/gpt-6-luna'), or('anthropic/claude-haiku-5.5')];
  const claude = [
    direct('anthropic-direct/claude-sonnet-5-6'),
    direct('anthropic-direct/claude-haiku-5-5'),
  ];
  for (const unchosen of [undefined, '~dialogia/tutor']) {
    assert.equal(resolveTutorModelId(unchosen, router), 'anthropic/claude-haiku-5.5');
    assert.equal(resolveTutorModelId(unchosen, claude), claude[0].id);
    assert.equal(resolveTutorModelId(unchosen, [...router, ...claude]), claude[0].id);
    assert.equal(resolveTutorModelId(unchosen, [claude[1]]), claude[1].id);
    assert.equal(resolveTutorModelId(unchosen, [router[0]]), 'openai/gpt-6-luna');
    // Nothing listed yet: the inexpensive one.
    assert.equal(resolveTutorModelId(unchosen, []), 'anthropic/claude-haiku-5.5');
  }
  // Haiku, once chosen, stays Haiku whichever key serves it.
  assert.equal(resolveTutorModelId('anthropic/claude-haiku-5.5', claude), claude[1].id);
  assert.equal(resolveTutorModelId(claude[1].id, [...router, ...claude]), claude[1].id);
});
