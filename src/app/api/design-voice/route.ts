import { NextRequest, NextResponse } from "next/server";
import { ensureWavDataUrl } from "@/lib/audio-wav";

export const maxDuration = 60;

const VOICES_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/voices";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      action?: "design" | "list";
      apiKey?: string;
      model?: string;
      displayName?: string;
      languageCode?: string;
      prompt?: string;
      store?: boolean;
    };

    const apiKey = (body.apiKey || process.env.GEMINI_API_KEY || "").trim();
    if (!apiKey) {
      return NextResponse.json(
        { error: "Gemini API key is required. Please add or select a project key." },
        { status: 400 }
      );
    }

    if (body.action === "list") {
      let res = await fetch(`${VOICES_ENDPOINT}?pageSize=200`, {
        method: "GET",
        headers: { "x-goog-api-key": apiKey },
      });
      if (!res.ok && res.status === 400) {
        res = await fetch(VOICES_ENDPOINT, {
          method: "GET",
          headers: { "x-goog-api-key": apiKey },
        });
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return NextResponse.json(
          {
            error:
              data?.error?.message ||
              `Voices API responded with status ${res.status}: ${res.statusText}`,
            status: res.status,
            details: data,
          },
          { status: res.status }
        );
      }

      const rawVoices: any[] = Array.isArray(data?.voices) ? data.voices : [];
      const voices = rawVoices.map((v) => {
        const id = String(v?.id || v?.name || "");
        const type = String(v?.type || "");
        const isCustom =
          type.toUpperCase().includes("PROMPTED") ||
          type.toUpperCase().includes("REPLICATED") ||
          id.startsWith("voice_");
        return {
          id,
          displayName: String(v?.display_name || v?.displayName || v?.name || v?.id || ""),
          type,
          languageCode: String(v?.language_code || v?.languageCode || ""),
          gender: String(v?.gender || ""),
          isCustom,
        };
      });

      // Put user's custom designed/replicated voices first
      voices.sort((a, b) => Number(b.isCustom) - Number(a.isCustom));

      return NextResponse.json({
        success: true,
        voices,
        totalCount: voices.length,
      });
    }

    // action: "design" (Prompted Voice Design via Gemini 3.8 Voices API)
    const promptText = (body.prompt || "").trim();
    if (!promptText) {
      return NextResponse.json(
        { error: "Voice description prompt is required to design a voice." },
        { status: 400 }
      );
    }

    const displayName = (body.displayName || "Custom Voice").trim();
    const languageCode = (body.languageCode || "en-US").trim();
    const model = (body.model || "gemini-3.8-flash-tts").trim();
    const store = body.store !== false;

    const callVoicesCreate = (voiceType: "VOICE_TYPE_PROMPTED" | "prompted") =>
      fetch(VOICES_ENDPOINT, {
        method: "POST",
        headers: {
          "x-goog-api-key": apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          store,
          voice: {
            model,
            type: voiceType,
            display_name: displayName,
            language_code: languageCode,
            prompted: {
              input: promptText,
            },
          },
        }),
      });

    let res = await callVoicesCreate("VOICE_TYPE_PROMPTED");
    let data = await res.json().catch(() => ({}));

    // Fallback if endpoint expects lowercase enum string
    if (!res.ok && res.status === 400 && JSON.stringify(data).includes("VOICE_TYPE_PROMPTED")) {
      res = await callVoicesCreate("prompted");
      data = await res.json().catch(() => ({}));
    }

    if (!res.ok) {
      return NextResponse.json(
        {
          error:
            data?.error?.message ||
            `Voice Design API responded with status ${res.status}: ${res.statusText}`,
          status: res.status,
          details: data,
        },
        { status: res.status }
      );
    }

    const voiceId = String(data?.id || data?.name || data?.voice?.id || data?.voice?.name || "");
    const sampleObj = data?.sample_audio || data?.sampleAudio || data?.voice?.sample_audio || data?.voice?.sampleAudio;

    let sampleAudioDataUrl: string | null = null;
    let durationSeconds = 0;

    if (sampleObj?.data) {
      const mime = String(sampleObj.mime_type || sampleObj.mimeType || "audio/wav");
      const wav = ensureWavDataUrl(String(sampleObj.data), mime);
      sampleAudioDataUrl = wav.audioDataUrl;
      durationSeconds = wav.durationSeconds;
    }

    return NextResponse.json({
      success: true,
      voiceId,
      displayName: String(data?.display_name || data?.displayName || displayName),
      languageCode: String(data?.language_code || data?.languageCode || languageCode),
      sampleAudioDataUrl,
      durationSeconds,
      raw: data,
    });
  } catch (err: any) {
    console.error("[Design Voice API Error]:", err);
    return NextResponse.json(
      { error: err.message || "Failed to contact Gemini Voice Design API" },
      { status: 500 }
    );
  }
}
