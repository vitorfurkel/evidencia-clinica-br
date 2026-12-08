import type { AppConfig } from '../config.js';

export class LlmBudgetTracker {
  private calls = 0;
  constructor(private readonly maxCalls: number) {}

  canCall(): boolean {
    return this.calls < this.maxCalls;
  }

  registerCall(): void {
    this.calls += 1;
  }

  getCount(): number {
    return this.calls;
  }
}

export async function callLlmJson<T>(
  config: AppConfig,
  tracker: LlmBudgetTracker,
  model: string,
  systemPrompt: string,
  userPrompt: string
): Promise<T> {
  if (!config.env.llmApiKey) {
    throw new Error('LLM_API_KEY não configurada.');
  }
  if (!tracker.canCall()) {
    throw new Error(`Limite de chamadas LLM por execução atingido (${config.env.maxLlmCallsPerRun}).`);
  }

  tracker.registerCall();

  if (config.env.llmProvider === 'gemini') {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(config.env.llmApiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ parts: [{ text: userPrompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.1
        }
      })
    });
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
    const data = await res.json() as any;
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Resposta vazia do Gemini.');
    return JSON.parse(text) as T;
  }

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.env.llmApiKey}`
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ]
    })
  });
  if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`);
  const data = await res.json() as any;
  const text = data?.choices?.[0]?.message?.content;
  if (!text) throw new Error('Resposta vazia da OpenAI.');
  return JSON.parse(text) as T;
}
