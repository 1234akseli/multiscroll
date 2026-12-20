export interface SixAiStageEvent {
  type: 'stage';
  stepIndex: number;
  modelId: string;
  name: string;
  status: 'running' | 'done';
  progress: number;
  text?: string;
}

export interface StreamSixAiOptions {
  body: Record<string, any>;
  headers: Record<string, string>;
  signal?: AbortSignal;
  onStageEvent?: (evt: SixAiStageEvent) => void;
}

export interface StreamSixAiResponse {
  statusCode: number;
  data: any;
}

export async function streamSixAiCollaboration(
  options: StreamSixAiOptions
): Promise<StreamSixAiResponse> {
  const { body, headers, signal, onStageEvent } = options;

  try {
    const res = await fetch('/api/ai/collaborate/stream', {
      method: 'POST',
      headers,
      signal,
      body: JSON.stringify(body),
    });

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('text/event-stream') || !res.body) {
      const jsonData = await res.json();
      return { statusCode: res.status, data: jsonData };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let finalResult: StreamSixAiResponse | null = null;

    const processFrame = (frameRaw: string) => {
      const lines = frameRaw
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l.startsWith('data:'));

      for (const line of lines) {
        const jsonPart = line.slice(5).trim();
        if (!jsonPart) continue;
        try {
          const parsed = JSON.parse(jsonPart);
          if (parsed?.type === 'stage') {
            onStageEvent?.(parsed as SixAiStageEvent);
          } else if (parsed?.type === 'complete') {
            finalResult = { statusCode: 200, data: parsed.payload };
          } else if (parsed?.type === 'error') {
            finalResult = {
              statusCode: Number(parsed.statusCode) || 500,
              data: parsed.payload || { success: false, error: 'Erreur pipeline 6-IA.' },
            };
          }
        } catch {
          // Ignore malformed chunk JSON
        }
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (value) {
        buffer += decoder.decode(value, { stream: !done });
        const parts = buffer.split('\n\n');
        buffer = parts.pop() || '';
        for (const frame of parts) {
          processFrame(frame);
        }
      }
      if (done) {
        if (buffer.trim()) {
          processFrame(buffer);
        }
        break;
      }
    }

    if (finalResult) {
      return finalResult;
    }
  } catch (err: any) {
    if (err?.name === 'AbortError' || signal?.aborted) {
      throw err;
    }
  }

  // Fallback to standard JSON endpoint if SSE was interrupted
  const fallbackRes = await fetch('/api/ai/collaborate', {
    method: 'POST',
    headers,
    signal,
    body: JSON.stringify(body),
  });
  const fallbackData = await fallbackRes.json();
  return { statusCode: fallbackRes.status, data: fallbackData };
}
