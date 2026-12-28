<div align="center">

<img src="public/logo.svg" alt="VoiceScribe logo" width="96" />

# VoiceScribe

**Local-first AI audio studio — from voiceover to synced subtitles.**

Open-source creator suite built with Next.js 16, React 19, Tailwind CSS 4, and FFmpeg: multi-speaker voiceover generation, character & voice design studio, audio cleanup & trimming, chunked speech-to-SRT transcription, live sync preview, and timestamp-locked subtitle transformation.

![Next.js](https://img.shields.io/badge/Next.js-16-black)
![React](https://img.shields.io/badge/React-19-61dafb)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-38bdf8)
![FFmpeg](https://img.shields.io/badge/FFmpeg-Local-007808)
![Tests](https://img.shields.io/badge/Tests-17%20passing-10b981)
![License: MIT](https://img.shields.io/badge/License-MIT-blue)

</div>

---

## Features

### 1. Voiceover Studio
- **2-column script workspace** with locked headers, smart sentence-boundary chunking, and per-part controls.
- **Multi-speaker dialogue mode**, optional LLM emotion/director prompt enhancement, and live waveform player.
- **Multi-project Gemini API key pool** with per-model quota tracking and **Groq Orpheus v1 English TTS** support.
- **Local FFmpeg mastering chain**: de-rumble, denoise (`afftdn`), vocal leveling, EBU R128 loudness normalization, and configurable silence trimming.

### 2. Audio Merger
- Zero-drift concatenation of multiple voiceover parts or uploaded audio tracks.
- Reorder tracks and export as mastered MP3 or lossless WAV.

### 3. Audio Cleaner & Trimmer
- **7 one-click sound profile tiles** (Shorts Punch, Podcast Host, Cinematic Documentary, AI Voice Naturalizer, Phone Mic Restorer, Fast Silence Cut, Raw Pass-Through).
- **4-tab control panel**: `Basic`, `Trim` (client-side lossless 16-bit PCM WAV trimmer via Web Audio API), `Voice FX`, and `Advanced`.
- Independent scrollable 2-column workspace with instant before/after playback.

### 4. Audio → SRT Transcription
- **Groq Whisper** (`whisper-large-v3-turbo`, `whisper-large-v3`) with word-level timestamps.
- **Google Gemini** dedicated STT (`gemini-3.5-transcribe`) and Flash/Lite multimodal models.
- **Auto language detection** or manual selection across **25 languages**.
- **Configurable chunked transcription** with per-chunk **Chunk Review**, timing-issue detection, and smart temperature-stepped **Retry / Retry range**.
- **Live Sync Preview** (9:16 Reel / 16:9 landscape mockup player + interactive karaoke transcript) and **Sync Fix** tools (proportional re-time, offset nudge, stretch, Urdu-to-Hindi script auto-fix).

### 5. SRT Cleaner & Transformer
- One-click **Devanagari ↔ Roman Hinglish**, **translation**, **script-grounded cleanup**, **viral 1–3 word captions**, or **custom instructions**.
- **Locked timestamps** — only subtitle text changes; original timings are re-attached automatically.
- Runs on Groq (GPT-OSS / Qwen) and Gemini Flash/Lite text models with automatic fallback.

### 6. Model Tester
- Live **Ping All Models** health/latency matrix in capability order.
- Multi-turn chat playground for testing Groq and Gemini text models directly with your own keys.

### 7. Full-Screen Settings & Voice Design Studio (`/settings`)
- **12 diverse built-in characters** (6 female, 6 male across history, tech, geography, finance, true crime, documentary, thriller, lifestyle, podcast, meditation, science, and kids content), each using a **DiceBear avatar**.
- **Avatar Playground** (6 DiceBear styles: Adventurer, Robots, Vector Art, Emojis, Illustrated, Pixel Art).
- **AI Character Agent** with native multi-step tool calling (Groq & Gemini) — searches all 30 built-in + custom designed voices, suggests avatars inline, interviews naturally in your language, and builds/updates characters.
- **Gemini 3.8 Voice Design Studio** (`v1beta/voices` CRUD) — design prompted voices with explicit gender, pitch, accent, region, and optional base-voice remix, preview sample audio, filter your library, and delete voices from your project quota.
- **Zero-scroll quick-access sidebar** with Save, New, Clone, Build Character with AI, Copy Prompt, Create Voice, and JSON Export/Upload/Paste/Reset.

### 8. Dual Theme, Asset Vault & Persistent Sessions
- **Dark (default) & Light themes** with zero-flash persistence (`ThemeProvider` + `ThemeToggle`).
- **Independent 2-column scrollable workspaces** (`overscroll-contain` + slim themed scrollbars) across desktop split views.
- **Asset Vault** (persistent left sidebar) stores recent audios, SRTs, and scripts in **IndexedDB** (FIFO) with preview, rename, download, and one-click send-to-tab actions.
- **Reload-proof sessions** — active tabs stay mounted in the background so running transcriptions and transforms are not interrupted when switching tabs.

---

## Quickstart

### Prerequisites
- **Node.js 20.19+** (Next.js 16 requirement — verify with `node --version`)
- **pnpm 11+** (recommended; matches `pnpm-lock.yaml` — install via `npm i -g pnpm@11`)
- **FFmpeg** (required for server-side denoising, effects, merging, and mastering)
- **Git**

```bash
# Ubuntu / Debian
sudo apt update && sudo apt install -y ffmpeg

# macOS (Homebrew)
brew install ffmpeg pnpm

# Windows (winget)
winget install OpenJS.NodeJS.LTS pnpm.pnpm Git.Git Gyan.FFmpeg
```

### Install & Run

```bash
git clone https://github.com/Rohantelang01/voicescribe.git
cd voicescribe

pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). On Linux/macOS, you can also run `./start.sh`.

> Standard `npm install` and `npm run dev` also work if you prefer npm over pnpm.

---

## API Keys & Default Models (Free-Tier Friendly)

API keys are stored **only in your browser** (`localStorage`) — VoiceScribe has no backend database and never persists your keys on disk.

| Provider | Where to get it | Used for |
|---|---|---|
| [Groq Console](https://console.groq.com/keys) | Free API key (`gsk_...`) | Whisper transcription, GPT-OSS/Qwen SRT transforms, AI Character Agent, Orpheus English TTS |
| [Google AI Studio](https://aistudio.google.com/app/apikey) | Free API key (`AIza...`) | Gemini TTS, Voice Design Studio, multimodal transcription, text models, AI Character Agent |

Open **Keys** in the top bar to:
- Add your Groq key and multiple Google Gemini project keys (to multiply free daily quotas).
- Choose global **Default Models** for all three categories: **Text → Text**, **Text → Audio**, and **Audio → Text**.

> **Privacy note:** Audio and text are sent to Groq / Google APIs only when you trigger a cloud action (TTS, Voice Design, transcription, AI chat, or SRT transform). Local FFmpeg processing, WAV trimming, API keys, personas, and your Asset Vault stay on your machine/browser.

---

## Project Structure

```text
voicescribe/
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── build-persona/      # Tool-calling AI Character Agent (Groq + Gemini)
│   │   │   ├── clean-audio/        # FFmpeg denoise, presets, silence trim & voice FX
│   │   │   ├── design-voice/       # Gemini 3.8 Voice Design CRUD (v1beta/voices)
│   │   │   ├── improve-emotion/    # Director prompt / emotion enhancer
│   │   │   ├── master/             # FFmpeg multi-part mastering chain (EBU R128)
│   │   │   ├── merge-audio/        # Zero-drift track concatenation
│   │   │   ├── test-chat/          # Model ping & multi-turn test chat proxy
│   │   │   ├── transcribe/         # Groq Whisper + Gemini transcription
│   │   │   ├── transform-srt/      # Timestamp-locked subtitle transformer
│   │   │   └── tts/                # Gemini TTS & Groq Orpheus TTS proxy
│   │   ├── settings/
│   │   │   └── page.tsx            # Full-screen Settings & Voice Design Studio page
│   │   ├── profile/
│   │   │   └── page.tsx            # Redirects /profile to /settings
│   │   ├── globals.css             # Tailwind v4 dual-theme tokens & thin scrollbars
│   │   ├── layout.tsx              # Root layout, metadata & no-flash theme script
│   │   └── page.tsx                # Main workspace shell & tab orchestrator
│   ├── components/
│   │   ├── layout/                 # Header & persistent Asset Vault sidebar
│   │   ├── ui/                     # ThemeProvider, ThemeToggle, players, InlineRename
│   │   ├── modals/                 # ApiKeyModal & AudioHistoryModal
│   │   ├── persona/                # PersonaModal, AvatarPlayground, VoicePickerTab, constants
│   │   ├── tabs/                   # Studio, Merger, Cleaner, AudioToSrt, SrtCleaner, ModelTestChat
│   │   └── README.md               # Component folder guide
│   └── lib/
│       ├── audio-chunker.ts        # Browser-side silence-aware WAV chunking
│       ├── audio-storage.ts        # IndexedDB Asset Vault (audios, SRTs, texts)
│       ├── audio-trim.ts           # Lossless 16-bit PCM WAV trimmer (Web Audio API)
│       ├── audio-wav.ts            # WAV encoding helpers
│       ├── chunk-review.ts         # Missing caption / timing-issue analysis & retry helpers
│       ├── feature-titles.ts       # Tab ordering & display titles
│       ├── file-naming.ts          # Structured file naming & link IDs
│       ├── gemini-text-models.ts   # Shared Gemini model catalog & order
│       ├── multi-speaker.ts        # Dual/multi-speaker script parsing helpers
│       ├── persona-builder-prompt.ts # External LLM character-builder prompt
│       ├── personas.ts             # 12 DiceBear default characters + 30 Gemini voices
│       ├── pipeline-persist.ts     # Reload-proof session persistence
│       ├── pipeline-store.ts       # Cross-tab handoff helpers
│       ├── silence-trim.ts         # Silence-cut modes & FFmpeg filter builder
│       ├── srt-chunker.ts          # SRT parsing, formatting, word limits & splitting
│       ├── title-generator.ts      # Smart titles for vault items
│       ├── tts-audio-store.ts      # Studio generation history store
│       ├── tts-projects.ts         # Key pool, default models & quota tracking
│       ├── tts-splitter.ts         # Sentence-boundary script chunker
│       └── voice-effects.ts        # Voice FX catalog & FFmpeg filter chains
├── tests/
│   ├── chunk-review.test.mjs
│   ├── multi-speaker.test.mjs
│   ├── silence-trim.test.mjs
│   └── voice-effects.test.mjs
├── docs/
│   ├── USAGE.md                    # End-to-end creator workflow guide
│   ├── ARCHITECTURE.md             # Data flow, API routes & storage model
│   └── MODELS.md                   # Model catalog, quotas & fallbacks
├── public/
│   ├── logo.svg                    # App brand mark
│   └── favicon.svg                 # Browser icon
├── INSTALLATIONGUIDE.md            # Detailed Linux / macOS / Windows setup guide
├── start.sh                        # Convenience dev launcher (Linux/macOS)
└── LICENSE                         # MIT License
```

---

## Development & Verification

```bash
# Run unit tests (17 tests across chunk review, multi-speaker, silence trim & voice FX)
node --test tests/*.test.mjs

# Type-check & lint
pnpm exec tsc --noEmit
pnpm lint

# Production build check
pnpm build
```

---

## Documentation

- [`INSTALLATIONGUIDE.md`](INSTALLATIONGUIDE.md) — step-by-step setup for Linux, macOS, and Windows (plus CLI agent prompt)
- [`docs/USAGE.md`](docs/USAGE.md) — workflows for every tab and `/settings` studio
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — API routes, storage layers, theme system, and module map
- [`docs/MODELS.md`](docs/MODELS.md) — transcription, TTS, Voice Design, and text model catalog
- [`src/components/README.md`](src/components/README.md) — UI component folder organization

---

## Contributing

Issues and pull requests are welcome. Please run `node --test tests/*.test.mjs`, `pnpm exec tsc --noEmit`, and `pnpm lint` before submitting changes.

---

## License

MIT — see [LICENSE](LICENSE).
