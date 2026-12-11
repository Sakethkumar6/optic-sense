import type { SelfLearningModelState, HistoryRecord } from './selfLearningOpticalModel';
import type { UserGear } from '../types/gear';
import type { SonyCameraSpec } from '../types/camera';

// ---------------------------------------------------------------------------
// Unified Provider-Agnostic AI Coaching Plugin
// - Stores credentials & model picks SEPARATELY per provider (zero overwrites!)
// - Maintains a shared on-device Coaching Memory Log so switching between
//   Claude, Gemini, OpenAI, OpenRouter, Subscription Pass, or Local Ollama
//   NEVER wipes your portfolio, 12D optical weights, gear bag, or prior advice!
// ---------------------------------------------------------------------------

export type AIConnectionMode = 'openrouter' | 'subscription' | 'local' | 'byok';
export type AIProvider = 'claude' | 'openai' | 'gemini';

export interface AIPluginConfig {
  mode: AIConnectionMode;
  provider: AIProvider; // active provider when mode === 'byok'
  enabled: boolean;
  includeGearContext: boolean;
  /** Separate per-mode & per-provider credentials so signing into all 3 never overwrites! */
  openrouterToken: string;
  openrouterModel: string;
  byokKeys: Record<AIProvider, string>;
  byokModels: Record<AIProvider, string>;
  subscriptionGatewayUrl: string;
  subscriptionToken: string;
  subscriptionModel: string;
  localBaseUrl: string;
  localModel: string;
}

export interface CoachMemoryEntry {
  id: string;
  createdAtMs: number;
  sourceLabel: string; // e.g. "Claude · claude-sonnet-4-6" or "OpenRouter · google/gemini-2.5-flash"
  model: string;
  cameraName: string;
  reportText: string;
  /** Compact 1-line digest injected into future prompts across ANY provider */
  digest: string;
}

export const OPENROUTER_FRONTIER_MODELS = [
  { id: 'google/gemini-2.5-flash', label: 'Gemini 2.5 Flash (Ultra low-cost)' },
  { id: 'anthropic/claude-sonnet-4.6', label: 'Claude Sonnet 4.6 (Frontier)' },
  { id: 'anthropic/claude-haiku-4.5', label: 'Claude Haiku 4.5 (Fast & low-cost)' },
  { id: 'openai/gpt-4o-mini', label: 'GPT-4o Mini (Low-cost)' },
  { id: 'deepseek/deepseek-r1:free', label: 'DeepSeek R1 (Free tier)' },
  { id: 'meta-llama/llama-3.3-70b-instruct:free', label: 'Llama 3.3 70B (Free tier)' },
];

export const SUBSCRIPTION_TIER_MODELS = [
  { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (Included · Fast)' },
  { id: 'claude-haiku-4-5', label: 'Claude Haiku 4.5 (Included · Sharp)' },
  { id: 'gpt-4o-mini', label: 'GPT-4o Mini (Included · Balanced)' },
  { id: 'claude-sonnet-4-6', label: 'Claude Sonnet 4.6 (Pro Tier)' },
];

export const DEFAULT_BYOK_MODELS: Record<AIProvider, string> = {
  claude: 'claude-sonnet-4-6',
  openai: 'gpt-4o-mini',
  gemini: 'gemini-2.5-flash',
};

const CONFIG_KEY = 'opticsense_ai_plugin_v3';
const COACH_MEMORY_KEY = 'opticsense_ai_coach_memory_v1';
const PKCE_VERIFIER_KEY = 'opticsense_or_pkce_verifier';

function xorObfuscate(str: string): string {
  const key = 'OPTICSENSEv3';
  return Array.from(str)
    .map((ch, i) => String.fromCharCode(ch.charCodeAt(0) ^ key.charCodeAt(i % key.length)))
    .join('');
}

function encodeSecret(raw: string): string {
  return raw ? btoa(xorObfuscate(raw)) : '';
}

function decodeSecret(encoded: string): string {
  if (!encoded) return '';
  try {
    return xorObfuscate(atob(encoded));
  } catch {
    return encoded;
  }
}

export function createDefaultAIConfig(): AIPluginConfig {
  return {
    mode: 'openrouter',
    provider: 'gemini',
    enabled: false,
    includeGearContext: true,
    openrouterToken: '',
    openrouterModel: 'google/gemini-2.5-flash',
    byokKeys: { claude: '', openai: '', gemini: '' },
    byokModels: { ...DEFAULT_BYOK_MODELS },
    subscriptionGatewayUrl: '',
    subscriptionToken: '',
    subscriptionModel: 'gemini-2.5-flash',
    localBaseUrl: 'http://localhost:11434/v1',
    localModel: 'llama3.2',
  };
}

export function getActiveModelName(config: AIPluginConfig): string {
  switch (config.mode) {
    case 'openrouter':
      return config.openrouterModel;
    case 'subscription':
      return config.subscriptionModel;
    case 'local':
      return config.localModel;
    case 'byok':
      return config.byokModels[config.provider];
  }
}

export function getActiveSourceLabel(config: AIPluginConfig): string {
  const model = getActiveModelName(config);
  if (config.mode === 'openrouter') return `OpenRouter · ${model}`;
  if (config.mode === 'subscription') return `Subscription Pass · ${model}`;
  if (config.mode === 'local') return `Local AI · ${model}`;
  const label = config.provider === 'claude' ? 'Claude' : config.provider === 'openai' ? 'OpenAI' : 'Gemini';
  return `${label} · ${model}`;
}

export function loadAIPluginConfig(): AIPluginConfig {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return createDefaultAIConfig();
    const parsed = JSON.parse(raw) as Partial<AIPluginConfig>;
    const d = createDefaultAIConfig();
    return {
      ...d,
      ...parsed,
      openrouterToken: parsed.openrouterToken ? decodeSecret(parsed.openrouterToken) : '',
      subscriptionToken: parsed.subscriptionToken ? decodeSecret(parsed.subscriptionToken) : '',
      byokKeys: {
        claude: parsed.byokKeys?.claude ? decodeSecret(parsed.byokKeys.claude) : '',
        openai: parsed.byokKeys?.openai ? decodeSecret(parsed.byokKeys.openai) : '',
        gemini: parsed.byokKeys?.gemini ? decodeSecret(parsed.byokKeys.gemini) : '',
      },
      byokModels: {
        ...d.byokModels,
        ...(parsed.byokModels ?? {}),
      },
    };
  } catch {
    return createDefaultAIConfig();
  }
}

export function saveAIPluginConfig(config: AIPluginConfig): void {
  try {
    localStorage.setItem(
      CONFIG_KEY,
      JSON.stringify({
        ...config,
        openrouterToken: encodeSecret(config.openrouterToken),
        subscriptionToken: encodeSecret(config.subscriptionToken),
        byokKeys: {
          claude: encodeSecret(config.byokKeys.claude),
          openai: encodeSecret(config.byokKeys.openai),
          gemini: encodeSecret(config.byokKeys.gemini),
        },
      })
    );
  } catch {
    // ignore storage quota
  }
}

export function loadCoachMemory(): CoachMemoryEntry[] {
  try {
    const raw = localStorage.getItem(COACH_MEMORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCoachMemory(entries: CoachMemoryEntry[]): void {
  try {
    localStorage.setItem(COACH_MEMORY_KEY, JSON.stringify(entries.slice(0, 8)));
  } catch {
    // ignore storage quota
  }
}

export function appendCoachMemory(
  sourceLabel: string,
  model: string,
  cameraName: string,
  reportText: string
): CoachMemoryEntry[] {
  const cleanedLines = reportText
    .split('\n')
    .map((l) => l.replace(/^#+\s*/, '').replace(/^[-*]\s*/, '').trim())
    .filter((l) => l.length > 18);
  const digest = cleanedLines.slice(0, 2).join(' — ').slice(0, 220);

  const next: CoachMemoryEntry[] = [
    {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAtMs: Date.now(),
      sourceLabel,
      model,
      cameraName,
      reportText,
      digest: digest || reportText.slice(0, 200),
    },
    ...loadCoachMemory(),
  ].slice(0, 8);

  saveCoachMemory(next);
  return next;
}

export function clearCoachMemory(): void {
  try {
    localStorage.removeItem(COACH_MEMORY_KEY);
  } catch {
    // ignore
  }
}

// ---------------------------------------------------------------------------
// OpenRouter Browser OAuth PKCE (1-Click Sign-In without manual API keys!)
// ---------------------------------------------------------------------------

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export async function startOpenRouterOAuth(): Promise<void> {
  const randomBytes = new Uint8Array(32);
  crypto.getRandomValues(randomBytes);
  const verifier = base64UrlEncode(randomBytes);
  sessionStorage.setItem(PKCE_VERIFIER_KEY, verifier);

  const hashBuffer = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const challenge = base64UrlEncode(new Uint8Array(hashBuffer));

  const callbackUrl = `${window.location.origin}${window.location.pathname}`;
  const authUrl = `https://openrouter.ai/auth?callback_url=${encodeURIComponent(
    callbackUrl
  )}&code_challenge=${encodeURIComponent(challenge)}&code_challenge_method=S256`;

  window.location.assign(authUrl);
}

export async function completeOpenRouterOAuthIfPresent(): Promise<boolean> {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code');
  if (!code) return false;

  const verifier = sessionStorage.getItem(PKCE_VERIFIER_KEY);
  sessionStorage.removeItem(PKCE_VERIFIER_KEY);

  const cleanUrl = `${window.location.origin}${window.location.pathname}${window.location.hash}`;
  window.history.replaceState({}, document.title, cleanUrl);

  const res = await fetch('https://openrouter.ai/api/v1/auth/keys', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code,
      ...(verifier ? { code_verifier: verifier, code_challenge_method: 'S256' } : {}),
    }),
  });

  if (!res.ok) {
    throw new Error(`OpenRouter sign-in exchange failed (${res.status})`);
  }

  const data = (await res.json()) as { key?: string };
  if (!data.key) throw new Error('OpenRouter sign-in did not return a session token');

  const current = loadAIPluginConfig();
  saveAIPluginConfig({
    ...current,
    mode: 'openrouter',
    openrouterToken: data.key,
    enabled: true,
  });
  return true;
}

// ---------------------------------------------------------------------------
// Prompt builder — Shared Portfolio + 12D Weights + Gear + Prior Coach Memory
// Strictly metadata & optical learnings (ZERO raw photos!)
// ---------------------------------------------------------------------------

function buildSystemPrompt(): string {
  return `You are OpticSense AI — an expert photography coach embedded in a Sony camera advisor app.
You receive the photographer's complete on-device portfolio metadata, 12D self-learning optical weights, Sony camera specs, owned gear bag, and prior coaching takeaways (even if previous coaching came from a different AI provider).
Build directly on their existing progress without repeating old advice:
1. Specific, actionable photography coaching tailored to their real lenses & body.
2. What their 12D learned biases reveal about their evolving style.
3. Gear gaps or practical lens/filter pairing tips.
4. One concrete next-shoot challenge with exact f-stop, shutter speed, ISO, and focal length.`;
}

export function buildCoachingPrompt(
  model: SelfLearningModelState,
  recentHistory: HistoryRecord[],
  camera: SonyCameraSpec,
  gear: UserGear | null,
  priorMemory: CoachMemoryEntry[] = loadCoachMemory()
): string {
  const lines: string[] = [];

  lines.push(
    `## Camera Body\n${camera.name} (${camera.sensorFormat}, ${camera.cropFactor}× crop, ISO ${camera.nativeIsoMin}–${camera.nativeIsoMax}, ${
      camera.ibisStops > 0 ? `${camera.ibisStops}-stop IBIS` : 'no IBIS'
    })`
  );

  if (gear && gear.lenses.length > 0) {
    lines.push(`\n## Owned Lenses`);
    for (const lens of gear.lenses) {
      const range = lens.zoomMaxMm ? `${lens.focalLengthMm}–${lens.zoomMaxMm}mm` : `${lens.focalLengthMm}mm`;
      lines.push(`- ${lens.name}: ${range} f/${lens.maxAperture}${lens.hasOIS ? ' OIS' : ''}`);
    }
  }

  if (gear && gear.filters.length > 0) {
    lines.push(`\n## Owned Filters`);
    for (const f of gear.filters) {
      if (f.kind === 'ND') lines.push(`- ${f.name}: ND${Math.round(Math.pow(2, f.ndStops ?? 0))} (${f.ndStops} stops)`);
      else if (f.kind === 'Variable-ND') lines.push(`- ${f.name}: Variable ND ${f.variableNdMinStops}–${f.variableNdMaxStops} stops`);
      else lines.push(`- ${f.name} (${f.kind})`);
    }
  }

  if (gear && gear.accessories.length > 0) {
    lines.push(`\n## Accessories`);
    for (const a of gear.accessories) {
      lines.push(`- ${a.name} (${a.kind}${a.tcMultiplier ? ` ${a.tcMultiplier}×` : ''})`);
    }
  }

  lines.push(`\n## On-Device Self-Learning Optical Model (12D SGD + k-NN)`);
  lines.push(
    `- Sessions learned: ${model.totalSessionsLearned}, Feedback updates: ${model.totalFeedbackUpdates}, Shot prototypes: ${model.memory.length}`
  );

  const avg = (arr: number[]) => arr.reduce((s, v) => s + v, 0) / Math.max(1, arr.length);
  const evBias = avg(model.wEv);
  const apBias = avg(model.wAperture);
  const shBias = avg(model.wShutter);
  lines.push(`- EV bias: ${evBias.toFixed(3)} (${evBias > 0.03 ? 'prefers brighter' : evBias < -0.03 ? 'prefers darker/moody' : 'neutral'})`);
  lines.push(`- Aperture bias: ${apBias.toFixed(3)} (${apBias < -0.03 ? 'prefers shallower bokeh' : apBias > 0.03 ? 'prefers deeper focus' : 'neutral'})`);
  lines.push(`- Shutter bias: ${shBias.toFixed(3)} (${shBias < -0.03 ? 'prefers faster freeze' : 'balanced'})`);

  if (recentHistory.length > 0) {
    lines.push(`\n## Shoot Portfolio History (metadata only — zero raw photos)`);
    for (const rec of recentHistory.slice(0, 8)) {
      const r = rec.recommendation;
      lines.push(
        `- [${new Date(rec.createdAtMs).toLocaleDateString()} · ${rec.mode}] ${r.mixSummary} → ${r.headline} (${rec.feedbackApplied ?? 'unrated'})`
      );
    }
  }

  if (priorMemory.length > 0) {
    lines.push(`\n## Shared Prior Coaching Takeaways (continuity across providers)`);
    for (const entry of priorMemory.slice(0, 3)) {
      lines.push(`- [${new Date(entry.createdAtMs).toLocaleDateString()} · ${entry.sourceLabel}]: ${entry.digest}`);
    }
  }

  lines.push(`\n## Coaching Request
1. Build on my existing portfolio & prior takeaways (no generic intro).
2. Summarize what my 12D biases say about my shooting taste.
3. Flag practical gear gaps or lens-pairing advice for my ${camera.shortName}.
4. Give 2 next scenes to practice and 1 concrete challenge with exact settings.`);

  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Transport Callers
// ---------------------------------------------------------------------------

async function callOpenRouter(systemPrompt: string, userPrompt: string, config: AIPluginConfig): Promise<string> {
  if (!config.openrouterToken) throw new Error('Sign in with OpenRouter first to connect.');
  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.openrouterToken}`,
      'HTTP-Referer': window.location.origin,
      'X-Title': 'OpticSense',
    },
    body: JSON.stringify({
      model: config.openrouterModel,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      max_tokens: 1024,
    }),
  });
  if (!response.ok) {
    const err = await response.text().catch(() => response.statusText);
    throw new Error(`OpenRouter error ${response.status}: ${err}`);
  }
  const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
  return data.choices?.[0]?.message?.content ?? '(no response)';
}

async function callSubscriptionGateway(
  systemPrompt: string,
  userPrompt: string,
  config: AIPluginConfig
): Promise<string> {
  if (!config.subscriptionGatewayUrl) {
    throw new Error('Add your Subscription Gateway URL (see workers/ai-subscription-gateway.ts).');
  }
  if (!config.subscriptionToken) {
    throw new Error('Sign in or enter your OpticSense Subscriber Pass token.');
  }
  const response = await fetch(config.subscriptionGatewayUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.subscriptionToken}`,
    },
    body: JSON.stringify({
      model: config.subscriptionModel,
      system: systemPrompt,
      prompt: userPrompt,
    }),
  });
  if (!response.ok) {
    const err = await response.text().catch(() => response.statusText);
    throw new Error(`Subscription gateway error ${response.status}: ${err}`);
  }
  const data = (await response.json()) as { text?: string; reply?: string };
  return data.text ?? data.reply ?? '(no response)';
}

async function callLocalOpenAICompat(
  systemPrompt: string,
  userPrompt: string,
  config: AIPluginConfig
): Promise<string> {
  const base = (config.localBaseUrl || 'http://localhost:11434/v1').replace(/\/+$/, '');
  const response = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: config.localModel || 'llama3.2',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });
  if (!response.ok) {
    const err = await response.text().catch(() => response.statusText);
    throw new Error(`Local AI server error ${response.status}: ${err}`);
  }
  const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
  return data.choices?.[0]?.message?.content ?? '(no response)';
}

async function callClaude(systemPrompt: string, userPrompt: string, apiKey: string, model: string): Promise<string> {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model,
      max_tokens: 1024,
      system: systemPrompt,
      messages: [{ role: 'user', content: userPrompt }],
    }),
  });
  if (!response.ok) {
    const err = await response.text().catch(() => response.statusText);
    throw new Error(`Claude API error ${response.status}: ${err}`);
  }
  const data = (await response.json()) as { content: { type: string; text: string }[] };
  return data.content.find((c) => c.type === 'text')?.text ?? '(no response)';
}

async function callOpenAI(systemPrompt: string, userPrompt: string, apiKey: string, model: string): Promise<string> {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      max_tokens: 1024,
    }),
  });
  if (!response.ok) {
    const err = await response.text().catch(() => response.statusText);
    throw new Error(`OpenAI API error ${response.status}: ${err}`);
  }
  const data = (await response.json()) as { choices: { message: { content: string } }[] };
  return data.choices[0]?.message?.content ?? '(no response)';
}

async function callGemini(systemPrompt: string, userPrompt: string, apiKey: string, model: string): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: { maxOutputTokens: 1024 },
    }),
  });
  if (!response.ok) {
    const err = await response.text().catch(() => response.statusText);
    throw new Error(`Gemini API error ${response.status}: ${err}`);
  }
  const data = (await response.json()) as { candidates: { content: { parts: { text: string }[] } }[] };
  return data.candidates[0]?.content?.parts?.map((p) => p.text).join('') ?? '(no response)';
}

export function isAIConnectionReady(config: AIPluginConfig): boolean {
  if (!config.enabled) return false;
  if (config.mode === 'local') return Boolean(config.localBaseUrl && config.localModel);
  if (config.mode === 'subscription') return Boolean(config.subscriptionGatewayUrl && config.subscriptionToken);
  if (config.mode === 'openrouter') return Boolean(config.openrouterToken);
  return Boolean(config.byokKeys[config.provider]);
}

export function countConnectedProviders(config: AIPluginConfig): number {
  let count = 0;
  if (config.openrouterToken) count++;
  if (config.subscriptionGatewayUrl && config.subscriptionToken) count++;
  if (config.byokKeys.claude) count++;
  if (config.byokKeys.openai) count++;
  if (config.byokKeys.gemini) count++;
  return count;
}

export async function getAICoachingReport(
  model: SelfLearningModelState,
  recentHistory: HistoryRecord[],
  camera: SonyCameraSpec,
  gear: UserGear | null,
  config: AIPluginConfig
): Promise<{ text: string; updatedMemory: CoachMemoryEntry[] }> {
  const system = buildSystemPrompt();
  const prompt = buildCoachingPrompt(model, recentHistory, camera, gear, loadCoachMemory());

  let text: string;
  switch (config.mode) {
    case 'openrouter':
      text = await callOpenRouter(system, prompt, config);
      break;
    case 'subscription':
      text = await callSubscriptionGateway(system, prompt, config);
      break;
    case 'local':
      text = await callLocalOpenAICompat(system, prompt, config);
      break;
    case 'byok': {
      const key = config.byokKeys[config.provider];
      const modelId = config.byokModels[config.provider];
      if (!key) throw new Error(`Add your ${config.provider.toUpperCase()} API key first.`);
      if (config.provider === 'claude') text = await callClaude(system, prompt, key, modelId);
      else if (config.provider === 'openai') text = await callOpenAI(system, prompt, key, modelId);
      else text = await callGemini(system, prompt, key, modelId);
      break;
    }
  }

  const updatedMemory = appendCoachMemory(
    getActiveSourceLabel(config),
    getActiveModelName(config),
    camera.shortName,
    text
  );

  return { text, updatedMemory };
}
