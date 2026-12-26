# VoiceScribe — Model Catalog

Free-tier limits and model availability change frequently — treat numbers below as guidance and confirm current quotas in your Groq or Google AI Studio console.

---

## Default Model Categories (`Keys` Modal)

VoiceScribe lets you configure global defaults across three categories:

1. **Text → Text** — default provider (`groq` / `gemini`) and model used by SRT Cleaner and the AI Character Agent.
2. **Text → Audio** — default TTS model used by Voiceover Studio (Gemini Flash TTS pool or Groq Orpheus v1 English TTS).
3. **Audio → Text** — default transcription engine used by Audio → SRT.

---

## Transcription (Audio → SRT)

| Engine ID | Provider Model | Strength |
|---|---|---|
| `groq-whisper-turbo` | `whisper-large-v3-turbo` | Default. Ultra-fast, 99+ languages, word-level timestamps |
| `groq-whisper-v3` | `whisper-large-v3` | Highest Whisper accuracy; best for noisy or accented audio |
| `gemini-3.5-transcribe` | `gemini-3.5-transcribe` | Dedicated STT model (tight free-tier RPD/RPM) |
| `gemini-3.1-flash-lite` | `gemini-3.1-flash-lite` | Recommended high-quota Gemini multimodal path |
| `gemini-*-flash` / `*-flash-lite` | Gemini multimodal family | Direct SRT output with exact audio-duration prompt hint |
| `gemini-1.5-flash` (legacy) | Auto-mapped → `gemini-2.5-flash-lite` | Backwards compatibility mapping |

### Transcription Behavior (`src/app/api/transcribe/route.ts`)
- **Auto mode** omits the language hint so Whisper detects it automatically. If early cues are misdetected as Urdu script on Hindi audio, affected cues are converted to Devanagari without touching timestamps.
- **Chunked mode** splits long recordings into selectable silence-aware WAV ranges; individual chunks or flagged timing gaps can be retried with stepped temperature (`0.2 → 0.4 → 0.6`).
- **Gemini multimodal** receives the exact audio duration to reduce drift; plain-text fallback outputs are re-timed proportionally.

---

## Text Transforms & AI Character Agent

| Provider | Typical Free-Tier Models |
|---|---|
| **Groq** | `openai/gpt-oss-120b`, `openai/gpt-oss-20b`, `qwen/qwen3.8-27b` |
| **Gemini** | `gemini-3.1-flash-lite`, `gemini-2.5-flash-lite`, Flash family |

- **`src/app/api/transform-srt/route.ts`** sends batched `ID|text` payloads and re-attaches the **original** timestamps so text transforms never break sync.
- **`src/app/api/build-persona/route.ts`** runs native multi-step tool calling (up to 5 rounds) on both Groq (`tools`/`tool_calls`) and Gemini (`functionDeclarations`/`functionCall`), falling back gracefully to plain-text mode if a model rejects tool schemas.

---

## Text-to-Speech (Studio)

- **Gemini TTS family:** `gemini-3.8-flash-tts`, `gemini-3.8-flash-lite-tts`, `gemini-3.1-flash-tts`, `gemini-2.5-flash-tts` — supports all **30 prebuilt voices** (e.g. `Kore`, `Puck`, `Charon`, `Orus`, `Aoede`, `Gacrux`, `Algenib`, `Laomedeia`, `Umbriel`, `Achernar`, `Sadaltager`, `Leda`) plus custom designed `voice_...` IDs.
- **Groq Orpheus v1 English TTS:** generous daily quota, English-only output.

> Note: Google's `v1beta/voices` API populates `sample_audio` only for custom `type: "prompted"` voices created or fetched via `CreateVoice` / `GetVoice` — prebuilt voices do not expose preview audio through `ListVoices`.

---

## Voice Design Studio (`src/app/api/design-voice/route.ts`)

- Uses Google's `v1beta/voices` endpoint (`type: "prompted"`) with structured fields: `gender`, `pitch`, `accent`, `persona`, `region_code`, and optional `base_voice` remix.
- Free-tier projects support up to **200 stored custom voices** per project (1-year TTL, extended on use).
- Google safety policies block prompts asking for minor/child voices — use non-minor animated or stylized descriptions instead.
- Generated audition clips default to English; test Hindi/Hinglish delivery directly in Voiceover Studio (`/api/tts`) using the returned `voice_...` ID.
