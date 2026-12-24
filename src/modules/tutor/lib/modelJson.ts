// Module: tutor/lib/modelJson
// Responsibility: the JSON object in a model's reply, however it is wrapped.

import { isRecord } from '@/lib/utils/guards';

function parse(body: string): Record<string, unknown> | undefined {
  try {
    const parsed: unknown = JSON.parse(body);
    return isRecord(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

/** The first JSON object in a model's reply, or undefined. */
export function parseJsonObject(text: string): Record<string, unknown> | undefined {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start < 0 || end <= start) return undefined;
  const object = body.slice(start, end + 1);
  // Maths written as LaTeX leaves backslashes that JSON doesn't allow ("\\sqrt").
  return (
    parse(object) ??
    parse(object.replace(/\\(.)/gs, (m, c) => ('"\\/bfnrtu'.includes(c) ? m : `\\${m}`)))
  );
}
