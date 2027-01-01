# My Learn AI Assistant — secure setup

This function powers the AI Assistant page in the isolated `my-learn-global-ai-platform` branch.

## Required Supabase Edge Function secrets

Set these secrets in the Supabase project before deploying:

- `OPENAI_API_KEY` — OpenAI API key (server-side secret only).
- `OPENAI_MODEL` — optional model name available to your API project. Defaults to `gpt-4.1` unless you set a supported model explicitly.

Supabase normally provides `SUPABASE_URL` and `SUPABASE_ANON_KEY` to Edge Functions. The function verifies the caller's Supabase access token before making an AI request. Never put the OpenAI key in `index.html`, GitHub Pages, or a browser setting.

## Deploy

From the repository root, with the Supabase CLI linked to the existing project:

```bash
supabase functions deploy my-learn-ai-assistant
supabase secrets set OPENAI_API_KEY=your_key_here
# Optional:
supabase secrets set OPENAI_MODEL=your_supported_model
```

Set the secret through a secure terminal prompt or Supabase dashboard rather than committing it. If the project has JWT verification enabled (the default), keep it enabled.

## Current scope

The first release provides authenticated AI text chat, study explanations, study-plan prompts, quizzes, lesson-preparation guidance, and research guidance. It does not yet read uploaded course files, create calendar events, send reminders, or browse/verify research sources. Those require separate reviewed features and integrations.

OpenAI API billing is separate from a ChatGPT subscription. Check API project billing and usage limits before enabling this for public users.
