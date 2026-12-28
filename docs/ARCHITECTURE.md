# VoiceScribe — Architecture

## Overview

VoiceScribe is built with **Next.js 16 (App Router)**, **React 19**, **Tailwind CSS 4**, and local **FFmpeg**.

- All main workspace tabs stay mounted inside `src/app/page.tsx` (toggled via CSS `hidden`) so active uploads, transcriptions, and transforms continue running when switching tabs.
- Character editing, the AI Character Agent, and the Gemini Voice Design Studio live on a dedicated full-screen route at `/settings` (`src/app/settings/page.tsx`, with `/profile` redirecting to `/settings`).
- **Dual theming** (Dark default + Light) uses `@custom-variant dark (&:where(.dark, .dark *));` in `src/app/globals.css`, synchronized via `ThemeProvider.tsx`, `ThemeToggle.tsx`, and a no-flash inline script in `src/app/layout.tsx`.
- **Desktop split layouts** lock `<main>` overflow on 2-column tabs and give each column its own independent scroll container (`overflow-y-auto overscroll-contain`) with slim theme-matched scrollbars.

## Data Flow

```text
Browser UI  ──►  Next.js API Routes (localhost)  ──►  FFmpeg (local processing)
     │                        │
     │                        └──────────────────►  Groq / Google AI Cloud
     │                                              (TTS, Voice Design, Whisper,
     ▼                                               Gemini Flash, AI Agent)
Browser Storage
  ├── localStorage  (API keys, default models, personas, theme, session text)
  └── IndexedDB     (Asset Vault audios/SRTs/texts + pipeline audio blobs)
```

Audio/text leaves your machine only when you invoke a cloud AI route (TTS, Voice Design, transcription, emotion enhancement, AI agent, model chat, or SRT transform). Local FFmpeg processing, client-side WAV trimming, API keys, personas, and Asset Vault data remain local.

## API Routes (`src/app/api/`)

| Route | Purpose | Engine / Notes |
|---|---|---|
| `tts` | Speech synthesis proxy | Gemini TTS models (single & multi-speaker) + Groq Orpheus v1 English TTS |
| `master` | Multi-part voiceover mastering | Local FFmpeg chain: de-rumble, denoise, vocal leveling, EBU R128, silence trim |
| `clean-audio` | Audio cleanup & voice FX | 7 sound profile presets, silence trimming, EQ/FX chains via local FFmpeg |
| `merge-audio` | Track concatenation | Zero-drift FFmpeg concat to MP3 or WAV |
| `transcribe` | Audio → SRT transcription | Groq Whisper + Google Gemini STT/Flash, chunked ranges, gap retry, Urdu→Hindi fix |
| `transform-srt` | Timestamp-locked SRT transforms | Batched `ID\|text` prompts; original timestamps are always re-attached |
| `build-persona` | AI Character Agent | Multi-step native tool calling (up to 5 rounds, 6 tools) on Groq & Gemini |
| `design-voice` | Gemini 3.8 Voice Design CRUD | Wraps `v1beta/voices` (`design`, `list` with filters, `get` preview, `delete`) |
| `improve-emotion` | Director prompt enhancer | LLM polish for voiceover pacing and emotional tone instructions |
| `test-chat` | Model health & chat tester | Live latency pings + multi-turn chat test endpoint |

## Component Organization (`src/components/`)

See [`src/components/README.md`](../src/components/README.md) for the full map:

- `layout/` — `Header.tsx`, `LeftSidebarVault.tsx`
- `ui/` — `ThemeProvider.tsx`, `ThemeToggle.tsx`, `InlineRename.tsx`, `StudioAudioPlayer.tsx`, `SrtSyncPreview.tsx`
- `modals/` — `ApiKeyModal.tsx`, `AudioHistoryModal.tsx`
- `persona/` — `PersonaModal.tsx`, `AvatarPlayground.tsx`, `VoicePickerTab.tsx`, `constants.ts`
- `tabs/` — `StudioTab.tsx`, `AudioMergerTab.tsx`, `AudioCleanerTab.tsx`, `AudioToSrtTab.tsx`, `SrtCleanerTab.tsx`, `ModelTestChatTab.tsx`

## Core Libraries (`src/lib/`)

| Module | Responsibility |
|---|---|
| `personas.ts` | 12 built-in characters with DiceBear avatars, 30 Gemini voices, JSON import/export & migrations |
| `persona-builder-prompt.ts` | External LLM system prompt for building compatible character JSON |
| `tts-projects.ts` | Gemini API key pool, Groq key, quota bookkeeping & 3-category default model selection |
| `tts-splitter.ts` | Sentence-boundary script chunker for consistent long-form TTS |
| `tts-audio-store.ts` | Studio generation history store |
| `multi-speaker.ts` | Dual/multi-speaker dialogue parsing |
| `audio-chunker.ts` | Browser-side silence-aware WAV slicer for long audio transcription |
| `audio-trim.ts` | Client-side lossless 16-bit PCM WAV trimmer via Web Audio API |
| `audio-wav.ts` | Shared WAV encoding utilities |
| `silence-trim.ts` | Silence-cut modes and FFmpeg filter generation |
| `voice-effects.ts` | Selectable voice effect presets and FFmpeg filter chains |
| `chunk-review.ts` | Timing-issue detection, sparse/gap analysis, and retry range helpers |
| `srt-chunker.ts` | SRT parsing, building, word-limit enforcement & proportional splitting |
| `gemini-text-models.ts` | Shared Gemini text/multimodal model registry |
| `audio-storage.ts` | IndexedDB Asset Vault (audios, SRTs, text scripts) |
| `pipeline-persist.ts` | Reload-proof pipeline session snapshots |
| `pipeline-store.ts` | Cross-tab file/part handoff helpers |
| `file-naming.ts` | Structured file naming and cross-asset link IDs |
| `title-generator.ts` | Smart readable titles for vault items |
| `feature-titles.ts` | Tab ordering and display titles |

## Automated Tests (`tests/`)

Run with Node's built-in test runner:

```bash
node --test tests/*.test.mjs
```

Covers `chunk-review.ts`, `multi-speaker.ts`, `silence-trim.ts`, and `voice-effects.ts` (including live FFmpeg rendering verification).

## Reliability Notes

- Upload progress uses real `XMLHttpRequest.upload` events and reports measured elapsed time.
- Chunked transcription displays real per-chunk state and supports retrying individual chunks or flagged time ranges without re-running the entire file.
- Whisper word-level timestamps are treated as ground truth; Gemini Flash outputs include duration hints and proportional re-time recovery if timestamps drift.
