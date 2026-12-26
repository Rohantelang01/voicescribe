import { NextRequest, NextResponse } from "next/server";
import { ensureWavDataUrl } from "@/lib/audio-wav";

export const maxDuration = 60;

const VOICES_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/voices";

const REGION_BY_LOCALE: Record<string, string> = {
  "hi-IN": "IN",
  "en-IN": "IN",
  "mr-IN": "IN",
  "bn-IN": "IN",
  "ta-IN": "IN",
  "te-IN": "IN",
  "gu-IN": "IN",
  "pa-IN": "IN",
  "en-US": "US",
  "en-GB": "GB",
};

interface RawVoice {
  id?: string;
  name?: string;
  display_name?: string;
  displayName?: string;
  type?: string;
  language_code?: string;
  languageCode?: string;
  region_code?: string;
  regionCode?: string;
  gender?: string;
  pitch?: string;
  accent?: string;
  persona?: string;
  description?: string;
  context?: string;
  expire_time?: string;
  expireTime?: string;
  model?: string;
  prompted?: { input?: string; base_voice?: string; baseVoice?: string };
  sample_audio?: { data?: string; mime_type?: string; mimeType?: string };
  sampleAudio?: { data?: string; mime_type?: string; mimeType?: string };
}

interface DesignVoiceRequest {
  action?: "design" | "list" | "get" | "delete";
  apiKey?: string;
  voiceId?: string;
  model?: string;
  displayName?: string;
  gender?: string;
  pitch?: string;
  accent?: string;
  persona?: string;
  languageCode?: string;
  regionCode?: string;
  ageHint?: string;
  baseVoice?: string;
  prompt?: string;
  store?: boolean;
  // List filters
  search?: string;
  filterGender?: string;
  filterPitch?: string;
  filterLanguage?: string;
  filterType?: string;
  pageSize?: number;
}

function normalizeVoiceId(raw: string): string {
  return raw.trim().replace(/^voices\//, "");
}

function normalizeGender(raw?: string): "male" | "female" | "neutral" | undefined {
  const g = (raw || "").trim().toLowerCase();
  if (g === "male" || g === "female" || g === "neutral") return g;
  return undefined;
}

function normalizePitch(raw?: string): "low" | "medium" | "high" | undefined {
  const p = (raw || "").trim().toLowerCase();
  if (p === "low" || p === "medium" || p === "high") return p;
  return undefined;
}

function mapVoiceSummary(v: RawVoice) {
  const id = String(v.id || v.name || "").replace(/^voices\//, "");
  const type = String(v.type || "");
  const isCustom =
    type.toUpperCase().includes("PROMPTED") ||
    type.toUpperCase().includes("REPLICATED") ||
    id.startsWith("voice_");
  return {
    id,
    displayName: String(v.display_name || v.displayName || v.name || id),
    type,
    languageCode: String(v.language_code || v.languageCode || ""),
    regionCode: String(v.region_code || v.regionCode || ""),
    gender: String(v.gender || ""),
    pitch: String(v.pitch || ""),
    accent: String(v.accent || ""),
    persona: String(v.persona || ""),
    description: String(v.description || ""),
    context: String(v.context || ""),
    expireTime: String(v.expire_time || v.expireTime || ""),
    prompt: String(v.prompted?.input || ""),
    baseVoice: String(v.prompted?.base_voice || v.prompted?.baseVoice || ""),
    isCustom,
  };
}

function buildEffectivePrompt(params: {
  rawPrompt: string;
  gender?: "male" | "female" | "neutral";
  ageHint?: string;
  accent?: string;
  pitch?: "low" | "medium" | "high";
}): string {
  const base = params.rawPrompt.trim();
  const lower = base.toLowerCase();
  const prefixParts: string[] = [];

  if (params.gender && params.gender !== "neutral") {
    const hasGenderWord =
      /\b(male|female|man|woman|boy|girl|guy|lady|masculine|feminine|baritone|tenor|bass|soprano|alto)\b/.test(
        lower
      );
    if (!hasGenderWord) {
      prefixParts.push(params.gender);
    }
  }

  const age = (params.ageHint || "").trim();
  if (age && !/\b\d{1,2}\s*(-|\s)?(year|yr|yo|s)\b/.test(lower)) {
    prefixParts.push(`${age}-year-old`);
  }

  const accent = (params.accent || "").trim();
  if (accent && accent.toLowerCase() !== "auto" && !lower.includes(accent.toLowerCase())) {
    prefixParts.push(`${accent} accent`);
  }

  if (params.pitch && !lower.includes(`${params.pitch} pitch`)) {
    prefixParts.push(`${params.pitch}-pitched`);
  }

  if (prefixParts.length === 0) return base;
  const lead = `A ${prefixParts.join(", ")} voice:`;
  return `${lead} ${base}`;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as DesignVoiceRequest;
    const apiKey = (body.apiKey || process.env.GEMINI_API_KEY || "").trim();
    if (!apiKey) {
      return NextResponse.json(
        { error: "Gemini API key is required. Add or select a project key first." },
        { status: 400 }
      );
    }

    // ── LIST (Extended Voice Library + Custom Stored Voices) ─────
    if (body.action === "list") {
      const params = new URLSearchParams();
      const pageSize = Math.min(Math.max(Number(body.pageSize) || 100, 1), 200);
      params.set("page_size", String(pageSize));
      if (body.search?.trim()) params.set("search", body.search.trim());
      if (body.filterGender && body.filterGender !== "all") {
        params.set("gender", body.filterGender.toLowerCase());
      }
      if (body.filterPitch && body.filterPitch !== "all") {
        params.set("pitch", body.filterPitch.toLowerCase());
      }
      if (body.filterLanguage && body.filterLanguage !== "all") {
        params.set("language_code", body.filterLanguage);
      }
      if (body.filterType && body.filterType !== "all") {
        params.set("type", body.filterType.toLowerCase());
      }

      let res = await fetch(`${VOICES_ENDPOINT}?${params.toString()}`, {
        method: "GET",
        headers: { "x-goog-api-key": apiKey },
      });
      if (!res.ok && res.status === 400) {
        // Fallback without filters if an older schema rejects a parameter
        res = await fetch(`${VOICES_ENDPOINT}?pageSize=200`, {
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
              `Voices API returned status ${res.status}: ${res.statusText}`,
            status: res.status,
          },
          { status: res.status }
        );
      }

      const rawVoices: RawVoice[] = Array.isArray(data?.voices) ? data.voices : [];
      const voices = rawVoices.map(mapVoiceSummary);
      voices.sort((a, b) => Number(b.isCustom) - Number(a.isCustom));

      return NextResponse.json({
        success: true,
        voices,
        totalCount: voices.length,
      });
    }

    // ── GET (Fetch custom voice details + WAV sample_audio) ──────
    if (body.action === "get") {
      const voiceId = normalizeVoiceId(body.voiceId || "");
      if (!voiceId) {
        return NextResponse.json({ error: "voiceId is required." }, { status: 400 });
      }
      const res = await fetch(`${VOICES_ENDPOINT}/${encodeURIComponent(voiceId)}`, {
        method: "GET",
        headers: { "x-goog-api-key": apiKey },
      });
      const data = (await res.json().catch(() => ({}))) as RawVoice & {
        error?: { message?: string };
      };
      if (!res.ok) {
        return NextResponse.json(
          { error: data?.error?.message || `Failed to load voice (${res.status})` },
          { status: res.status }
        );
      }

      const sampleObj = data.sample_audio || data.sampleAudio;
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
        voice: mapVoiceSummary(data),
        sampleAudioDataUrl,
        durationSeconds,
      });
    }

    // ── DELETE (Remove stored custom voice from Google project) ──
    if (body.action === "delete") {
      const voiceId = normalizeVoiceId(body.voiceId || "");
      if (!voiceId) {
        return NextResponse.json({ error: "voiceId is required." }, { status: 400 });
      }
      const res = await fetch(`${VOICES_ENDPOINT}/${encodeURIComponent(voiceId)}`, {
        method: "DELETE",
        headers: { "x-goog-api-key": apiKey },
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        return NextResponse.json(
          { error: data?.error?.message || `Failed to delete voice (${res.status})` },
          { status: res.status }
        );
      }
      return NextResponse.json({ success: true, deletedVoiceId: voiceId });
    }

    // ── DESIGN / REMIX (POST /v1beta/voices) ─────────────────────
    const rawPrompt = (body.prompt || "").trim();
    if (!rawPrompt) {
      return NextResponse.json(
        { error: "Voice description prompt is required." },
        { status: 400 }
      );
    }

    const displayName = (body.displayName || "Custom Voice").trim();
    const languageCode = (body.languageCode || "en-US").trim();
    const regionCode = (body.regionCode || REGION_BY_LOCALE[languageCode] || "").trim();
    const model = (body.model || "gemini-3.8-flash-tts").trim();
    const store = body.store !== false;
    const gender = normalizeGender(body.gender);
    const pitch = normalizePitch(body.pitch);
    const accent = (body.accent || "").trim();
    const persona = (body.persona || "").trim();
    const baseVoice = (body.baseVoice || "").trim();

    const effectivePrompt = buildEffectivePrompt({
      rawPrompt,
      gender,
      ageHint: body.ageHint,
      accent,
      pitch,
    });

    const buildPayload = (voiceType: "prompted" | "VOICE_TYPE_PROMPTED", includeStructured: boolean) => {
      const voiceObj: Record<string, unknown> = {
        model,
        type: voiceType,
        display_name: displayName,
        language_code: languageCode,
        prompted: baseVoice
          ? { input: effectivePrompt, base_voice: baseVoice }
          : { input: effectivePrompt },
      };

      if (includeStructured) {
        if (gender) voiceObj.gender = gender;
        if (pitch) voiceObj.pitch = pitch;
        if (accent && accent.toLowerCase() !== "auto") voiceObj.accent = accent;
        if (persona) voiceObj.persona = persona;
        if (regionCode) voiceObj.region_code = regionCode;
      }

      return { store, voice: voiceObj };
    };

    const callCreate = (voiceType: "prompted" | "VOICE_TYPE_PROMPTED", includeStructured: boolean) =>
      fetch(VOICES_ENDPOINT, {
        method: "POST",
        headers: {
          "x-goog-api-key": apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(buildPayload(voiceType, includeStructured)),
      });

    // Primary call: exact official OpenAPI schema ("prompted" + structured gender/pitch/accent/region)
    let res = await callCreate("prompted", true);
    let data = await res.json().catch(() => ({}));

    // Fallback 1: uppercase enum if endpoint expects it
    if (!res.ok && res.status === 400 && JSON.stringify(data).toLowerCase().includes("type")) {
      res = await callCreate("VOICE_TYPE_PROMPTED", true);
      data = await res.json().catch(() => ({}));
    }

    // Fallback 2: strip optional metadata fields if a specific field is rejected
    if (!res.ok && res.status === 400) {
      res = await callCreate("prompted", false);
      data = await res.json().catch(() => ({}));
    }

    if (!res.ok) {
      return NextResponse.json(
        {
          error:
            data?.error?.message ||
            `Voice Design API returned status ${res.status}: ${res.statusText}`,
          status: res.status,
          details: data,
        },
        { status: res.status }
      );
    }

    const voiceObj = (data?.voice || data) as RawVoice;
    const voiceId = normalizeVoiceId(String(voiceObj?.id || voiceObj?.name || ""));
    const sampleObj =
      data?.sample_audio ||
      data?.sampleAudio ||
      voiceObj?.sample_audio ||
      voiceObj?.sampleAudio;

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
      displayName: String(voiceObj?.display_name || voiceObj?.displayName || displayName),
      languageCode: String(voiceObj?.language_code || voiceObj?.languageCode || languageCode),
      gender: String(voiceObj?.gender || gender || ""),
      pitch: String(voiceObj?.pitch || pitch || ""),
      accent: String(voiceObj?.accent || accent || ""),
      effectivePrompt,
      sampleAudioDataUrl,
      durationSeconds,
      baseVoice: baseVoice || "",
    });
  } catch (err: unknown) {
    console.error("[Design Voice API Error]:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to contact Gemini Voice Design API" },
      { status: 500 }
    );
  }
}
