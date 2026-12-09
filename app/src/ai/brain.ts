// The on-device language model. Downloaded once, cached by the browser, then it
// runs with no network. It never decides anything: it only rewords answers that
// the tools produced and the Guardian approved, and the rewrite is thrown away if
// it changes or invents a single number.
import {useSyncExternalStore} from 'react';
import type {MLCEngineInterface, InitProgressReport} from '@mlc-ai/web-llm';
import {numbersPreserved, inventsNumbers} from '../core/numbers.ts';
import {reviewText} from '../core/guardian.ts';
import {INTENTS, type Intent} from '../core/assistant.ts';

export const MODEL_ID = 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC';
const MODEL_FALLBACK = 'Qwen2.5-0.5B-Instruct-q4f32_1-MLC'; // GPUs without 16-bit float shaders
export const MODEL_LABEL = 'Qwen2.5 0.5B, about 300 MB once';

export type BrainState =
  | {status: 'off'; supported: boolean}
  | {status: 'loading'; progress: number; text: string}
  | {status: 'ready'; model: string}
  | {status: 'error'; error: string};

let engine: MLCEngineInterface | null = null;
let state: BrainState = {status: 'off', supported: typeof navigator !== 'undefined' && 'gpu' in navigator};
const listeners = new Set<() => void>();

function set(next: BrainState) {
  state = next;
  listeners.forEach((l) => l());
}

export function useBrain(): BrainState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
}

export async function loadBrain(): Promise<void> {
  if (state.status === 'loading' || state.status === 'ready') return;
  set({status: 'loading', progress: 0, text: 'Starting'});
  try {
    const webllm = await import('@mlc-ai/web-llm');
    const onProgress = (r: InitProgressReport) => set({status: 'loading', progress: r.progress, text: r.text});
    const f16 = await hasF16();
    const model = f16 ? MODEL_ID : MODEL_FALLBACK;
    engine = await webllm.CreateMLCEngine(model, {initProgressCallback: onProgress});
    set({status: 'ready', model});
  } catch (err) {
    engine = null;
    set({status: 'error', error: err instanceof Error ? err.message : 'Could not start the on-device model'});
  }
}

async function hasF16(): Promise<boolean> {
  try {
    const gpu = (navigator as Navigator & {gpu?: {requestAdapter: () => Promise<{features: Set<string>} | null>}}).gpu;
    const adapter = await gpu?.requestAdapter();
    return Boolean(adapter?.features.has('shader-f16'));
  } catch {
    return false;
  }
}

export type Rewrite = {text: string; used: 'model' | 'tools'; reason: string};

let queue: Promise<unknown> = Promise.resolve();

function serial<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job);
  queue = run.catch(() => undefined);
  return run;
}

/**
 * The model's main job: understand a question the keyword router could not place.
 * It can only pick one of the fixed intents; anything else falls back to 'general'.
 */
export function routeIntent(question: string): Promise<Intent> {
  if (!engine) return Promise.resolve('general');
  const e = engine;
  return serial(async () => {
    const reply = await e.chat.completions.create({
      temperature: 0,
      max_tokens: 6,
      messages: [
        {role: 'system', content: 'Classify a winter storm question. Answer with exactly one word from: travel (driving, roads, going somewhere), heat (power outage, furnace, staying warm indoors), pipes (plumbing, frozen water), outside (being outdoors, shoveling, frostbite, pets), neighbors (checking on family, elderly, neighbors), when (timing of the storm), general.'},
        {role: 'user', content: question},
      ],
    });
    const word = (reply.choices[0]?.message?.content ?? '').toLowerCase().match(/[a-z]+/)?.[0] ?? '';
    return (INTENTS as readonly string[]).includes(word) ? (word as Intent) : 'general';
  });
}

/** Ask the model to make an approved answer warmer and simpler, then verify it. Calls run one at a time. */
export function rewrite(question: string, approved: string): Promise<Rewrite> {
  return serial(() => rewriteNow(question, approved));
}

async function rewriteNow(question: string, approved: string): Promise<Rewrite> {
  if (!engine) return {text: approved, used: 'tools', reason: 'Model not loaded'};
  const reply = await engine.chat.completions.create({
    temperature: 0.2,
    max_tokens: 160,
    messages: [
      {role: 'system', content: 'You rewrite emergency safety answers for a scared person during a winter storm. Use at most 3 short, calm sentences. Keep every number, time and temperature exactly as written. Do not add any new facts, numbers or advice.'},
      {role: 'user', content: `Question: ${question}\nApproved answer: ${approved}\nRewrite:`},
    ],
  });
  const text = (reply.choices[0]?.message?.content ?? '').replace(/[*_#`]/g, '').replace(/\s+/g, ' ').trim();
  if (!text) return {text: approved, used: 'tools', reason: 'the model returned nothing'};
  if (!numbersPreserved(approved, text) || inventsNumbers(approved, text)) return {text: approved, used: 'tools', reason: 'it changed a number'};
  if (reviewText(text).verdict !== 'approve') return {text: approved, used: 'tools', reason: 'the safety agent rejected it'};
  return {text, used: 'model', reason: 'Reworded on this device; every number checked'};
}
