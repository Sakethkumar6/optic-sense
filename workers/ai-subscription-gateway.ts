/**
 * OpticSense Managed AI Subscription Gateway (Cloudflare Worker / Edge Template)
 *
 * Lets OpticSense subscribers ($2.99-$4.99/mo via Apple StoreKit / RevenueCat / Stripe)
 * use low-cost frontier models (Gemini 2.5 Flash, Claude Haiku 4.5, GPT-4o Mini)
 * with ZERO API keys on the client!
 *
 * Deploy:
 *   wrangler secret put GEMINI_API_KEY
 *   wrangler secret put SUBSCRIBER_JWT_SECRET
 *   wrangler deploy workers/ai-subscription-gateway.ts
 */

interface Env {
  GEMINI_API_KEY: string;
  SUBSCRIBER_JWT_SECRET: string;
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    if (request.method !== 'POST') {
      return new Response('Method not allowed', { status: 405, headers: CORS_HEADERS });
    }

    const authHeader = request.headers.get('Authorization') || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token || token !== env.SUBSCRIBER_JWT_SECRET) {
      return Response.json(
        { error: 'Invalid or expired OpticSense subscription pass' },
        { status: 401, headers: CORS_HEADERS }
      );
    }

    const body = (await request.json()) as {
      model?: string;
      system?: string;
      prompt?: string;
    };

    const allowedModel =
      body.model === 'gemini-2.5-pro' || body.model === 'gemini-2.5-flash'
        ? body.model
        : 'gemini-2.5-flash';

    const upstream = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${allowedModel}:generateContent?key=${env.GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: body.system ?? '' }] },
          contents: [{ role: 'user', parts: [{ text: body.prompt ?? '' }] }],
          generationConfig: { maxOutputTokens: 1024 },
        }),
      }
    );

    if (!upstream.ok) {
      return Response.json(
        { error: `Upstream model error (${upstream.status})` },
        { status: 502, headers: CORS_HEADERS }
      );
    }

    const data = (await upstream.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text =
      data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '(no response)';

    return Response.json({ text, model: allowedModel }, { headers: CORS_HEADERS });
  },
};
