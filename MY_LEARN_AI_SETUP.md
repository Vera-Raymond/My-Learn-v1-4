# My Learn AI foundation

This branch adds the first secure server-side gateway for My Learn's AI features.

## What this enables

The Edge Function supports five modes:
- `tutor`: step-by-step teaching and explanations.
- `personal_assistant`: planning, prioritising and study organisation.
- `course_outline`: structured course and curriculum drafts.
- `lesson_material`: lesson notes, activities and assessment drafts.
- `research`: research planning and source-evaluation guidance.

This is the secure backend foundation, not yet a live in-app feature. The next step is to deploy the function, configure its secrets, and connect the My Learn interface. No AI key is placed in browser code.

## Security

- Requires a valid signed-in Supabase user.
- Calls the OpenAI Responses API only from the server.
- Does not use the Supabase service-role key.
- Sends `store: false` for model responses.
- Limits message size and conversation history.
- The OpenAI API key must be stored as a Supabase Edge Function secret.

OpenAI API usage is billed separately from a ChatGPT subscription. Review the OpenAI API billing and usage limits before enabling it.

## Deployment

In the Supabase dashboard for project `vyyjgrdfrkiafxpddlar`:

1. Open **Edge Functions**.
2. Create a function named `my-learn-ai`.
3. Copy the code from `supabase/functions/my-learn-ai/index.ts` into its editor and deploy.
4. Open **Edge Function Secrets** and add `OPENAI_API_KEY` with your own OpenAI API key.
5. Optionally add `OPENAI_MODEL` to choose a model available to your API project. The function default is `gpt-4.1`.
6. Do not paste the API key into GitHub, the website, chat, or any browser field.

The function uses the Supabase project URL and publishable/anon key supplied by the Edge Functions runtime to validate the user's session.

## Before production

Add per-user rate limits and usage quotas, audit logs that avoid storing sensitive message contents, file upload scanning and size limits, teacher approval before publishing generated course material, and privacy/retention controls. Add web/file research tools only after source attribution and permissions are designed.


## Private teacher material storage

The website now includes an instructor-only upload panel. Before uploads can work, create a private Supabase Storage bucket and apply the policies below in the Supabase SQL Editor. The bucket is private; do not make it public.

```sql
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'course-materials',
  'course-materials',
  false,
  15728640,
  array[
    'text/plain',
    'text/markdown',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ]
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "Instructors upload own course materials"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'course-materials'
  and (storage.foldername(name))[1] = auth.uid()::text
  and exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'instructor'
  )
);

create policy "Instructors read own course materials"
on storage.objects for select to authenticated
using (
  bucket_id = 'course-materials'
  and (storage.foldername(name))[1] = auth.uid()::text
  and exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'instructor'
  )
);

create policy "Instructors delete own course materials"
on storage.objects for delete to authenticated
using (
  bucket_id = 'course-materials'
  and (storage.foldername(name))[1] = auth.uid()::text
  and exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'instructor'
  )
);
```

The app currently accepts TXT, Markdown, PDF, DOC, DOCX, PPT and PPTX uploads up to 15 MB. The current in-app automatic outline workflow can read TXT and Markdown only. PDF/Word/PowerPoint extraction, malware scanning, and teacher-to-student course publishing are not implemented yet; do not treat an uploaded file as processed course content until those steps are built and tested. The browser stores a small local metadata record; the actual file remains in private Supabase Storage.


## Document text extraction in the teacher library

The browser-side course-material workflow now attempts text extraction for:
- PDF files using PDF.js (up to 35 pages per document).
- DOCX files using Mammoth.
- PPTX files using JSZip and PowerPoint slide text XML.
- TXT and Markdown files using the browser's text reader.

Only extracted text (up to 6,000 characters) is sent to the authenticated My Learn AI Edge Function. The original file remains in private Supabase Storage. The document-reading libraries are loaded from cdnjs when needed; a network connection is required.

Limitations: scanned/image-only PDFs need OCR, which is not included. Legacy DOC and PPT binary formats can be stored but are not extracted by this reader. Large documents are truncated to the stated page/character limits. Teachers must review generated output, and should only upload materials they have rights to use. The extracted document text is sent to the configured AI provider for processing; do not upload confidential or sensitive documents unless the appropriate privacy and data-processing arrangements are in place.


## Global My Learn platform roadmap

The next implementation stages are deliberately separated so existing course, enrolment and payment records remain intact.

1. **Identity and roles:** support learner, teacher, and combined learner/teacher capabilities using explicit role permissions. This requires reviewing the live profiles schema and row-level security before changing account roles.
2. **Course creator:** upload and privately store teacher-owned source files; extract supported text; generate editable course outlines, lessons, learning objectives, reading materials and assessments; require teacher review before publishing.
3. **Global course marketplace:** publish approved courses, browse and search by subject, language, level and price, and enrol through existing access/payment rules.
4. **AI learning assistant:** connect the existing secure Edge Function, add usage limits and clear service status, and support tutoring, study planning, course drafting and research guidance.
5. **Student workspace:** connect tasks, study sessions, progress and reminders to a reliable account-backed sync model, then add calendar and notification integrations with user consent.
6. **International access and accessibility:** improve translations, captions, keyboard navigation, screen-reader support and mobile layouts.
7. **Production readiness:** add moderation/reporting, teacher verification options, copyright controls, privacy controls, backups, observability, rate limits and security testing.

## Current readiness notes

- The AI assistant interface and secure Edge Function source exist in this branch. Live AI requires the Edge Function to be deployed and the provider secret configured.
- The teacher material interface and private-storage integration exist. The private course-materials bucket and its policies must be configured before uploads can succeed.
- This roadmap is not a claim that the listed future stages are already complete. Implement and test each stage independently before deploying it to the public main branch.
- Do not alter the legacy V1.3 app, existing Supabase course rows, existing student progress, enrolments, or Paystack/payment records as part of this roadmap.
