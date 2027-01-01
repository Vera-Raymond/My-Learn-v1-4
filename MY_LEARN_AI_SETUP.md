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
