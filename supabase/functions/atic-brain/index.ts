// ATIC assistant — her cloud brain (Supabase Edge Function "atic-brain"), 12 Dec 2026.
// The website sends the conversation (with the whole-system summary inside the first "system" message);
// this function passes it to Groq's free open-source models (GPT-OSS 120B / Llama 3.3 70B / Qwen 3) and returns her answer.
// The Groq key is NOT in the code: it lives in Supabase → Edge Functions → Secrets as GROQ_API_KEY.
// Only people signed in to the website can use it: the function checks their login first.

const CORS = {
  "Access-Control-Allow-Origin": "https://hasanramadan.github.io",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
// the smartest free open-source models first
const MODELS = ["openai/gpt-oss-120b", "llama-3.3-70b-versatile", "qwen/qwen3-32b", "meta-llama/llama-4-scout-17b-16e-instruct", "openai/gpt-oss-20b", "llama-3.1-8b-instant"];
let have: string[] = [];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    // only people signed in to the website: check their login with Supabase
    const auth = req.headers.get("Authorization") || "";
    const u = await fetch(`${Deno.env.get("SUPABASE_URL")}/auth/v1/user`, { headers: { Authorization: auth, apikey: Deno.env.get("SUPABASE_ANON_KEY") ?? "" } });
    if (!u.ok) return json({ error: "Please sign in to the website first." }, 401);
    const key = Deno.env.get("GROQ_API_KEY");
    if (!key) return json({ error: "GROQ_API_KEY is not set in Supabase secrets" }, 500);
    const { messages } = await req.json();
    if (!Array.isArray(messages) || !messages.length) return json({ error: "no messages" }, 400);
    // the models this account has, smartest first. Free limits are counted per model,
    // so when one is busy (429 "rate limit") she asks the next one.
    if (!have.length) {
      const lm = await fetch("https://api.groq.com/openai/v1/models", { headers: { Authorization: `Bearer ${key}` } }).then((x) => x.json()).catch(() => ({}));
      const ids = new Set((lm.data || []).map((m: { id: string }) => m.id));
      have = MODELS.filter((m) => ids.has(m)); if (!have.length) have = MODELS.slice();
    }
    let last = "";
    for (const model of have) {
      const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model, messages: messages.slice(-14), temperature: 0.35, max_tokens: 700, ...(model.startsWith("openai/") ? { reasoning_effort: "low" } : {}), ...(model.startsWith("qwen/") ? { reasoning_format: "hidden" } : {}) }),
      });
      const j = await r.json();
      if (r.ok) return json({ answer: (j.choices?.[0]?.message?.content ?? "").replace(/<think>[\s\S]*?<\/think>/g, "").trim(), model });
      last = j?.error?.message || `Groq error ${r.status}`;
      if (r.status !== 429 && r.status !== 404 && r.status !== 400) break;
    }
    return json({ error: last }, 502);
  } catch (e) {
    return json({ error: String(e?.message || e) }, 500);
  }
});

function json(o: unknown, status = 200) {
  return new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}
