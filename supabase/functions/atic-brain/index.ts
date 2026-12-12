// ATIC assistant — her cloud brain (Supabase Edge Function "atic-brain"), 12 Dec 2026.
// The website sends the conversation (with the whole-system summary inside the first "system" message);
// this function passes it to Groq's free open-source model (Llama 3.3 70B) and returns her answer.
// The Groq key is NOT in the code: it lives in Supabase → Edge Functions → Secrets as GROQ_API_KEY.
// Only people signed in to the website can use it: the function checks their login first.

const CORS = {
  "Access-Control-Allow-Origin": "https://hasanramadan.github.io",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const MODEL = "llama-3.3-70b-versatile";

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
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: MODEL, messages: messages.slice(-14), temperature: 0.35, max_tokens: 500 }),
    });
    const j = await r.json();
    if (!r.ok) return json({ error: j?.error?.message || `Groq error ${r.status}` }, r.status === 429 ? 429 : 502);
    return json({ answer: j.choices?.[0]?.message?.content ?? "" });
  } catch (e) {
    return json({ error: String(e?.message || e) }, 500);
  }
});

function json(o: unknown, status = 200) {
  return new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}
