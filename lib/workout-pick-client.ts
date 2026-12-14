/**
 * Asks a model to pick today's workout: Gemini first, always.
 *
 * Gemini is used when it is the coach's provider, or when a separate Gemini
 * key has been saved for the picker. If Gemini is not set up or does not
 * answer, the coach's own provider is asked next. If nothing answers — no key,
 * no signal — the app picks by its own rules, so the button always produces a
 * workout, and the screen says which of these happened.
 *
 * Keys go straight from the phone to the provider, as everywhere else.
 */
import { loadPickHistory, loadPickInjuries, loadPickLibrary } from '@/db/workout-pick-queries';
import { askGeminiFirst } from './ai-gemini-first';
import {
  buildPickPrompt,
  candidatesFor,
  offlinePick,
  parsePick,
  PICK_SYSTEM,
  SPLITS,
  topUp,
  type EquipmentId,
  type Pick,
  type SplitId,
} from './workout-pick';

export type PickSource = { kind: 'ai'; provider: string; model: string } | { kind: 'offline'; reason: string };

export type PickOutcome =
  | { status: 'ok'; picks: Pick[]; why: string | null; source: PickSource; note: string | null }
  | { status: 'empty'; message: string };

export async function pickWorkout(
  opts: { split: SplitId; count: number; equipment: EquipmentId },
  signal?: AbortSignal
): Promise<PickOutcome> {
  const split = SPLITS.find((s) => s.id === opts.split) ?? SPLITS[0];
  const [library, history, injuries] = await Promise.all([loadPickLibrary(), loadPickHistory(), loadPickInjuries()]);
  const candidates = candidatesFor(split, opts.equipment, library, history);
  if (candidates.length === 0) {
    return {
      status: 'empty',
      message: `No ${split.label.toLowerCase()} exercises in the library fit that equipment. Try another equipment option.`,
    };
  }
  const fallback = offlinePick(split, candidates, opts.count, history);
  const prompt = buildPickPrompt({ split, count: opts.count, equipment: opts.equipment, history, injuries }, candidates);

  const res = await askGeminiFirst(
    [
      { role: 'system', content: PICK_SYSTEM },
      { role: 'user', content: prompt },
    ],
    (content) => {
      const parsed = parsePick(content, candidates, opts.count);
      return parsed && parsed.picks.length > 0 ? parsed : null;
    },
    'a workout',
    signal
  );

  if (res.ok) {
    const parsed = res.value;
    const picks = topUp(parsed.picks, fallback, opts.count);
    const filled = picks.length - parsed.picks.length;
    return {
      status: 'ok',
      picks,
      why: parsed.why,
      source: { kind: 'ai', provider: res.provider, model: res.model },
      note:
        [
          res.failures.length ? `${res.failures.join('; ')}, so ${res.provider} picked instead.` : null,
          filled > 0 ? `${res.provider} gave ${parsed.picks.length}; the app added ${filled} to make ${opts.count}.` : null,
        ]
          .filter(Boolean)
          .join(' ') || null,
    };
  }

  return {
    status: 'ok',
    picks: fallback,
    why: null,
    source: {
      kind: 'offline',
      reason: !res.noKey
        ? `No AI answer (${res.failures.join('; ')}). Picked by the app's own rules: most rested muscles first.`
        : "No AI key set. Picked by the app's own rules: most rested muscles first. Add a Gemini key below to have Gemini pick.",
    },
    note: fallback.length < opts.count ? `Only ${fallback.length} exercises fit; there were not ${opts.count}.` : null,
  };
}
