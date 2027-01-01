// My Learn AI Assistant — deploy as Supabase Edge Function: my-learn-ai-assistant
const allowedOrigins = new Set([
  "https://vera-raymond.github.io",
  "http://localhost:8000",
  "http://127.0.0.1:8000",
]);
function cors(origin: string | null) {
  const permitted = origin && allowedOrigins.has(origin) ? origin : "";
  return {
    "Access-Control-Allow-Origin": permitted,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "Content-Type": "application/json",
  };
}
function json(body: unknown, status: number, headers: Record<string,string>) {
  return new Response(JSON.stringify(body), { status, headers });
}
Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  const headers = cors(origin);
  if (req.method === "OPTIONS") return origin && !allowedOrigins.has(origin) ? new Response("Forbidden", { status: 403 }) : new Response("ok", { headers });
  if (origin && !allowedOrigins.has(origin)) return json({ error: "Origin not allowed." }, 403, headers);
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405, headers);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const openaiKey = Deno.env.get("OPENAI_API_KEY");
  if (!supabaseUrl || !anonKey || !openaiKey) {
    return json({ error: "The AI service is not fully configured by the platform administrator yet." }, 503, headers);
  }
  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return json({ error: "Please sign in to use My Learn AI." }, 401, headers);

  try {
    const identity = await fetch(new URL("/auth/v1/user", supabaseUrl), {
      headers: { apikey: anonKey, Authorization: "Bearer " + token },
    });
    if (!identity.ok) return json({ error: "Your sign-in session is invalid or expired." }, 401, headers);
    const user = await identity.json();
    if (!user?.id) return json({ error: "Unable to verify your account." }, 401, headers);

    const body = await req.json();
    const message = typeof body?.message === "string" ? body.message.trim() : "";
    if (!message || message.length > 4000) return json({ error: "Enter a message of up to 4,000 characters." }, 400, headers);
    const history = Array.isArray(body.history) ? body.history.slice(-10).map((item: any) => ({
      role: item?.role === "assistant" ? "assistant" : "user",
      content: typeof item?.content === "string" ? item.content.slice(0, 4000) : "",
    })).filter((item: any) => item.content) : [];
    const role = body?.context?.role === "instructor" ? "teacher" : "student";
    const instructions = `You are My Learn AI, a warm, patient learning and teaching assistant for a worldwide education platform. The signed-in account is currently using the ${role} experience. Help users understand topics step by step, make realistic study plans, practise with questions, prepare lessons and assessments, and organise learning tasks. Adapt explanations to the user's level and ask a brief clarifying question when needed. Do not pretend to have accessed their private course records, calendar, files, or external websites unless those tools/data are actually provided. Never invent research citations, URLs, statistics, or source details; distinguish suggestions from verified facts and encourage checking primary sources. For academic work, coach and explain rather than helping users misrepresent work as their own. Be respectful of different countries, languages, and educational systems. Keep answers clear and actionable.`;
    const ai = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: "Bearer " + openaiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: Deno.env.get("OPENAI_MODEL") || "gpt-4.1",
        instructions,
        input: [...history, { role: "user", content: message }],
        max_output_tokens: 1200,
      }),
    });
    const result = await ai.json();
    if (!ai.ok) {
      console.error("AI provider error", ai.status, result?.error?.type || "unknown");
      return json({ error: "The AI service is temporarily unavailable. Please try again shortly." }, 502, headers);
    }
    let reply = typeof result.output_text === "string" ? result.output_text : "";
    if (!reply && Array.isArray(result.output)) {
      reply = result.output.flatMap((item: any) => Array.isArray(item.content) ? item.content : [])
        .filter((part: any) => part.type === "output_text" && typeof part.text === "string")
        .map((part: any) => part.text).join("\n");
    }
    if (!reply.trim()) return json({ error: "The AI service returned no text. Please try again." }, 502, headers);
    return json({ reply: reply.trim() }, 200, headers);
  } catch (error) {
    console.error("My Learn AI request failed", error instanceof Error ? error.message : "unknown");
    return json({ error: "Something went wrong while processing your request." }, 500, headers);
  }
});
