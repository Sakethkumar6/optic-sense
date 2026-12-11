import React, { useState } from 'react';
import {
  Brain,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Laptop,
  Loader,
  LogIn,
  LogOut,
  RefreshCcw,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import type { SonyCameraSpec } from '../types/camera';
import type { SelfLearningModelState, HistoryRecord } from '../utils/selfLearningOpticalModel';
import type { UserGear } from '../types/gear';
import {
  buildCoachingPrompt,
  clearCoachMemory,
  countConnectedProviders,
  getActiveModelName,
  getAICoachingReport,
  isAIConnectionReady,
  loadAIPluginConfig,
  loadCoachMemory,
  OPENROUTER_FRONTIER_MODELS,
  saveAIPluginConfig,
  startOpenRouterOAuth,
  SUBSCRIPTION_TIER_MODELS,
  type AIConnectionMode,
  type AIPluginConfig,
  type AIProvider,
  type CoachMemoryEntry,
} from '../utils/aiAdvisorPlugin';

interface AgentViewProps {
  model: SelfLearningModelState;
  history: HistoryRecord[];
  camera: SonyCameraSpec;
  gear: UserGear;
}

const MODE_TABS: {
  mode: AIConnectionMode;
  label: string;
  sub: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  color: string;
}[] = [
  { mode: 'openrouter', label: '1-Click Sign-In', sub: 'OpenRouter OAuth', icon: LogIn, color: '#5B46B3' },
  { mode: 'subscription', label: 'Subscription Pass', sub: 'Managed Gateway', icon: CreditCard, color: '#E56A43' },
  { mode: 'local', label: 'Local Free AI', sub: 'Ollama / LM Studio', icon: Laptop, color: '#1F9668' },
  { mode: 'byok', label: 'Direct API Keys', sub: 'Claude · Gemini · GPT', icon: KeyRound, color: '#128A8A' },
];

const BYOK_PROVIDER_META: Record<AIProvider, { label: string; color: string; docUrl: string; models: string[] }> = {
  gemini: {
    label: 'Gemini',
    color: '#5B46B3',
    docUrl: 'https://aistudio.google.com/app/apikey',
    models: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash'],
  },
  claude: {
    label: 'Claude',
    color: '#E56A43',
    docUrl: 'https://console.anthropic.com/',
    models: ['claude-sonnet-4-6', 'claude-opus-4-6', 'claude-haiku-4-5-20251001'],
  },
  openai: {
    label: 'OpenAI',
    color: '#1F9668',
    docUrl: 'https://platform.openai.com/api-keys',
    models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4-turbo'],
  },
};

function formatMd(text: string): React.ReactNode {
  const lines = text.split('\n');
  return (
    <>
      {lines.map((line, i) => {
        if (line.startsWith('## ')) {
          return (
            <h3 key={i} className="font-serif-display text-base font-semibold text-[#171514] mt-3 mb-1">
              {line.slice(3)}
            </h3>
          );
        }
        if (line.startsWith('### ')) {
          return (
            <h4 key={i} className="text-sm font-bold text-[#4C4943] mt-2 mb-0.5">
              {line.slice(4)}
            </h4>
          );
        }
        if (/^\d+\.\s/.test(line)) {
          return (
            <p key={i} className="text-sm text-[#171514] ml-3 leading-relaxed">
              {line}
            </p>
          );
        }
        if (line.startsWith('- ')) {
          return (
            <p key={i} className="text-sm text-[#171514] ml-3 leading-relaxed">
              • {line.slice(2)}
            </p>
          );
        }
        if (line.startsWith('**') && line.endsWith('**')) {
          return (
            <p key={i} className="text-sm font-bold text-[#171514]">
              {line.slice(2, -2)}
            </p>
          );
        }
        if (line.trim() === '') return <div key={i} className="h-1.5" />;
        return (
          <p key={i} className="text-sm text-[#171514] leading-relaxed">
            {line}
          </p>
        );
      })}
    </>
  );
}

export const AgentView: React.FC<AgentViewProps> = ({
  model,
  history,
  camera,
  gear,
}) => {
  const [config, setConfig] = useState<AIPluginConfig>(() => loadAIPluginConfig());
  const [coachMemory, setCoachMemory] = useState<CoachMemoryEntry[]>(() => loadCoachMemory());
  const [showSecret, setShowSecret] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<string | null>(() => loadCoachMemory()[0]?.reportText ?? null);
  const [error, setError] = useState<string | null>(null);
  const [copiedApp, setCopiedApp] = useState<string | null>(null);

  function updateConfig(patch: Partial<AIPluginConfig>) {
    const next = { ...config, ...patch };
    setConfig(next);
    saveAIPluginConfig(next);
  }

  function updateByokKey(provider: AIProvider, key: string) {
    updateConfig({
      byokKeys: { ...config.byokKeys, [provider]: key },
      enabled: key ? true : config.enabled,
    });
  }

  function updateByokModel(provider: AIProvider, nextModel: string) {
    updateConfig({
      byokModels: { ...config.byokModels, [provider]: nextModel },
    });
  }

  function switchMode(mode: AIConnectionMode) {
    setShowSecret(false);
    updateConfig({
      mode,
      enabled: mode === 'local' ? true : config.enabled,
    });
  }

  async function runCoachingReport() {
    setLoading(true);
    setError(null);
    try {
      const res = await getAICoachingReport(
        model,
        history,
        camera,
        config.includeGearContext ? gear : null,
        config
      );
      setReport(res.text);
      setCoachMemory(res.updatedMemory);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  async function launchExistingSubscription(name: string, url: string) {
    const prompt = buildCoachingPrompt(
      model,
      history,
      camera,
      config.includeGearContext ? gear : null,
      coachMemory
    );
    try {
      await navigator.clipboard.writeText(prompt);
    } catch {
      setError('Allow clipboard access to copy your coaching brief.');
      return;
    }
    setCopiedApp(name);
    window.setTimeout(() => setCopiedApp(null), 3200);
    if (url) window.open(url, '_blank', 'noopener,noreferrer');
  }

  const ready = isAIConnectionReady(config);
  const connectedCount = countConnectedProviders(config);
  const activeModeMeta = MODE_TABS.find((t) => t.mode === config.mode) ?? MODE_TABS[0];
  const activeModel = getActiveModelName(config);

  return (
    <div className="space-y-4 coaching">
      {/* External chat apps only receive text pasted by the user. */}
      <section className="glass-panel rounded-[28px] p-5 space-y-3">
        <div>
          <h3 className="font-serif-display text-lg font-semibold text-[#171514]">
            Use your favorite chat app
          </h3>
          <p className="text-xs text-[#4C4943] mt-0.5">
            Copy a brief with your {camera.shortName} settings, shoot history{config.includeGearContext ? ', gear' : ''} and previous coaching notes. Paste it into a chat for advice. No photos are included.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { name: 'Claude', url: 'https://claude.ai/new', color: '#E56A43' },
            { name: 'ChatGPT', url: 'https://chatgpt.com/', color: '#1F9668' },
            { name: 'Gemini', url: 'https://gemini.google.com/app', color: '#5B46B3' },
          ].map((app) => (
            <button
              key={app.name}
              type="button"
              onClick={() => void launchExistingSubscription(app.name, app.url)}
              className="provider-btn ios-press"
              style={{ borderColor: app.color }}
            >
              {copiedApp === app.name ? (
                <>
                  <Check strokeWidth={2.2} className="w-3.5 h-3.5" />
                  Prompt copied — paste in {app.name}
                </>
              ) : (
                <>
                  Open in {app.name}
                  <ExternalLink strokeWidth={2} className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          ))}
          <button
            type="button"
            onClick={() => void launchExistingSubscription('Clipboard', '')}
            className="px-3.5 py-2 rounded-full liquid-glass-pill text-xs font-bold text-[#171514] inline-flex items-center gap-1.5 cursor-pointer ios-press"
          >
            <Copy strokeWidth={1.85} className="w-3.5 h-3.5 text-[#5B46B3]" />
            {copiedApp === 'Clipboard' ? 'Copied!' : 'Copy coaching brief'}
          </button>
        </div>
      </section>

      {/* In-App Automated AI Plugin Connection */}
      <section className="glass-panel rounded-[28px] overflow-hidden">
        <button
          type="button"
          aria-expanded={settingsOpen}
          onClick={() => setSettingsOpen((o) => !o)}
          className="w-full px-5 py-3.5 flex items-center justify-between cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <Brain strokeWidth={1.8} className="w-4 h-4 text-[#5B46B3]" />
            <span className="text-[14px] font-bold text-[#171514]">Coach connection</span>
            {ready && (
              <span className="px-2 py-0.5 rounded-full bg-[#D9F4EB] text-[#156E4C] text-[10px] font-bold">
                Connected
              </span>
            )}
          </div>
          {settingsOpen ? (
            <ChevronUp strokeWidth={1.8} className="w-4 h-4 text-[#4C4943]" />
          ) : (
            <ChevronDown strokeWidth={1.8} className="w-4 h-4 text-[#4C4943]" />
          )}
        </button>

        {settingsOpen && (
          <div className="px-5 pb-5 pt-3 space-y-4 border-t border-black/8">
            {/* 4 Connection Modes */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {MODE_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = config.mode === tab.mode;
                return (
                  <button
                    key={tab.mode}
                    type="button"
                    onClick={() => switchMode(tab.mode)}
                    className={`p-2.5 rounded-2xl text-left border cursor-pointer ios-press ${
                      active ? 'text-white shadow-sm' : 'bg-white/70 border-white/90 text-[#171514]'
                    }`}
                    style={active ? { backgroundColor: tab.color, borderColor: 'transparent' } : {}}
                  >
                    <Icon strokeWidth={1.9} className="w-4 h-4 mb-1" />
                    <div className="text-xs font-bold leading-tight">{tab.label}</div>
                    <div className={`text-[10.5px] mt-0.5 ${active ? 'text-white/80' : 'text-[#4C4943]'}`}>
                      {tab.sub}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* MODE 1: 1-CLICK OPENROUTER OAUTH SIGN-IN */}
            {config.mode === 'openrouter' && (
              <div className="space-y-3 p-3.5 rounded-2xl bg-white/65 border border-white/90">
                <p className="text-xs text-[#4C4943] leading-relaxed">
                  Connect OpenRouter to generate reports. Availability and fees depend on your model and account.
                </p>

                <div className="flex flex-wrap items-center gap-2.5">
                  {config.openrouterToken ? (
                    <>
                      <span className="px-3 py-1.5 rounded-full bg-[#D9F4EB] text-[#156E4C] text-xs font-bold inline-flex items-center gap-1.5">
                        <Check strokeWidth={2.2} className="w-3.5 h-3.5" />
                        Signed in via OpenRouter
                      </span>
                      <button
                        type="button"
                        onClick={() => updateConfig({ openrouterToken: '' })}
                        className="px-3 py-1.5 rounded-full liquid-glass-pill text-xs font-bold text-[#B84220] inline-flex items-center gap-1 cursor-pointer ios-press"
                      >
                        <LogOut strokeWidth={1.85} className="w-3.5 h-3.5" />
                        Sign out
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void startOpenRouterOAuth()}
                      className="px-4 py-2 rounded-full bg-gradient-to-r from-[#5B46B3] to-[#E56A43] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ios-press shadow-sm"
                    >
                      <LogIn strokeWidth={2} className="w-3.5 h-3.5" />
                      Sign in with OpenRouter
                    </button>
                  )}
                </div>

                <label className="gear-label">
                  Model
                  <select
                    className="gear-input cursor-pointer"
                    value={config.openrouterModel}
                    onChange={(e) => updateConfig({ openrouterModel: e.target.value })}
                  >
                    {OPENROUTER_FRONTIER_MODELS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            {/* MODE 2: MANAGED SUBSCRIPTION GATEWAY */}
            {config.mode === 'subscription' && (
              <div className="space-y-3 p-3.5 rounded-2xl bg-white/65 border border-white/90">
                <p className="text-xs text-[#4C4943] leading-relaxed">
                  Use the gateway address and access token supplied by your subscription provider.
                </p>

                <label className="gear-label">
                  Subscription Gateway URL
                  <input
                    className="gear-input"
                    value={config.subscriptionGatewayUrl}
                    onChange={(e) => updateConfig({ subscriptionGatewayUrl: e.target.value })}
                    placeholder="https://your-worker.workers.dev"
                  />
                </label>

                <label className="gear-label">
                  Subscriber Pass Token
                  <div className="relative">
                    <input
                      type={showSecret ? 'text' : 'password'}
                      className="gear-input w-full pr-10 tabular-nums"
                      value={config.subscriptionToken}
                      onChange={(e) => updateConfig({ subscriptionToken: e.target.value, enabled: true })}
                      placeholder="Enter subscriber pass token"
                    />
                    <button
                      type="button"
                      aria-label={showSecret ? 'Hide token' : 'Show token'}
                      onClick={() => setShowSecret((s) => !s)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B6760] cursor-pointer"
                    >
                      {showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </label>

                <label className="gear-label">
                  Included Subscription Model
                  <select
                    className="gear-input cursor-pointer"
                    value={config.subscriptionModel}
                    onChange={(e) => updateConfig({ subscriptionModel: e.target.value })}
                  >
                    {SUBSCRIPTION_TIER_MODELS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            {/* MODE 3: LOCAL FREE AI (OLLAMA / LM STUDIO) */}
            {config.mode === 'local' && (
              <div className="space-y-3 p-3.5 rounded-2xl bg-white/65 border border-white/90">
                <p className="text-xs text-[#4C4943] leading-relaxed">
                  100% free & private on your own machine — connects to Ollama or LM Studio with zero keys.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="gear-label">
                    Local Endpoint URL
                    <input
                      className="gear-input"
                      value={config.localBaseUrl}
                      onChange={(e) => updateConfig({ localBaseUrl: e.target.value, enabled: true })}
                      placeholder="http://localhost:11434/v1"
                    />
                  </label>
                  <label className="gear-label">
                    Local Model Name
                    <input
                      className="gear-input"
                      value={config.localModel}
                      onChange={(e) => updateConfig({ localModel: e.target.value, enabled: true })}
                      placeholder="llama3.2 or qwen2.5"
                    />
                  </label>
                </div>
              </div>
            )}

            {/* MODE 4: DIRECT BYOK API KEYS (ALL 3 SAVED INDEPENDENTLY!) */}
            {config.mode === 'byok' && (
              <div className="space-y-3 p-3.5 rounded-2xl bg-white/65 border border-white/90">
                <p className="text-xs text-[#4C4943]">
                  Each provider saves its own key & model separately — sign into all three and switch anytime with zero memory loss.
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(Object.keys(BYOK_PROVIDER_META) as AIProvider[]).map((p) => {
                    const hasKey = Boolean(config.byokKeys[p]);
                    const selected = config.provider === p;
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => { setShowSecret(false); updateConfig({ provider: p }); }}
                        className={`py-2 px-2 rounded-xl text-xs font-bold border cursor-pointer ios-press inline-flex items-center justify-center gap-1.5 ${
                          selected ? 'text-white' : 'bg-white/75 border-white/90 text-[#4C4943]'
                        }`}
                        style={
                          selected
                            ? { backgroundColor: BYOK_PROVIDER_META[p].color, borderColor: 'transparent' }
                            : {}
                        }
                      >
                        <span>{BYOK_PROVIDER_META[p].label}</span>
                        {hasKey && (
                          <span
                            className={`w-2 h-2 rounded-full ${selected ? 'bg-white' : 'bg-[#1F9668]'}`}
                            title="Key saved"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                <label className="gear-label">
                  {BYOK_PROVIDER_META[config.provider].label} Model
                  <select
                    className="gear-input cursor-pointer"
                    value={config.byokModels[config.provider]}
                    onChange={(e) => updateByokModel(config.provider, e.target.value)}
                  >
                    {BYOK_PROVIDER_META[config.provider].models.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold text-[#4C4943]">
                      {BYOK_PROVIDER_META[config.provider].label} API Key
                    </span>
                    <a
                      href={BYOK_PROVIDER_META[config.provider].docUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] font-semibold text-[#5B46B3] hover:underline"
                    >
                      Get key →
                    </a>
                  </div>
                  <div className="relative">
                    <input
                      type={showSecret ? 'text' : 'password'}
                      className="gear-input w-full pr-10 tabular-nums"
                      aria-label="Provider API key"
                      value={config.byokKeys[config.provider]}
                      onChange={(e) => updateByokKey(config.provider, e.target.value)}
                      placeholder={`Paste ${BYOK_PROVIDER_META[config.provider].label} key (saved independently)`}
                    />
                    <button
                      type="button"
                      aria-label={showSecret ? 'Hide API key' : 'Show API key'}
                      onClick={() => setShowSecret((s) => !s)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B6760] cursor-pointer"
                    >
                      {showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Shared Options */}
            <div className="flex flex-wrap items-center gap-4 text-sm">
              <label className="flex items-center gap-2 cursor-pointer text-[#171514]">
                <input
                  type="checkbox"
                  checked={config.enabled}
                  onChange={(e) => updateConfig({ enabled: e.target.checked })}
                  className="rounded"
                />
                Enable In-App AI Coach
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-[#171514]">
                <input
                  type="checkbox"
                  checked={config.includeGearContext}
                  onChange={(e) => updateConfig({ includeGearContext: e.target.checked })}
                  className="rounded"
                />
                Include owned gear bag
              </label>
            </div>
          </div>
        )}
      </section>

      {/* Coaching report + Shared Cross-Provider Memory */}
      <section className="glass-panel rounded-[28px] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-serif-display text-xl font-semibold text-[#171514]">
              Personalized Coaching Report
            </h3>
            <p className="text-xs text-[#4C4943] mt-0.5">
              {ready ? `${activeModeMeta.label} · ${activeModel} · ${connectedCount} connected` :
                'Choose a connection to generate a report in OpticSense.'} Your selected model receives the brief when you generate a report.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {coachMemory.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (!window.confirm('Delete all saved coaching reports?')) return;
                  clearCoachMemory();
                  setCoachMemory([]);
                  setReport(null);
                }}
                className="px-3 py-2 rounded-full liquid-glass-pill text-xs font-bold text-[#B84220] inline-flex items-center gap-1 cursor-pointer ios-press"
              >
                <Trash2 strokeWidth={1.85} className="w-3.5 h-3.5" />
                Clear log
              </button>
            )}
            <button
              type="button"
              disabled={loading || !ready}
              onClick={() => void runCoachingReport()}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold cursor-pointer ios-press ${
                !ready
                  ? 'bg-black/10 text-[#6B6760] cursor-not-allowed opacity-65'
                  : 'bg-gradient-to-r from-[#E56A43] to-[#5B46B3] text-white shadow-sm'
              }`}
            >
              {loading ? (
                <Loader strokeWidth={2} className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCcw strokeWidth={2} className="w-3.5 h-3.5" />
              )}
              {loading ? 'Analyzing…' : report ? 'Regenerate' : 'Generate Report'}
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-2xl bg-[#FFF0EE]/90 border border-[#FFB8A8] p-4 flex gap-2.5">
            <TriangleAlert strokeWidth={1.8} className="w-4 h-4 text-[#B84220] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#B84220]">Coaching request failed</p>
              <p className="text-xs text-[#B84220] break-all">{error}</p>
            </div>
          </div>
        )}

        {report && (
          <div className="rounded-2xl bg-gradient-to-br from-[#FAFAFA]/90 to-[#EFEAFF]/40 border border-white/80 p-4 space-y-1">
            {formatMd(report)}
          </div>
        )}
      </section>
    </div>
  );
};
