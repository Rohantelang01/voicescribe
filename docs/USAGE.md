# VoiceScribe — Usage Guide

VoiceScribe is structured as a connected 5-step audio pipeline plus a Model Tester playground and a full-screen Settings & Voice Design Studio (`/settings`).

```text
1. Studio  →  2. Merger  →  3. Cleaner  →  4. Audio to SRT  →  5. SRT Cleaner
  (TTS)        (concat)      (enhance)      (transcribe)        (transform)
```

Every tab hands its output directly to the next step, and the **Asset Vault** (left sidebar) saves recent audios, SRTs, and scripts locally in IndexedDB. You can also jump into any tab directly by uploading your own files.

---

## First-Time Setup

1. Click **Keys** in the top navigation bar.
2. Add your free **Groq API key** (`gsk_...`) and one or more **Google Gemini API keys** (`AIza...`).
3. Under **Default Models**, pick your preferred defaults for **Text → Text**, **Text → Audio**, and **Audio → Text**.
4. Toggle **Dark / Light** mode using the sun/moon icon in the top bar.

---

## 1. Studio (Voiceover Generation)

1. Choose one of the **12 built-in characters** (each has a unique DiceBear avatar, Gemini voice, pacing, and director prompt) or click the **Settings** (`⚙`) icon in the top bar to customize/create one.
2. Paste your script — long scripts are automatically split at sentence boundaries into a clean **2-column card grid**.
3. Use optional toolbar tools for **Director Prompt**, **Dual Speaker**, **Paste & Split**, **Sample Script**, or **Emotion Enhancement**.
4. Generate parts, preview audio, and send straight to **Merger**, **Cleaner**, or **Audio to SRT**.

## 2. Merger (Combine Audio Parts)

1. Receive voiceover parts from Studio or upload your own audio files.
2. Reorder tracks as needed and choose **MP3** or lossless **WAV**.
3. Merge seamlessly with zero drift and forward to **Cleaner** or **Audio to SRT**.

## 3. Cleaner (Enhance & Trim Audio)

1. Pick one of the **7 compact sound profile tiles** (e.g., *Shorts Viral Punch*, *Podcast Host*, *Cinematic Documentary*, *AI Voice Naturalizer*, *Phone Mic Restorer*, *Fast Silence Cut*, or *Raw Pass-Through*).
2. Fine-tune using the 4 settings tabs:
   - **Basic** — silence trimming and loudness normalization.
   - **Trim** — client-side lossless 16-bit PCM WAV trimmer (`Play Selection`, `Apply Cut`, `Reset`, `Restore Original`).
   - **Voice FX** — optional creative audio effects with adjustable intensity.
   - **Advanced** — fine-grained FFmpeg cleanup controls.
3. Click **Enhance Audio**, compare output, and send directly to **Audio to SRT**.

## 4. Audio to SRT (Transcription & Sync Verification)

1. Upload audio/video or accept it from the pipeline.
2. Pick a transcription engine (Groq Whisper Large v3 Turbo is the fastest default).
3. Choose **Auto Detect** (recommended) or **Manual Select** across 25 languages.
4. Pick a chunk length for longer recordings so audio is processed in retryable ranges.
5. Click **Generate Subtitles (.SRT)**.
6. Verify timing in the **Live Sync** mockup player (9:16 Reel / 16:9 Video + interactive karaoke cue list) or inspect **Raw SRT**.
7. If a line drifts or drops out:
   - Open **Sync Fix** for *Proportional Re-time*, `±0.1s / ±0.5s` offset nudge, or `0.99x / 1.01x` stretch.
   - Use **Chunk Review** → *Detect timing issues* to play a range and run smart temperature-stepped **Retry** / **Retry range**.
8. Click **Proceed to SRT Cleaner** to pass the SRT, audio, and script forward.

## 5. SRT Cleaner (Transform Subtitles)

1. Review the auto-loaded SRT, linked audio, and script (or upload/paste manually).
2. Choose a task: **Hindi → Roman**, **Roman → Hindi**, **Translate EN / HI**, **Clean + Fix** (uses your script as reference), **Viral Captions**, or **Custom**.
3. Pick provider/model and run **Transform SRT**.
4. Original timestamps stay locked — verify in the live sync preview, then copy or download `.srt`.

## 6. Model Tester

- Click **Ping All Models** to check live availability and latency across your configured API keys.
- Use the multi-turn chat panel to test prompts and response quality on any model.

## Settings & Voice Design Studio (`/settings`)

Click the **Settings** (`⚙`) icon in the top bar to open the full-screen character and voice studio:
- **Left Quick-Access Card** — compact zero-scroll summary with **Save Persona**, **New Persona**, **Clone**, **Build Character with AI**, **Copy Prompt**, **Create Voice**, **Export / Upload / Paste / Reset**, and **Back to Studio / Delete**.
- **Settings Tab** — edit details, pacing, director prompt, sample scripts, and pick DiceBear avatars in **Avatar Playground**.
- **Voice Tab** — browse and assign any of the 30 prebuilt Gemini voices or your custom designed voices.
- **AI Agent Tab** — chat naturally with a tool-calling agent that inspects your characters, searches voices, suggests clickable avatars, and creates or edits personas.
- **Create Voice Tab** — design custom Gemini 3.8 prompted voices with explicit gender, pitch, accent, age, language, and optional base-voice remix, preview sample audio, and manage your project's voice quota.

---

## Tips

- **Independent scrolling:** On desktop, both columns in every split-view tab scroll independently so adjusting settings won't scroll your output preview away.
- **Quota errors (429)?** Add multiple Gemini project keys in **Keys**, switch to a `*-lite` Gemini model, or use Groq's Whisper / GPT-OSS models.
- **Persistent workspace:** Tabs stay mounted and pipeline state auto-saves — refreshing the page restores your session.
