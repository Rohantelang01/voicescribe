import { NextRequest, NextResponse } from "next/server";
import {
  GROQ_TEXT_MODELS,
  callGeminiGenerateText,
  resolveGeminiTextModel,
} from "@/lib/gemini-text-models";

export const maxDuration = 60;

const GROQ_ID_SET = new Set<string>(GROQ_TEXT_MODELS.map((m) => m.id));

const GEMINI_38_VOCAL_TAGS = [
  "<argh>", "<breath>", "<heavy breath>", "<exhales>",
  "<cackle>", "<cheer>", "<chuckle>", "<chuckles>", "<cough>",
  "<cry>", "<gasp>", "<giggle>", "<groan>",
  "<growl>", "<grunt>", "<grr>", "<hiss>",
  "<laugh>", "<laughter>", "<moan>", "<pant>", "<pff>", "<phew>",
  "<scream>", "<shout>", "<shriek>", "<sigh>", "<sighs>",
  "<sneeze>", "<snicker>", "<snort>", "<sob>",
  "<throat-clearing>", "<tsk>", "<whimper>", "<whispers>", "<whispering>",
  "<yawn>", "<short pause>", "<long pause>",
].join(", ");

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      text?: string;
      model?: string;
      groqApiKey?: string;
      geminiApiKey?: string;
      persona?: {
        name?: string;
        title?: string;
        domain?: string;
        gender?: string;
        perceivedAge?: string;
        pacingNote?: string;
        directorPrompt?: string;
      };
    };

    const rawText = (body.text || "").trim();
    if (!rawText) {
      return NextResponse.json(
        { error: "Script text is required to improve emotion." },
        { status: 400 }
      );
    }

    const requestedModel = (body.model || "openai/gpt-oss-120b").trim();
    const isGroq = GROQ_ID_SET.has(requestedModel);
    const groqKey = (body.groqApiKey || "").trim();
    const geminiKey = (body.geminiApiKey || "").trim();
    const persona = body.persona || {};

    const systemInstruction = `You are a Gemini 3.8 TTS Voice-Acting Script Enhancer for VoiceScribe.
Your job is to enhance the user's voiceover script with natural emphasis, punctuation, and Gemini 3.8 inline vocal tags tailored strictly to this character's persona.

CHARACTER PERSONA:
- Name: ${persona.name || "Narrator"} (${persona.gender || "Neutral"}, ${persona.perceivedAge || "25"}y)
- Role / Title: ${persona.title || "Storyteller"}
- Domain: ${persona.domain || "General"}
- Pacing Note: ${persona.pacingNote || "Natural engaging pace"}
- Delivery Style: ${persona.directorPrompt || "Expressive, clear narration"}

GEMINI 3.8 PROMPTING FORMAT RULES (FOLLOW STRICTLY):
1. PRESERVE WORDS & LANGUAGE: Do NOT translate, summarize, add extra sentences, or rewrite the user's original words (keep Hindi, Hinglish, or English words exact). Only enhance delivery with punctuation, capitalization for emphasis, and inline angle-bracket vocal tags.
2. EMPHASIS: Capitalize ONLY key impact/punch words together with punctuation (e.g. "This is a VERY important point!" or "It was a VERY long day <sigh> ... nobody listens anymore." or "Yeh duniya ka SABSE bada desh hai!"). Do NOT capitalize whole sentences—use sparingly for high-impact words.
3. INLINE VOCAL BURSTS & NON-SPEECH SOUNDS: Place human vocalizations inline in angle brackets (<...>) strictly at the point where the sound should occur. ONLY use tags from this official Gemini 3.8 list:
   ${GEMINI_38_VOCAL_TAGS}
4. NO INVALID TAGS OR SOUND EFFECTS:
   - NEVER use square brackets [...] or parentheses (...) for stage directions—Gemini 3.8 reads text verbatim!
   - NEVER invent non-vocal sound effects like <applause>, <music>, <boom>, <ding>.
   - Use tags tastefully and naturally matching the character persona (e.g. <short pause> before big reveals, <breath> or <gasp> on shock, <chuckle> / <sigh> where emotionally fitting—do not spam every line).
5. OUTPUT ONLY THE ENHANCED SCRIPT TEXT. No intro, no explanation, no markdown code fences, no surrounding quotes.`;

    const userPrompt = `Enhance this voiceover script for ${persona.name || "the speaker"} using Gemini 3.8 Emphasis + inline <...> vocal tags:\n\n${rawText}`;

    if (isGroq) {
      if (!groqKey) {
        return NextResponse.json(
          { error: "Groq API Key is required for Groq models. Please add it in API Settings." },
          { status: 400 }
        );
      }

      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${groqKey}`,
        },
        body: JSON.stringify({
          model: requestedModel,
          temperature: 0.35,
          messages: [
            { role: "system", content: systemInstruction },
            { role: "user", content: userPrompt },
          ],
        }),
        signal: AbortSignal.timeout(45000),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return NextResponse.json(
          {
            error:
              data?.error?.message ||
              `Groq ${requestedModel} failed (${res.status})`,
          },
          { status: res.status }
        );
      }

      const improvedText = String(data?.choices?.[0]?.message?.content || "")
        .replace(/^```[a-z]*\n?/i, "")
        .replace(/```$/i, "")
        .trim();

      if (!improvedText) {
        return NextResponse.json(
          { error: "Model returned empty output. Please retry." },
          { status: 502 }
        );
      }

      return NextResponse.json({
        success: true,
        improvedText,
        model: requestedModel,
        provider: "groq",
      });
    }

    if (!geminiKey) {
      return NextResponse.json(
        { error: "Gemini API Key is required for Gemini/Gemma models. Please add it in API Settings." },
        { status: 400 }
      );
    }

    const resolvedModel = resolveGeminiTextModel(requestedModel);
    const result = await callGeminiGenerateText({
      apiKey: geminiKey,
      model: resolvedModel,
      systemPrompt: systemInstruction,
      messages: [{ role: "user", content: userPrompt }],
      temperature: 0.35,
      timeoutMs: 45000,
    });

    const improvedText = result.text
      .replace(/^```[a-z]*\n?/i, "")
      .replace(/```$/i, "")
      .trim();

    if (!improvedText) {
      return NextResponse.json(
        { error: "Model returned empty output. Please retry." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      improvedText,
      model: result.model,
      provider: "gemini",
    });
  } catch (err: unknown) {
    const e = err as Error & { status?: number };
    return NextResponse.json(
      { error: e?.message || "Failed to improve emotion" },
      { status: typeof e?.status === "number" ? e.status : 500 }
    );
  }
}
