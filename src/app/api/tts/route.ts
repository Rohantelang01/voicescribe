import { NextRequest, NextResponse } from "next/server";
import { ensureWavDataUrl } from "@/lib/audio-wav";
import { GEMINI_VOICES } from "@/lib/personas";
import { parseMultiSpeakerScript, SpeakerTurn } from "@/lib/multi-speaker";

export const maxDuration = 120;

const PREBUILT_VOICE_IDS = new Set(GEMINI_VOICES.map((v) => v.id));
const INTERACTIONS_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions";

interface MultiSpeakerInput {
  enabled: boolean;
  narratorVoice: string;
  characterVoice: string;
  narratorStyle?: string;
  characterStyle?: string;
  turns?: SpeakerTurn[];
}

function extractInteractionsAudio(data: any): { data: string; mimeType: string } | null {
  if (data?.output_audio?.data) {
    return {
      data: String(data.output_audio.data),
      mimeType: String(data.output_audio.mime_type || data.output_audio.mimeType || "audio/wav"),
    };
  }
  const steps: any[] = Array.isArray(data?.steps) ? data.steps : [];
  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i];
    if (step?.type !== "model_output") continue;
    const content: any[] = Array.isArray(step?.content) ? step.content : [];
    for (let j = content.length - 1; j >= 0; j--) {
      const item = content[j];
      if (item?.type === "audio" && item?.data) {
        return {
          data: String(item.data),
          mimeType: String(item.mime_type || item.mimeType || "audio/wav"),
        };
      }
    }
  }
  return null;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      text,
      voiceName = "Kore",
      gender = "Female",
      model = "gemini-3.8-flash-tts",
      apiKey: clientKey,
      groqApiKey: clientGroqKey,
      directorPrompt,
      multiSpeaker,
    } = body as {
      text: string;
      voiceName?: string;
      gender?: "Female" | "Male";
      model?: string;
      apiKey?: string;
      groqApiKey?: string;
      directorPrompt?: string;
      multiSpeaker?: MultiSpeakerInput;
    };

    if (!text || typeof text !== "string" || !text.trim()) {
      return NextResponse.json({ error: "Text is required to generate speech" }, { status: 400 });
    }

    const cleanText = text.trim();
    if (cleanText.length > 15000) {
      return NextResponse.json(
        { error: "Text length exceeds maximum recommended limit (15,000 characters). Please split into smaller parts." },
        { status: 400 }
      );
    }

    let targetModel = model || "gemini-3.8-flash-tts";

    // Groq Orpheus TTS path (English / Arabic Saudi)
    if (targetModel.startsWith("canopylabs/orpheus")) {
      const groqKey = (clientGroqKey || process.env.GROQ_API_KEY || "").trim();
      if (!groqKey) {
        return NextResponse.json(
          { error: "Groq API key is required for Groq Orpheus TTS. Please enter your Groq API key in Settings." },
          { status: 400 }
        );
      }
      const orpheusVoice =
        targetModel === "canopylabs/orpheus-arabic-saudi"
          ? gender === "Male"
            ? "fahad"
            : "noura"
          : gender === "Male"
          ? "daniel"
          : "autumn";

      const startTime = Date.now();
      const groqRes = await fetch("https://api.groq.com/openai/v1/audio/speech", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${groqKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: targetModel,
          input: cleanText,
          voice: orpheusVoice,
          response_format: "wav",
        }),
      });

      if (!groqRes.ok) {
        const errData = await groqRes.json().catch(() => ({}));
        const msg =
          errData?.error?.message ||
          `Groq Orpheus TTS failed (${groqRes.status}: ${groqRes.statusText})`;
        return NextResponse.json({ error: msg, status: groqRes.status }, { status: groqRes.status });
      }

      const arrBuf = await groqRes.arrayBuffer();
      const wavBuffer = Buffer.from(arrBuf);
      const { audioDataUrl, sampleRate, durationSeconds } = ensureWavDataUrl(
        wavBuffer.toString("base64"),
        "audio/wav"
      );

      return NextResponse.json({
        success: true,
        audioDataUrl,
        durationSeconds,
        sampleRate,
        voiceName: orpheusVoice,
        model: targetModel,
        sizeBytes: wavBuffer.length,
        elapsedMs: Date.now() - startTime,
      });
    }

    const apiKey = (clientKey || process.env.GEMINI_API_KEY || "").trim();
    if (!apiKey) {
      return NextResponse.json(
        { error: "Gemini API key is not configured. Please enter your Google Cloud Gemini API key in Settings." },
        { status: 400 }
      );
    }

    let promptText = cleanText;
    if (directorPrompt && typeof directorPrompt === "string" && directorPrompt.trim()) {
      promptText = `[DIRECTORIAL AUDIO PROFILE & CONSISTENCY LOCK]
${directorPrompt.trim()}

[AUDIO SYNTHESIS INSTRUCTION]
Synthesize ONLY the exact spoken transcript below. Read the text strictly adhering to the specified vocal persona, exact age, pitch register, timbre, and pace without any tone/pitch drifting between segments.

[TRANSCRIPT TO SPEAK]
${cleanText}`;
    }

    const isGemini38 = targetModel.startsWith("gemini-3.8");

    // ──────────────────────────────────────────────────────────────────
    // Gemini 3.8 Native 2-Speaker Mode (Single Interactions API call)
    // Uses 1 shared Narrator voice + 1 shared Character voice (prebuilt only).
    // ──────────────────────────────────────────────────────────────────
    if (multiSpeaker?.enabled) {
      if (!isGemini38) {
        return NextResponse.json(
          {
            error:
              "2-Speaker Dialogue Mode requires Gemini 3.8 Flash TTS or Gemini 3.8 Flash-Lite TTS.",
          },
          { status: 400 }
        );
      }

      const narratorVoice = (multiSpeaker.narratorVoice || "").trim();
      const characterVoice = (multiSpeaker.characterVoice || "").trim();
      if (!PREBUILT_VOICE_IDS.has(narratorVoice) || !PREBUILT_VOICE_IDS.has(characterVoice)) {
        return NextResponse.json(
          {
            error:
              "Single-request 2-speaker TTS only supports Gemini prebuilt voices (like Charon, Kore, Puck). Custom designed voice_... IDs cannot be combined in one multi-speaker call.",
          },
          { status: 400 }
        );
      }

      const parsed =
        Array.isArray(multiSpeaker.turns) && multiSpeaker.turns.length > 0
          ? {
              turns: multiSpeaker.turns.filter((t) => t?.text?.trim()),
              hasSecondSpeaker: multiSpeaker.turns.some((t) => t?.speaker === "Character"),
            }
          : parseMultiSpeakerScript(cleanText);

      // If script has both Narrator & Character turns, send one Interactions multi-speaker call.
      // Otherwise fall through gracefully to single-speaker using narratorVoice.
      if (parsed.hasSecondSpeaker && parsed.turns.length >= 2) {
        const narratorStyle = (multiSpeaker.narratorStyle || "").trim();
        const characterStyle = (multiSpeaker.characterStyle || "").trim();

        const contentItems = parsed.turns.map((turn) => {
          const styleHint =
            (turn.style || "").trim() ||
            (turn.speaker === "Narrator" ? narratorStyle : characterStyle);
          const annotation: Record<string, string> = {
            type: "speech_metadata",
            speaker: turn.speaker,
          };
          if (styleHint) annotation.style = styleHint;
          return {
            type: "text",
            text: turn.text.trim(),
            annotations: [annotation],
          };
        });

        const interactionsPayload = {
          model: targetModel,
          input: [
            {
              type: "user_input",
              content: contentItems,
            },
          ],
          response_format: { type: "audio" },
          generation_config: {
            speech_config: {
              speakers: [
                { speaker: "Narrator", voice: narratorVoice },
                { speaker: "Character", voice: characterVoice },
              ],
            },
          },
        };

        const startTime = Date.now();
        const response = await fetch(INTERACTIONS_ENDPOINT, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify(interactionsPayload),
        });
        const elapsedMs = Date.now() - startTime;

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          const errorMsg =
            errorData?.error?.message ||
            `Gemini Interactions API responded with status ${response.status}: ${response.statusText}`;

          if (response.status === 429) {
            return NextResponse.json(
              {
                error:
                  "Gemini API Rate Limit Reached (429). Please switch project key or wait 10-15 seconds and retry.",
                details: errorMsg,
              },
              { status: 429 }
            );
          }

          return NextResponse.json(
            { error: errorMsg, status: response.status, details: errorData },
            { status: response.status }
          );
        }

        const data = await response.json();
        const audio = extractInteractionsAudio(data);
        if (!audio?.data) {
          return NextResponse.json(
            {
              error:
                "No audio data was returned by the Gemini Interactions TTS model. Check script text and voice settings.",
              details: data,
            },
            { status: 502 }
          );
        }

        const { audioDataUrl, wavBuffer, sampleRate, durationSeconds } = ensureWavDataUrl(
          audio.data,
          audio.mimeType
        );

        const totalTokenCount =
          data?.usage?.total_tokens ?? data?.usageMetadata?.totalTokenCount ?? 0;

        return NextResponse.json({
          success: true,
          audioDataUrl,
          durationSeconds,
          sampleRate,
          voiceName: `${narratorVoice}+${characterVoice}`,
          model: targetModel,
          elapsedMs,
          sizeBytes: wavBuffer.length,
          usageMetadata: totalTokenCount ? { totalTokenCount } : data?.usage || null,
          characterCount: cleanText.length,
          multiSpeakerUsed: true,
          speakerSummary: {
            narratorVoice,
            characterVoice,
            turnCount: contentItems.length,
          },
        });
      }
    }

    const PREVIEW_MODEL_FALLBACKS: Record<string, string> = {
      "gemini-2.5-flash-tts": "gemini-2.5-flash-preview-tts",
      "gemini-2.5-pro-tts": "gemini-2.5-pro-preview-tts",
    };

    const selectedVoice = (
      multiSpeaker?.enabled && PREBUILT_VOICE_IDS.has((multiSpeaker.narratorVoice || "").trim())
        ? multiSpeaker.narratorVoice
        : voiceName || "Kore"
    ).trim();
    const isPrebuilt = PREBUILT_VOICE_IDS.has(selectedVoice);

    // Per Gemini 3.8 migration guide: 3.8 treats `text` strictly verbatim; pass style via `speechMetadata`
    const requestParts = isGemini38
      ? [
          {
            text: cleanText,
            ...(directorPrompt && typeof directorPrompt === "string" && directorPrompt.trim()
              ? { speechMetadata: { style: directorPrompt.trim() } }
              : {}),
          },
        ]
      : [{ text: promptText }];

    const voiceConfig = isPrebuilt
      ? { prebuiltVoiceConfig: { voiceName: selectedVoice } }
      : { voice: selectedVoice };

    const requestPayload: Record<string, any> = {
      contents: [{ role: "user", parts: requestParts }],
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig,
        },
      },
    };

    const startTime = Date.now();
    const callGeminiTts = (modelId: string) =>
      fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(requestPayload),
        }
      );

    let response = await callGeminiTts(targetModel);
    if (response.status === 404 && PREVIEW_MODEL_FALLBACKS[targetModel]) {
      targetModel = PREVIEW_MODEL_FALLBACKS[targetModel];
      response = await callGeminiTts(targetModel);
    }

    const elapsedMs = Date.now() - startTime;

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      const errorMsg =
        errorData?.error?.message ||
        `Google Gemini API responded with status ${response.status}: ${response.statusText}`;

      if (response.status === 429) {
        return NextResponse.json(
          {
            error: "Gemini API Rate Limit Reached (429). Google AI Studio limits requests per minute. Please switch project key or wait 10-15 seconds and retry.",
            details: errorMsg,
          },
          { status: 429 }
        );
      }

      return NextResponse.json(
        { error: errorMsg, status: response.status },
        { status: response.status }
      );
    }

    const data = await response.json();
    const candidate = data.candidates?.[0];
    const audioPart = candidate?.content?.parts?.find(
      (p: any) => p?.inlineData?.mimeType && p?.inlineData?.data
    );

    if (!audioPart?.inlineData?.data) {
      return NextResponse.json(
        {
          error: "No audio data was returned by the Gemini TTS model. Check if text is valid or contains unsupported characters.",
          details: data,
        },
        { status: 502 }
      );
    }

    const rawMime = audioPart.inlineData.mimeType as string;
    const base64Data = audioPart.inlineData.data as string;

    const { audioDataUrl, wavBuffer, sampleRate, durationSeconds } = ensureWavDataUrl(
      base64Data,
      rawMime
    );

    return NextResponse.json({
      success: true,
      audioDataUrl,
      durationSeconds,
      sampleRate,
      voiceName,
      model: targetModel,
      elapsedMs,
      sizeBytes: wavBuffer.length,
      usageMetadata: data?.usageMetadata || null,
      characterCount: cleanText.length,
    });
  } catch (err: any) {
    console.error("[TTS Route Error]:", err);
    return NextResponse.json(
      { error: err.message || "An unexpected error occurred while generating audio" },
      { status: 500 }
    );
  }
}
