import { NextRequest, NextResponse } from "next/server";
import {
  callGeminiGenerateText,
  GeminiChatMessage,
  resolveGeminiTextModel,
} from "@/lib/gemini-text-models";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      provider?: "gemini" | "groq";
      model?: string;
      apiKey?: string;
      systemPrompt?: string;
      messages?: GeminiChatMessage[];
      temperature?: number;
    };

    const provider = body.provider === "groq" ? "groq" : "gemini";
    const apiKey = (body.apiKey || "").trim();
    const messages = Array.isArray(body.messages) ? body.messages : [];
    const systemPrompt = (body.systemPrompt || "").trim();
    const temperature = typeof body.temperature === "number" ? body.temperature : 0.4;

    if (!apiKey) {
      return NextResponse.json(
        { error: `Missing ${provider === "groq" ? "Groq" : "Gemini"} API key.` },
        { status: 400 }
      );
    }

    if (messages.length === 0) {
      return NextResponse.json(
        { error: "At least one message is required." },
        { status: 400 }
      );
    }

    if (provider === "groq") {
      const targetModel = (body.model || "openai/gpt-oss-20b").trim();
      const startTime = Date.now();
      const groqMessages = [
        ...(systemPrompt ? [{ role: "system", content: systemPrompt }] : []),
        ...messages.map((m) => ({
          role: m.role === "assistant" ? "assistant" : "user",
          content: m.content,
        })),
      ];

      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: targetModel,
          temperature,
          messages: groqMessages,
        }),
        signal: AbortSignal.timeout(45000),
      });

      const latencyMs = Date.now() - startTime;
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return NextResponse.json(
          {
            error: data?.error?.message || `Groq ${targetModel} failed (${res.status})`,
            status: res.status,
            model: targetModel,
            latencyMs,
          },
          { status: res.status }
        );
      }

      const reply = String(data?.choices?.[0]?.message?.content || "").trim();
      return NextResponse.json({
        success: true,
        provider: "groq",
        model: targetModel,
        reply,
        latencyMs,
        usage: data?.usage || null,
      });
    }

    const targetModel = resolveGeminiTextModel(body.model);
    const result = await callGeminiGenerateText({
      apiKey,
      model: targetModel,
      messages,
      systemPrompt,
      temperature,
      timeoutMs: 45000,
    });

    return NextResponse.json({
      success: true,
      provider: "gemini",
      model: result.model,
      reply: result.text,
      latencyMs: result.latencyMs,
      usage: result.usageMetadata || null,
    });
  } catch (err: unknown) {
    const e = err as Error & { status?: number };
    const status = typeof e?.status === "number" ? e.status : 500;
    return NextResponse.json(
      {
        error: e?.message || "Model test request failed",
        status,
      },
      { status }
    );
  }
}
