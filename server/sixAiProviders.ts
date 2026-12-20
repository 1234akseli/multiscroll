export type SixAiId =
  | 'grok'
  | 'claude'
  | 'midjourney'
  | 'deepseek'
  | 'canva'
  | 'chatgpt'
  | 'perplexi'
  | 'copilot';

export type StudioModeProvider = 'midjourney' | 'deepseek' | 'canva';

export interface ProviderCallOptions {
  systemPrompt?: string;
  timeoutMs?: number;
  responseMimeType?: string;
  temperature?: number;
}

export interface ProviderErrorInfo {
  status: number;
  code: string;
  provider?: string;
  secretNames?: string[];
  message: string;
  isQuotaExceeded: boolean;
  isHighDemand: boolean;
  isAuthError: boolean;
}

export interface ProviderCallResult {
  text: string;
  providerUsed: string;
  modelUsed?: string;
  isNativeProvider: boolean;
  groundingSources: { title: string; uri: string }[];
  imageUrl?: string;
  designUrl?: string;
  designId?: string;
  error?: ProviderErrorInfo;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function classifyProviderError(err: any, providerLabel: string): ProviderErrorInfo {
  const rawMsg = String(err?.message || err || 'Unknown AI provider error');
  const isTimeout = /timeout|abort/i.test(rawMsg) || err?.name === 'AbortError';
  const status =
    Number(err?.status || err?.code || 0) ||
    (rawMsg.includes('429') || /quota|rate.?limit/i.test(rawMsg)
      ? 429
      : rawMsg.includes('503') || /unavailable|overloaded/i.test(rawMsg)
      ? 503
      : isTimeout
      ? 504
      : rawMsg.includes('401') || rawMsg.includes('403') || /unauthorized|forbidden|invalid.?key/i.test(rawMsg)
      ? 401
      : 500);

  const isQuotaExceeded = status === 429 || /RESOURCE_EXHAUSTED|quota|rate.?limit/i.test(rawMsg);
  const isHighDemand = status === 503 || status === 504 || isTimeout || /UNAVAILABLE|overloaded/i.test(rawMsg);
  const isAuthError = status === 401 || status === 403 || /unauthorized|forbidden|api.?key/i.test(rawMsg);
  const code = isQuotaExceeded
    ? 'RESOURCE_EXHAUSTED'
    : isTimeout
    ? 'TIMEOUT'
    : isHighDemand
    ? 'UNAVAILABLE'
    : isAuthError
    ? 'AUTH_ERROR'
    : `HTTP_${status}`;

  return {
    status,
    code,
    provider: providerLabel,
    message: rawMsg.slice(0, 320),
    isQuotaExceeded,
    isHighDemand,
    isAuthError,
  };
}

export const SIX_AI_SPECS: Record<
  SixAiId,
  {
    name: string;
    color: string;
    providerLabel: string;
    endpoint: string;
    model: string;
  }
> = {
  grok: {
    name: 'Grok 3',
    color: '#f8fafc',
    providerLabel: 'xAI Grok',
    endpoint: 'https://api.x.ai/v1/chat/completions',
    model: 'grok-3-latest',
  },
  claude: {
    name: 'Claude 3.7',
    color: '#f59e0b',
    providerLabel: 'Anthropic Claude',
    endpoint: 'https://api.anthropic.com/v1/messages',
    model: 'claude-3-7-sonnet-20250219',
  },
  midjourney: {
    name: 'Midjourney v6',
    color: '#ec4899',
    providerLabel: 'Midjourney API',
    endpoint: process.env.MIDJOURNEY_API_URL || '',
    model: 'midjourney-v6.1',
  },
  deepseek: {
    name: 'DeepSeek V3',
    color: '#06b6d4',
    providerLabel: 'DeepSeek API',
    endpoint: process.env.DEEPSEEK_API_URL || 'https://api.deepseek.com/chat/completions',
    model: 'deepseek-chat',
  },
  canva: {
    name: 'Canva AI',
    color: '#22d3ee',
    providerLabel: 'Canva Connect API',
    endpoint: process.env.CANVA_API_URL || 'https://api.canva.com/rest/v1/designs',
    model: 'canva-connect-v1',
  },
  chatgpt: {
    name: 'ChatGPT 4o',
    color: '#10b981',
    providerLabel: 'OpenAI GPT-4o',
    endpoint: 'https://api.openai.com/v1/chat/completions',
    model: 'gpt-4o',
  },
  perplexi: {
    name: 'Perplexity',
    color: '#a855f7',
    providerLabel: 'Perplexity Sonar',
    endpoint: 'https://api.perplexity.ai/chat/completions',
    model: 'sonar-pro',
  },
  copilot: {
    name: 'Copilot',
    color: '#38bdf8',
    providerLabel: 'GitHub Copilot Models',
    endpoint: 'https://models.inference.ai.azure.com/chat/completions',
    model: 'gpt-4o-mini',
  },
};

export function getSpecialistIdForMode(mode: 'game' | 'app' | 'filter'): StudioModeProvider {
  if (mode === 'game') return 'midjourney';
  if (mode === 'app') return 'deepseek';
  return 'canva';
}

export function getMissingProviderInfo(mode: 'game' | 'app' | 'filter'): ProviderErrorInfo {
  if (mode === 'game') {
    return {
      status: 401,
      code: 'MISSING_PROVIDER_KEY',
      provider: 'Midjourney',
      secretNames: ['MIDJOURNEY_API_KEY', 'MIDJOURNEY_API_URL'],
      message:
        'Mode créatif local actif. Ajoutez MIDJOURNEY_API_KEY et MIDJOURNEY_API_URL dans Settings > Secrets pour générer les visuels Midjourney en direct (ou ANTHROPIC_API_KEY / OPENAI_API_KEY / DEEPSEEK_API_KEY pour le code).',
      isQuotaExceeded: false,
      isHighDemand: false,
      isAuthError: true,
    };
  }
  if (mode === 'app') {
    return {
      status: 401,
      code: 'MISSING_PROVIDER_KEY',
      provider: 'DeepSeek',
      secretNames: ['DEEPSEEK_API_KEY'],
      message:
        'Mode créatif local actif. Ajoutez DEEPSEEK_API_KEY dans Settings > Secrets pour activer DeepSeek V3 en direct sur les applications.',
      isQuotaExceeded: false,
      isHighDemand: false,
      isAuthError: true,
    };
  }
  return {
    status: 401,
    code: 'MISSING_PROVIDER_KEY',
    provider: 'Canva',
    secretNames: ['CANVA_ACCESS_TOKEN'],
    message:
      'Mode créatif local actif. Ajoutez CANVA_ACCESS_TOKEN dans Settings > Secrets pour connecter Canva Connect API en direct sur les filtres.',
    isQuotaExceeded: false,
    isHighDemand: false,
    isAuthError: true,
  };
}

async function callOpenAiCompatible(
  url: string,
  apiKey: string,
  model: string,
  prompt: string,
  systemPrompt?: string,
  timeoutMs: number = 18000,
  jsonMode: boolean = false,
  fallbackModel?: string
): Promise<string> {
  const attemptRequest = async (useModel: string, useJsonMode: boolean): Promise<string> => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const messages: { role: string; content: string }[] = [];
      if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
      messages.push({ role: 'user', content: prompt });

      const body: Record<string, any> = { model: useModel, messages };
      if (useJsonMode) {
        body.response_format = { type: 'json_object' };
      }

      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        throw Object.assign(new Error(`HTTP ${res.status}${errBody ? `: ${errBody.slice(0, 180)}` : ''}`), {
          status: res.status,
        });
      }
      const json: any = await res.json();
      return json?.choices?.[0]?.message?.content || '';
    } finally {
      clearTimeout(timeout);
    }
  };

  try {
    return await attemptRequest(model, jsonMode);
  } catch (err: any) {
    const status = Number(err?.status || 0);
    const msg = String(err?.message || '');
    if (status === 400 && jsonMode && /response_format|json_object|json/i.test(msg)) {
      return attemptRequest(model, false);
    }
    if ((status === 400 || status === 404) && fallbackModel && fallbackModel !== model) {
      return attemptRequest(fallbackModel, jsonMode).catch(() =>
        jsonMode ? attemptRequest(fallbackModel, false) : Promise.reject(err)
      );
    }
    if (status === 503 || status === 504 || err?.name === 'AbortError') {
      await sleep(500);
      return attemptRequest(model, jsonMode);
    }
    throw err;
  }
}

async function callAnthropicMessages(
  apiKey: string,
  model: string,
  prompt: string,
  systemPrompt?: string,
  timeoutMs: number = 22000
): Promise<string> {
  const attemptAnthropic = async (useModel: string): Promise<string> => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: useModel,
          max_tokens: 8192,
          ...(systemPrompt ? { system: systemPrompt } : {}),
          messages: [{ role: 'user', content: prompt }],
        }),
        signal: controller.signal,
      });
      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        throw Object.assign(new Error(`Anthropic HTTP ${res.status}${errBody ? `: ${errBody.slice(0, 180)}` : ''}`), {
          status: res.status,
        });
      }
      const json: any = await res.json();
      const parts = Array.isArray(json?.content) ? json.content : [];
      return parts.map((p: any) => p?.text || '').join('\n').trim();
    } finally {
      clearTimeout(timeout);
    }
  };

  try {
    return await attemptAnthropic(model);
  } catch (err: any) {
    const status = Number(err?.status || 0);
    if (status === 400 || status === 404) {
      const backups = ['claude-sonnet-4-20250514', 'claude-3-5-sonnet-latest'].filter((m) => m !== model);
      for (const backup of backups) {
        try {
          return await attemptAnthropic(backup);
        } catch {
          // try next backup
        }
      }
    }
    if (status === 503 || status === 504 || err?.name === 'AbortError') {
      await sleep(500);
      return attemptAnthropic(model);
    }
    throw err;
  }
}

/**
 * Genuine Midjourney REST Gateway integration (supports standard /mj/submit/imagine + /mj/task/:id/fetch
 * as well as synchronous Imagine endpoints when MIDJOURNEY_API_URL and MIDJOURNEY_API_KEY are set).
 */
export async function callMidjourneyImagine(
  artPrompt: string,
  timeoutMs: number = 28000
): Promise<{ imageUrl?: string; taskId?: string; promptUsed: string; error?: ProviderErrorInfo } | null> {
  const mjKey = (process.env.MIDJOURNEY_API_KEY || '').trim();
  const mjUrl = (process.env.MIDJOURNEY_API_URL || '').trim().replace(/\/$/, '');
  if (!mjKey) {
    return null;
  }
  if (!mjUrl) {
    return {
      promptUsed: artPrompt,
      error: {
        status: 401,
        code: 'MISSING_PROVIDER_KEY',
        provider: 'Midjourney',
        secretNames: ['MIDJOURNEY_API_URL'],
        message:
          'MIDJOURNEY_API_KEY détectée, mais MIDJOURNEY_API_URL est manquant dans Settings > Secrets (URL de votre passerelle REST Midjourney).',
        isQuotaExceeded: false,
        isHighDemand: false,
        isAuthError: true,
      },
    };
  }

  const submitUrl = /\/imagine|\/submit|\/generate/i.test(mjUrl)
    ? mjUrl
    : `${mjUrl}/mj/submit/imagine`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(submitUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${mjKey}`,
        'mj-api-secret': mjKey,
        'X-API-KEY': mjKey,
      },
      body: JSON.stringify({
        prompt: `${artPrompt} --ar 1:1 --v 6.1 --stylize 250`,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw Object.assign(new Error(`Midjourney HTTP ${res.status}: ${body.slice(0, 180)}`), {
        status: res.status,
      });
    }

    const data: any = await res.json();
    const immediateUrl =
      data?.imageUrl ||
      data?.image_url ||
      data?.url ||
      data?.data?.imageUrl ||
      data?.data?.image_url ||
      (Array.isArray(data?.images) ? data.images[0] : undefined);

    if (typeof immediateUrl === 'string' && /^https?:\/\//i.test(immediateUrl)) {
      return {
        imageUrl: immediateUrl,
        taskId: String(data?.result || data?.task_id || data?.id || ''),
        promptUsed: artPrompt,
      };
    }

    const taskId = String(data?.result || data?.taskId || data?.task_id || data?.id || '').trim();
    if (!taskId) {
      return { promptUsed: artPrompt };
    }

    const baseRoot = mjUrl.replace(/\/mj\/submit\/imagine.*$/i, '').replace(/\/v\d+\/.*$/i, '');
    const pollUrl = `${baseRoot}/mj/task/${encodeURIComponent(taskId)}/fetch`;
    const deadline = Date.now() + Math.max(4000, timeoutMs - 4000);

    while (Date.now() < deadline) {
      await sleep(1800);
      const pollRes = await fetch(pollUrl, {
        headers: {
          Authorization: `Bearer ${mjKey}`,
          'mj-api-secret': mjKey,
          'X-API-KEY': mjKey,
        },
        signal: controller.signal,
      }).catch(() => null);

      if (!pollRes || !pollRes.ok) continue;
      const pollData: any = await pollRes.json().catch(() => null);
      const img =
        pollData?.imageUrl ||
        pollData?.image_url ||
        pollData?.url ||
        (Array.isArray(pollData?.imageUrls) ? pollData.imageUrls[0]?.url || pollData.imageUrls[0] : undefined);

      if (typeof img === 'string' && /^https?:\/\//i.test(img)) {
        return { imageUrl: img, taskId, promptUsed: artPrompt };
      }
      if (pollData?.status === 'FAILURE' || pollData?.status === 'FAILED') {
        throw new Error(String(pollData?.failReason || 'Midjourney generation failed'));
      }
    }

    return { taskId, promptUsed: artPrompt };
  } catch (err: any) {
    return {
      promptUsed: artPrompt,
      error: classifyProviderError(err, 'Midjourney'),
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Genuine Canva Connect REST API integration (uses CANVA_ACCESS_TOKEN / CANVA_API_KEY)
 * to create/sync a real Canva design card for AR filter overlays & graphics.
 */
export async function callCanvaConnectDesign(
  title: string,
  prompt: string,
  timeoutMs: number = 14000
): Promise<{ designId?: string; designUrl?: string; thumbnailUrl?: string; error?: ProviderErrorInfo } | null> {
  const token = (process.env.CANVA_ACCESS_TOKEN || process.env.CANVA_API_KEY || '').trim();
  if (!token) {
    return null;
  }

  const endpoint = (process.env.CANVA_API_URL || 'https://api.canva.com/rest/v1/designs').trim();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const cleanTitle = `${title} · ${prompt}`.slice(0, 120);
    let res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        design_type: { type: 'custom', width: 1080, height: 1080 },
        title: cleanTitle,
      }),
      signal: controller.signal,
    });

    if (res.status === 400) {
      res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          design_type: { type: 'preset', name: 'doc' },
          title: cleanTitle,
        }),
        signal: controller.signal,
      });
    }

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw Object.assign(new Error(`Canva HTTP ${res.status}: ${body.slice(0, 180)}`), {
        status: res.status,
      });
    }

    const data: any = await res.json();
    const design = data?.design || data;
    return {
      designId: design?.id ? String(design.id) : undefined,
      designUrl: design?.urls?.edit_url || design?.urls?.view_url || design?.url || undefined,
      thumbnailUrl: design?.thumbnail?.url || undefined,
    };
  } catch (err: any) {
    return {
      error: classifyProviderError(err, 'Canva'),
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function callSixAiProvider(
  aiId: SixAiId,
  prompt: string,
  options: ProviderCallOptions = {}
): Promise<ProviderCallResult | null> {
  const spec = SIX_AI_SPECS[aiId];
  const groundingSources: { title: string; uri: string }[] = [];
  const timeoutMs = options.timeoutMs ?? 20000;
  const jsonMode = options.responseMimeType === 'application/json';

  try {
    if (aiId === 'deepseek' && process.env.DEEPSEEK_API_KEY) {
      const text = await callOpenAiCompatible(
        spec.endpoint,
        process.env.DEEPSEEK_API_KEY,
        spec.model,
        prompt,
        options.systemPrompt,
        timeoutMs,
        jsonMode
      );
      if (text) {
        return {
          text,
          providerUsed: spec.providerLabel,
          modelUsed: spec.model,
          isNativeProvider: true,
          groundingSources,
        };
      }
    }

    if (aiId === 'midjourney') {
      const mj = await callMidjourneyImagine(prompt, timeoutMs);
      if (mj?.error) {
        return {
          text: '',
          providerUsed: spec.providerLabel,
          isNativeProvider: false,
          groundingSources,
          error: mj.error,
        };
      }
      if (mj?.imageUrl || mj?.taskId) {
        return {
          text: mj.imageUrl
            ? `Artwork Midjourney généré (${mj.imageUrl})`
            : `Tâche Midjourney soumise (#${mj.taskId})`,
          providerUsed: spec.providerLabel,
          modelUsed: spec.model,
          isNativeProvider: true,
          groundingSources,
          imageUrl: mj.imageUrl,
        };
      }
    }

    if (aiId === 'canva') {
      const cv = await callCanvaConnectDesign('Filtre AR MultiScroll', prompt, timeoutMs);
      if (cv?.error) {
        return {
          text: '',
          providerUsed: spec.providerLabel,
          isNativeProvider: false,
          groundingSources,
          error: cv.error,
        };
      }
      if (cv?.designId || cv?.designUrl) {
        return {
          text: `Design Canva synchronisé (#${cv.designId || 'ok'})`,
          providerUsed: spec.providerLabel,
          modelUsed: spec.model,
          isNativeProvider: true,
          groundingSources,
          designId: cv.designId,
          designUrl: cv.designUrl,
        };
      }
    }

    if (aiId === 'grok' && process.env.XAI_API_KEY) {
      const text = await callOpenAiCompatible(
        spec.endpoint,
        process.env.XAI_API_KEY,
        spec.model,
        prompt,
        options.systemPrompt,
        timeoutMs,
        jsonMode,
        'grok-2-latest'
      );
      if (text) {
        return {
          text,
          providerUsed: spec.providerLabel,
          modelUsed: spec.model,
          isNativeProvider: true,
          groundingSources,
        };
      }
    }

    if (aiId === 'claude' && process.env.ANTHROPIC_API_KEY) {
      const text = await callAnthropicMessages(
        process.env.ANTHROPIC_API_KEY,
        spec.model,
        prompt,
        options.systemPrompt,
        timeoutMs
      );
      if (text) {
        return {
          text,
          providerUsed: spec.providerLabel,
          modelUsed: spec.model,
          isNativeProvider: true,
          groundingSources,
        };
      }
    }

    if (aiId === 'chatgpt' && process.env.OPENAI_API_KEY) {
      const text = await callOpenAiCompatible(
        spec.endpoint,
        process.env.OPENAI_API_KEY,
        spec.model,
        prompt,
        options.systemPrompt,
        timeoutMs,
        jsonMode,
        'gpt-4o-mini'
      );
      if (text) {
        return {
          text,
          providerUsed: spec.providerLabel,
          modelUsed: spec.model,
          isNativeProvider: true,
          groundingSources,
        };
      }
    }

    if (aiId === 'perplexi' && process.env.PERPLEXITY_API_KEY) {
      const text = await callOpenAiCompatible(
        spec.endpoint,
        process.env.PERPLEXITY_API_KEY,
        spec.model,
        prompt,
        options.systemPrompt,
        timeoutMs,
        false,
        'sonar'
      );
      if (text) {
        return {
          text,
          providerUsed: spec.providerLabel,
          modelUsed: spec.model,
          isNativeProvider: true,
          groundingSources,
        };
      }
    }

    const copilotKey = process.env.COPILOT_API_KEY || process.env.GITHUB_TOKEN;
    if (aiId === 'copilot' && copilotKey) {
      const text = await callOpenAiCompatible(
        spec.endpoint,
        copilotKey,
        spec.model,
        prompt,
        options.systemPrompt,
        timeoutMs,
        jsonMode
      );
      if (text) {
        return {
          text,
          providerUsed: spec.providerLabel,
          modelUsed: spec.model,
          isNativeProvider: true,
          groundingSources,
        };
      }
    }
  } catch (err: any) {
    const info = classifyProviderError(err, spec.providerLabel);
    console.warn(`[6-AI Provider ${aiId}] API error (${info.status} ${info.code}):`, info.message.slice(0, 180));
    return {
      text: '',
      providerUsed: spec.providerLabel,
      isNativeProvider: false,
      groundingSources,
      error: info,
    };
  }

  return null;
}

export function hasAnyLiveChatLlmKey(): boolean {
  return Boolean(
    process.env.DEEPSEEK_API_KEY ||
      process.env.ANTHROPIC_API_KEY ||
      process.env.OPENAI_API_KEY ||
      process.env.XAI_API_KEY ||
      process.env.PERPLEXITY_API_KEY ||
      process.env.COPILOT_API_KEY ||
      process.env.GITHUB_TOKEN
  );
}

/**
 * Picks the best configured live text LLM in priority order based on studio mode.
 * Never uses Gemini.
 */
export function pickConfiguredTextAiForMode(mode: 'game' | 'app' | 'filter'): SixAiId | null {
  if (mode === 'app' && process.env.DEEPSEEK_API_KEY) return 'deepseek';
  if (process.env.ANTHROPIC_API_KEY) return 'claude';
  if (process.env.OPENAI_API_KEY) return 'chatgpt';
  if (process.env.DEEPSEEK_API_KEY) return 'deepseek';
  if (process.env.XAI_API_KEY) return 'grok';
  if (process.env.PERPLEXITY_API_KEY) return 'perplexi';
  if (process.env.COPILOT_API_KEY || process.env.GITHUB_TOKEN) return 'copilot';
  return null;
}

export function getActiveSixAiProvidersSummary(): Record<SixAiId, { name: string; liveBackend: string }> {
  return {
    grok: {
      name: 'Grok 3',
      liveBackend: process.env.XAI_API_KEY ? 'xAI API' : 'Grok Analyst Engine',
    },
    claude: {
      name: 'Claude 3.7',
      liveBackend: process.env.ANTHROPIC_API_KEY ? 'Anthropic API' : 'Claude Code Builder',
    },
    midjourney: {
      name: 'Midjourney v6',
      liveBackend: process.env.MIDJOURNEY_API_KEY && process.env.MIDJOURNEY_API_URL ? 'Midjourney API' : 'Midjourney Studio SVG/Art',
    },
    deepseek: {
      name: 'DeepSeek V3',
      liveBackend: process.env.DEEPSEEK_API_KEY ? 'DeepSeek API' : 'DeepSeek Logic & DOM Engine',
    },
    canva: {
      name: 'Canva AI',
      liveBackend: process.env.CANVA_ACCESS_TOKEN || process.env.CANVA_API_KEY ? 'Canva Connect API' : 'Canva Vector AR Engine',
    },
    chatgpt: {
      name: 'ChatGPT 4o',
      liveBackend: process.env.OPENAI_API_KEY ? 'OpenAI API' : 'Node VM Audit Engine',
    },
    perplexi: {
      name: 'Perplexity',
      liveBackend: process.env.PERPLEXITY_API_KEY ? 'Perplexity Sonar' : 'Perplexity VFX Shaders',
    },
    copilot: {
      name: 'Copilot',
      liveBackend: process.env.COPILOT_API_KEY || process.env.GITHUB_TOKEN ? 'GitHub Copilot Models' : 'Copilot WebAudio Synth',
    },
  };
}

export interface SixAiHealthEntry {
  id: SixAiId;
  name: string;
  color: string;
  providerLabel: string;
  model: string;
  backendLabel: string;
  hasKey: boolean;
  status: 'live_api' | 'studio_engine' | 'error';
  latencyMs: number;
  detail: string;
}

export function hasProviderKeyConfigured(aiId: SixAiId): boolean {
  switch (aiId) {
    case 'grok':
      return Boolean((process.env.XAI_API_KEY || '').trim());
    case 'claude':
      return Boolean((process.env.ANTHROPIC_API_KEY || '').trim());
    case 'midjourney':
      return Boolean((process.env.MIDJOURNEY_API_KEY || '').trim() && (process.env.MIDJOURNEY_API_URL || '').trim());
    case 'deepseek':
      return Boolean((process.env.DEEPSEEK_API_KEY || '').trim());
    case 'canva':
      return Boolean((process.env.CANVA_ACCESS_TOKEN || process.env.CANVA_API_KEY || '').trim());
    case 'chatgpt':
      return Boolean((process.env.OPENAI_API_KEY || '').trim());
    case 'perplexi':
      return Boolean((process.env.PERPLEXITY_API_KEY || '').trim());
    case 'copilot':
      return Boolean((process.env.COPILOT_API_KEY || process.env.GITHUB_TOKEN || '').trim());
  }
}

export async function probeSixAiProvidersHealth(options?: {
  runLivePing?: boolean;
  timeoutMs?: number;
  targetIds?: SixAiId[];
}): Promise<SixAiHealthEntry[]> {
  const runLivePing = Boolean(options?.runLivePing);
  const timeoutMs = Math.max(2500, Math.min(12000, Number(options?.timeoutMs) || 6000));
  const summary = getActiveSixAiProvidersSummary();
  const allIds: SixAiId[] = ['grok', 'claude', 'midjourney', 'deepseek', 'canva', 'chatgpt', 'perplexi', 'copilot'];
  const ids =
    Array.isArray(options?.targetIds) && options!.targetIds.length > 0
      ? allIds.filter((id) => options!.targetIds!.includes(id))
      : allIds;

  const results = await Promise.all(
    ids.map(async (aiId): Promise<SixAiHealthEntry> => {
      const spec = SIX_AI_SPECS[aiId];
      const hasKey = hasProviderKeyConfigured(aiId);
      const backendLabel = summary[aiId].liveBackend;
      const started = Date.now();

      if (!hasKey) {
        return {
          id: aiId,
          name: spec.name,
          color: spec.color,
          providerLabel: spec.providerLabel,
          model: spec.model,
          backendLabel,
          hasKey: false,
          status: 'studio_engine',
          latencyMs: Math.max(1, Date.now() - started),
          detail: `${backendLabel} opérationnel`,
        };
      }

      if (!runLivePing) {
        return {
          id: aiId,
          name: spec.name,
          color: spec.color,
          providerLabel: spec.providerLabel,
          model: spec.model,
          backendLabel,
          hasKey: true,
          status: 'live_api',
          latencyMs: 0,
          detail: `Clé ${spec.providerLabel} configurée`,
        };
      }

      // Lightweight real endpoint check for configured keys
      try {
        if (aiId === 'midjourney') {
          const mjUrl = (process.env.MIDJOURNEY_API_URL || '').trim();
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), timeoutMs);
          try {
            let resp = await fetch(mjUrl, { method: 'HEAD', signal: controller.signal }).catch(() => null);
            if (!resp || resp.status === 405) {
              resp = await fetch(mjUrl, { method: 'GET', signal: controller.signal }).catch(() => null);
            }
            const latencyMs = Math.max(1, Date.now() - started);
            if (resp && resp.status < 500) {
              return {
                id: aiId,
                name: spec.name,
                color: spec.color,
                providerLabel: spec.providerLabel,
                model: spec.model,
                backendLabel,
                hasKey: true,
                status: 'live_api',
                latencyMs,
                detail: `Passerelle joignable (HTTP ${resp.status})`,
              };
            }
            return {
              id: aiId,
              name: spec.name,
              color: spec.color,
              providerLabel: spec.providerLabel,
              model: spec.model,
              backendLabel,
              hasKey: true,
              status: 'error',
              latencyMs,
              detail: 'Passerelle Midjourney inaccessible',
            };
          } finally {
            clearTimeout(timer);
          }
        }

        if (aiId === 'canva') {
          const token = (process.env.CANVA_ACCESS_TOKEN || process.env.CANVA_API_KEY || '').trim();
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), timeoutMs);
          try {
            const resp = await fetch('https://api.canva.com/rest/v1/users/me', {
              headers: { Authorization: `Bearer ${token}` },
              signal: controller.signal,
            });
            const latencyMs = Math.max(1, Date.now() - started);
            if (resp.ok) {
              return {
                id: aiId,
                name: spec.name,
                color: spec.color,
                providerLabel: spec.providerLabel,
                model: spec.model,
                backendLabel,
                hasKey: true,
                status: 'live_api',
                latencyMs,
                detail: 'Canva Connect API vérifiée',
              };
            }
            return {
              id: aiId,
              name: spec.name,
              color: spec.color,
              providerLabel: spec.providerLabel,
              model: spec.model,
              backendLabel,
              hasKey: true,
              status: 'error',
              latencyMs,
              detail: `Canva HTTP ${resp.status}`,
            };
          } finally {
            clearTimeout(timer);
          }
        }

        const pingRes = await callSixAiProvider(aiId, 'Reply with exactly: OK', {
          systemPrompt: 'Health check. Reply only with OK.',
          timeoutMs,
        });
        const latencyMs = Math.max(1, Date.now() - started);
        if (pingRes?.error) {
          return {
            id: aiId,
            name: spec.name,
            color: spec.color,
            providerLabel: spec.providerLabel,
            model: spec.model,
            backendLabel,
            hasKey: true,
            status: 'error',
            latencyMs,
            detail: `${pingRes.error.code}: ${pingRes.error.message.slice(0, 90)}`,
          };
        }
        if (pingRes?.text) {
          return {
            id: aiId,
            name: spec.name,
            color: spec.color,
            providerLabel: spec.providerLabel,
            model: pingRes.modelUsed || spec.model,
            backendLabel,
            hasKey: true,
            status: 'live_api',
            latencyMs,
            detail: 'Réponse API en direct confirmée',
          };
        }
        return {
          id: aiId,
          name: spec.name,
          color: spec.color,
          providerLabel: spec.providerLabel,
          model: spec.model,
          backendLabel,
          hasKey: true,
          status: 'error',
          latencyMs,
          detail: 'Réponse vide du fournisseur',
        };
      } catch (err: any) {
        const info = classifyProviderError(err, spec.providerLabel);
        return {
          id: aiId,
          name: spec.name,
          color: spec.color,
          providerLabel: spec.providerLabel,
          model: spec.model,
          backendLabel,
          hasKey: true,
          status: 'error',
          latencyMs: Math.max(1, Date.now() - started),
          detail: `${info.code}: ${info.message.slice(0, 90)}`,
        };
      }
    })
  );

  return results;
}
