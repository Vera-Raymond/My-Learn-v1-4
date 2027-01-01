// My Learn AI gateway — Supabase Edge Function
// Required Supabase secrets: OPENAI_API_KEY, OPENAI_MODEL (optional).
// The browser sends its Supabase access token; the OpenAI key never reaches the browser.

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://vera-raymond.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const instructions = `You are My Learn's friendly, reliable AI learning and personal assistant.
Help learners understand ideas, plan study time, practise skills, and help teachers design responsible learning experiences.
Use clear, encouraging language suitable for beginners. Break difficult topics into steps and examples.
For research requests, distinguish established facts from uncertainty and never invent citations, sources, statistics, or links.
For course creation, produce an editable draft and remind the teacher to review accuracy, copyright, age suitability, and learning outcomes before publishing.
Do not claim to have accessed uploaded files, websites, calendars, or accounts unless their content is provided in this request.
Do not complete graded work dishonestly; teach the learner how to solve it.
If a request is outside education or organisation, help safely where appropriate.`;

function extractText(data: any): string {
  const parts: string[] = [];
  for (const item of data?.output ?? []) {
    if (item?.type !== "message") continue;
    for (const part of item?.content ?? []) {
      if (part?.type === "output_text" && typeof part.text === "string") parts.push(part.text);
    }
  }
  return parts.join("\n").trim();
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const origin = req.headers.get("origin") ?? "";
  if (origin && origin !== "https://vera-raymond.github.io" && !/^http:\/\/localhost(:\d+)?$/.test(origin)) {
    return json({ error: "This website is not allowed to use the My Learn AI service." }, 403);
  }

  const authHeader = req.headers.get("Authorization") ?? "";
  const accessToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!accessToken) return json({ error: "Please sign in again to use My Learn AI." }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const openAiKey = Deno.env.get("OPENAI_API_KEY");
  const model = Deno.env.get("OPENAI_MODEL") ?? "gpt-4.1";
  if (!supabaseUrl || !supabaseAnonKey) return json({ error: "The My Learn sign-in service is not configured." }, 503);
  if (!openAiKey) return json({ error: "My Learn AI is not connected yet. The administrator must configure its secure AI key." }, 503);

  // Validate the signed-in user with Supabase Auth before spending AI credits.
  const authResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${accessToken}` },
  });
  if (!authResponse.ok) return json({ error: "Your session has expired. Please sign in again." }, 401);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Please send a valid message." }, 400); }
  const requestedLanguage = typeof body?.language === "string" ? body.language.trim().slice(0,40) : "English";
  const supportedLanguages = new Set(["English","Hausa","Yoruba","Igbo","French","Arabic","Spanish","Portuguese","Swahili","Hindi","Chinese (Simplified)"]);
  const language = supportedLanguages.has(requestedLanguage) ? requestedLanguage : "English";
  const mode = typeof body?.mode === "string" ? body.mode : "tutor";
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  const allowedModes = new Set(["tutor", "personal_assistant", "course_outline", "lesson_material", "research"]);
  if (!allowedModes.has(mode)) return json({ error: "That My Learn AI mode is not available." }, 400);
  if (!message || message.length > 8000) return json({ error: "Your message must be between 1 and 8,000 characters." }, 400);

  const history = Array.isArray(body?.history) ? body.history.slice(-10) : [];
  const safeHistory = history
    .filter((item: any) => item && ["user", "assistant"].includes(item.role) && typeof item.content === "string")
    .map((item: any) => ({ role: item.role, content: item.content.slice(0, 3000) }));

  const modeGuidance: Record<string, string> = {
    tutor: "Act as a patient one-to-one tutor. Check understanding and teach step by step.",
    personal_assistant: "Act as a practical student and teacher personal assistant. Help organise tasks, priorities, schedules and plans. Do not claim to set reminders or change calendars; provide a plan unless an integrated action is available.",
    course_outline: "Help a teacher transform their supplied course idea or text into a structured curriculum with audience, prerequisites, outcomes, modules, lessons, activities and assessments. Return an editable draft.",
    lesson_material: "Create detailed, original lesson notes with objectives, explanation, worked examples, key terms, practice tasks, recap and assessment questions.",
    research: "Help plan research and evaluate evidence. Never fabricate sources or citations. Clearly label any suggested search terms and sources that still need verification.",
  };

  const input = [
    ...safeHistory,
    { role: "user", content: message },
  ];

  const aiResponse = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { Authorization: `Bearer ${openAiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      instructions: `${instructions}\n\nRespond in ${language}, unless the user explicitly asks for another language. Keep technical names and code identifiers unchanged.\n\nCurrent mode: ${mode}. ${modeGuidance[mode]}`,
      input,
      store: false,
      max_output_tokens: 1800,
    }),
  });

  if (!aiResponse.ok) {
    const detail = await aiResponse.text();
    console.error("OpenAI Responses API error:", aiResponse.status, detail.slice(0, 1200));
    if (aiResponse.status === 429) return json({ error: "My Learn AI is busy or its usage limit has been reached. Please try again later." }, 429);
    return json({ error: "My Learn AI could not complete that request. Please try again shortly." }, 502);
  }

  const data = await aiResponse.json();
  const reply = extractText(data);
  if (!reply) return json({ error: "My Learn AI returned an empty response. Please try again." }, 502);
  return json({ reply, model, mode });
});
