// Module: settings/systemPresets
// Responsibility: Instructions a person saved under a name, to use again.

import { v4 as uuidv4 } from 'uuid';
import { repository } from '@/lib/db';

export type SystemPreset = { id: string; name: string; system: string };

const KEY = 'system-presets-v1';

async function readPresets(): Promise<SystemPreset[]> {
  const saved = await repository.readValue(KEY);
  if (!Array.isArray(saved)) return [];
  return saved.filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string');
}

const changePresets = async (change: (presets: SystemPreset[]) => SystemPreset[]) =>
  repository.writeValue(KEY, change(await readPresets()));

export const loadSystemPresets = async (): Promise<SystemPreset[]> =>
  (await readPresets()).sort((a, b) => a.name.localeCompare(b.name));

export async function saveSystemPreset(name: string, system: string): Promise<SystemPreset> {
  const preset: SystemPreset = { id: uuidv4(), name: name.trim() || 'Untitled', system };
  await changePresets((presets) => [...presets, preset]);
  return preset;
}

export const renameSystemPreset = (id: string, name: string): Promise<void> =>
  changePresets((presets) => presets.map((p) => (p.id === id ? { ...p, name } : p)));

export const removeSystemPreset = (id: string): Promise<void> =>
  changePresets((presets) => presets.filter((p) => p.id !== id));
