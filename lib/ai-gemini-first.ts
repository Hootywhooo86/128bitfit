/**
 * Asking a model with Gemini first, always: the workout picker and bitrecipe
 * nutrition both use this.
 *
 * Gemini is used when it is the coach's provider, or when a separate Gemini
 * key has been saved (lib/ai-secure.ts). If Gemini is not set up or its answer
 * is not usable, the coach's own provider is asked next. The caller decides
 * what "usable" means, and what to do when nobody answers.
 *
 * Keys go straight from the phone to the provider, as everywhere else.
 */
import { getAiRuntimeConfig } from '@/db/ai-settings';
import { AiCoachError, coachChat, getProviderMeta, type AiProviderId, type ChatMessage } from './ai-coach';
import { getGeminiKey } from './ai-secure';
import { fetchWithTimeout } from './net';
import { describeNetworkFailure } from './net-errors';
import { newestGeminiFlash } from './workout-pick';

type Attempt = { provider: AiProviderId; apiKey: string; model: string; baseUrl: string | null };

/** Who to ask, in order: Gemini, then the coach's provider if that is something else. */
export async function geminiFirstAttempts(): Promise<Attempt[]> {
  const cfg = await getAiRuntimeConfig();
  const list: Attempt[] = [];
  const geminiKey = cfg.provider === 'gemini' && cfg.apiKey ? cfg.apiKey : await getGeminiKey();
  if (geminiKey) {
    list.push({
      provider: 'gemini',
      apiKey: geminiKey,
      model: cfg.provider === 'gemini' ? cfg.model : getProviderMeta('gemini').defaultModel,
      baseUrl: null,
    });
  }
  if (cfg.provider !== 'gemini' && cfg.apiKey) {
    list.push({ provider: cfg.provider, apiKey: cfg.apiKey, model: cfg.model, baseUrl: cfg.baseUrl || null });
  }
  return list;
}

export type GeminiFirstResult<T> =
  | { ok: true; value: T; provider: string; model: string; failures: string[] }
  | { ok: false; failures: string[]; noKey: boolean };

/**
 * Asks each provider in turn until `accept` turns a reply into a value.
 * `accept` returns null for a reply that is not usable; that provider is
 * recorded as having failed and the next one is asked.
 */
export async function askGeminiFirst<T>(
  messages: ChatMessage[],
  accept: (content: string) => T | null,
  what: string,
  signal?: AbortSignal
): Promise<GeminiFirstResult<T>> {
  const failures: string[] = [];
  const list = await geminiFirstAttempts();
  for (const a of list) {
    const label = getProviderMeta(a.provider).label;
    const ask = (model: string) =>
      coachChat({ provider: a.provider, apiKey: a.apiKey, model, baseUrl: a.baseUrl, messages, webSearch: false, signal });
    try {
      let reply;
      try {
        reply = await ask(a.model);
      } catch (e) {
        // A retired Gemini model answers 404. Ask Google what exists and try
        // its newest Flash once, rather than failing on a stale name.
        if (!(a.provider === 'gemini' && e instanceof AiCoachError && e.status === 404)) throw e;
        const newer = await currentGeminiFlash(a.apiKey, signal);
        if (!newer || newer === a.model) throw e;
        reply = await ask(newer);
        a.model = newer;
      }
      const value = accept(reply.content);
      if (value == null) {
        failures.push(`${label} did not answer with ${what}`);
        continue;
      }
      return { ok: true, value, provider: label, model: a.model, failures };
    } catch (e) {
      if (signal?.aborted) throw e;
      const why = e instanceof AiCoachError ? e.message : describeNetworkFailure(e, `${label}`);
      failures.push(`${label}: ${why}`);
    }
  }
  return { ok: false, failures, noKey: list.length === 0 };
}

/** The newest Flash model this Gemini key can use, or null if the list cannot be read. */
async function currentGeminiFlash(apiKey: string, signal?: AbortSignal): Promise<string | null> {
  try {
    const res = await fetchWithTimeout(
      `https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=${encodeURIComponent(apiKey)}`,
      { signal },
      { timeoutMs: 15_000, label: 'Gemini model list' }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { models?: { name?: string; supportedGenerationMethods?: string[] }[] };
    return newestGeminiFlash((data.models ?? []).map((m) => ({ name: m.name ?? '', methods: m.supportedGenerationMethods ?? [] })));
  } catch {
    return null;
  }
}
