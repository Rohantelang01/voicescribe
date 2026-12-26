// ─────────────────────────────────────────────────────────────
// personas.ts
// Dynamic AI Voice Persona Registry for Audio Studio
// Fully customizable, user-editable, stored in LocalStorage
// ─────────────────────────────────────────────────────────────

export interface GeminiVoiceInfo {
  id: string;
  name: string;
  gender: "Female" | "Male";
  tone: string;
  bestFor: string;
}

export const GEMINI_VOICES: GeminiVoiceInfo[] = [
  {
    id: "Zephyr",
    name: "Zephyr",
    gender: "Female",
    tone: "Bright — crisp, lively, clear upper-mid presence",
    bestFor: "Intros, Explainers, Positive News, Tutorials",
  },
  {
    id: "Puck",
    name: "Puck",
    gender: "Male",
    tone: "Upbeat — energetic, youthful, lively & punchy",
    bestFor: "Tech Reviews, Gaming, YouTube Shorts, Reaction",
  },
  {
    id: "Charon",
    name: "Charon",
    gender: "Male",
    tone: "Informative — steady, authoritative, calm & grounded",
    bestFor: "Documentary, Mystery, True Crime, Structured Narration",
  },
  {
    id: "Kore",
    name: "Kore",
    gender: "Female",
    tone: "Firm — balanced, confident, warm chest resonance",
    bestFor: "Documentary, Educational, History, Serious Explainer",
  },
  {
    id: "Fenrir",
    name: "Fenrir",
    gender: "Male",
    tone: "Excitable — passionate, expressive, articulate presence",
    bestFor: "Audiobooks, Storytelling, Podcasts, Long-form Essays",
  },
  {
    id: "Leda",
    name: "Leda",
    gender: "Female",
    tone: "Youthful — fresh, lively, friendly young voice",
    bestFor: "Kids Content, Lifestyle Vlogs, Fashion, Youth Shows",
  },
  {
    id: "Orus",
    name: "Orus",
    gender: "Male",
    tone: "Firm — steady, confident, grounded delivery",
    bestFor: "Documentary, Geo-Facts, Explainers, Corporate Narration",
  },
  {
    id: "Aoede",
    name: "Aoede",
    gender: "Female",
    tone: "Breezy — natural conversational, relaxed & dynamic",
    bestFor: "Finance, Daily Vlogs, Commercials, Corporate",
  },
  {
    id: "Callirrhoe",
    name: "Callirrhoe",
    gender: "Female",
    tone: "Easy-going — relaxed, friendly, smooth flow",
    bestFor: "Travel Vlogs, Lifestyle, Soft Explainers",
  },
  {
    id: "Autonoe",
    name: "Autonoe",
    gender: "Female",
    tone: "Bright — clear, cheerful, sparkling presence",
    bestFor: "Commercials, Kids Stories, Positive News",
  },
  {
    id: "Enceladus",
    name: "Enceladus",
    gender: "Male",
    tone: "Breathy — soft, airy, close-mic texture",
    bestFor: "Intimate Narration, Storytelling, Calm Briefs",
  },
  {
    id: "Iapetus",
    name: "Iapetus",
    gender: "Male",
    tone: "Clear — precise, neutral, highly intelligible",
    bestFor: "E-learning, Tutorials, How-to Guides",
  },
  {
    id: "Umbriel",
    name: "Umbriel",
    gender: "Male",
    tone: "Easy-going — calm, laid-back, smooth talker",
    bestFor: "Podcasts, Chill Commentary, Interviews",
  },
  {
    id: "Algieba",
    name: "Algieba",
    gender: "Male",
    tone: "Smooth — polished, flowing, professional",
    bestFor: "Ads, Brand Films, Announcements",
  },
  {
    id: "Despina",
    name: "Despina",
    gender: "Female",
    tone: "Smooth — silky, gentle, graceful delivery",
    bestFor: "Luxury Brands, Beauty, Wellness",
  },
  {
    id: "Erinome",
    name: "Erinome",
    gender: "Female",
    tone: "Clear — articulate, clean, gentle diction",
    bestFor: "Audiobooks, Explainers, Educational Guides",
  },
  {
    id: "Algenib",
    name: "Algenib",
    gender: "Male",
    tone: "Gravelly — textured, raspy, rugged character",
    bestFor: "Thrillers, Gritty Storytelling, Trailers, Drama",
  },
  {
    id: "Rasalgethi",
    name: "Rasalgethi",
    gender: "Male",
    tone: "Informative — professional, steady, articulate narrator",
    bestFor: "News, Documentary, Science, History Explainers",
  },
  {
    id: "Laomedeia",
    name: "Laomedeia",
    gender: "Female",
    tone: "Upbeat — positive, lively, expressive energy",
    bestFor: "Reels, Lifestyle, Promos, Engaging Stories",
  },
  {
    id: "Achernar",
    name: "Achernar",
    gender: "Female",
    tone: "Soft — gentle, higher register, warm & delicate",
    bestFor: "Meditation, Bedtime Stories, Intimate Narration",
  },
  {
    id: "Alnilam",
    name: "Alnilam",
    gender: "Male",
    tone: "Firm — confident, stable, trustworthy delivery",
    bestFor: "Finance, News, Documentary, Corporate",
  },
  {
    id: "Schedar",
    name: "Schedar",
    gender: "Male",
    tone: "Even — measured, composed, steady rhythm",
    bestFor: "Reports, Analysis, Podcasts",
  },
  {
    id: "Gacrux",
    name: "Gacrux",
    gender: "Female",
    tone: "Mature — experienced, grounded, poised female voice",
    bestFor: "Documentary, Biographies, Authority Narration",
  },
  {
    id: "Pulcherrima",
    name: "Pulcherrima",
    gender: "Female",
    tone: "Forward — bright, direct, projecting presence",
    bestFor: "Announcements, Shorts Hooks, Brand Promos",
  },
  {
    id: "Achird",
    name: "Achird",
    gender: "Male",
    tone: "Friendly — approachable, conversational, warm",
    bestFor: "YouTube Explainers, Community, Tutorials",
  },
  {
    id: "Zubenelgenubi",
    name: "Zubenelgenubi",
    gender: "Male",
    tone: "Casual — relaxed, natural, everyday conversational",
    bestFor: "Podcasts, Reaction, Casual Commentary",
  },
  {
    id: "Vindemiatrix",
    name: "Vindemiatrix",
    gender: "Female",
    tone: "Gentle — calm, soft-spoken, soothing cadence",
    bestFor: "Literature, Mindfulness, Cultural Essays",
  },
  {
    id: "Sadachbia",
    name: "Sadachbia",
    gender: "Male",
    tone: "Lively — animated, spirited, expressive bounce",
    bestFor: "Entertainment, Shorts, Dynamic Storytelling",
  },
  {
    id: "Sadaltager",
    name: "Sadaltager",
    gender: "Male",
    tone: "Knowledgeable — wise, professor-like warmth",
    bestFor: "Education, Science, Explainers",
  },
  {
    id: "Sulafat",
    name: "Sulafat",
    gender: "Female",
    tone: "Warm — friendly, smooth, caring mid-register",
    bestFor: "Wellness, Family Content, Storytelling, Guides",
  },
];

export interface PersonaTemplate {
  id: string;
  title: string;
  topic: string;
  text: string;
}

export interface PersonaConfig {
  id: string;
  name: string;
  title: string;
  domain: string;
  gender: "Female" | "Male";
  perceivedAge: string;
  avatarUrl?: string;
  avatarEmoji?: string;
  baseVoice: string;
  pacingNote: string;
  directorPrompt: string;
  templates: PersonaTemplate[];
  isBuiltIn?: boolean;
}

const dicebear = (style: "adventurer" | "lorelei" | "avataaars", seed: string) =>
  `https://api.dicebear.com/7.x/${style}/svg?seed=${encodeURIComponent(seed)}`;

export const DEFAULT_PERSONAS: Record<string, PersonaConfig> = {
  arya: {
    id: "arya",
    name: "Arya",
    title: "Curious History & Culture Storyteller",
    domain: "History, Art & Culture Shorts",
    gender: "Female",
    perceivedAge: "23",
    avatarUrl: dicebear("adventurer", "arya-historian"),
    baseVoice: "Kore",
    pacingNote:
      "Fast, engaging Shorts pace (150–165 WPM) with rich warmth, crisp articulation, and suspenseful historical pauses.",
    directorPrompt:
      "Warm, curious, articulate 23-year-old female history storyteller with rich chest resonance, grounded confidence, engaging Shorts pace (~155 WPM), and brief suspenseful pauses before key reveals.",
    templates: [
      {
        id: "template_arya_history",
        title: "Ancient Origin of Chess",
        topic: "World History & Strategy",
        text: "Chess did not start in Europe. Its roots trace back over 1,500 years to Gupta-era India, where a strategy game called Chaturanga mirrored four divisions of an ancient army: infantry, cavalry, elephants, and chariots. Kings used the board to rehearse battlefield tactics without spilling a single drop of blood.",
      },
    ],
    isBuiltIn: true,
  },
  leo: {
    id: "leo",
    name: "Leo",
    title: "Fast-Paced Tech Explainer",
    domain: "Tech Reviews, AI & Shorts",
    gender: "Male",
    perceivedAge: "26",
    avatarUrl: dicebear("adventurer", "leo-tech-host"),
    baseVoice: "Puck",
    pacingNote:
      "Upbeat, punchy pace (160–170 WPM) with crisp articulation and energetic pauses before key takeaways.",
    directorPrompt:
      "Upbeat, enthusiastic 26-year-old male tech explainer with crisp articulation, friendly conversational energy, fast Shorts pace (~165 WPM), and punchy pauses before technical terms.",
    templates: [
      {
        id: "template_leo_tech",
        title: "End-to-End Encryption in 30 Seconds",
        topic: "Cybersecurity & Privacy",
        text: "Ever wonder if messaging apps can actually read your private texts? With end-to-end encryption, they cannot. Every message is locked with a public key on your phone and can only be unlocked by the private key sitting on your friend's device. Think of it as an unbreakable digital vault.",
      },
    ],
    isBuiltIn: true,
  },
  gyan: {
    id: "gyan",
    name: "Gyan",
    title: "Energetic Geography & Facts Narrator",
    domain: "Maps, Geo-Facts & Trivia Reels",
    gender: "Male",
    perceivedAge: "38",
    avatarUrl: dicebear("avataaars", "gyan-geo-facts"),
    baseVoice: "Orus",
    pacingNote:
      "Punchy rapid-fire pace (145–160 WPM) with bold emphasis on numbers, scale, and surprising facts.",
    directorPrompt:
      "High-energy, confident 38-year-old male facts narrator with steady firm resonance, punchy delivery (~150 WPM), clear emphasis on numbers, and quick dramatic beats before surprising reveals.",
    templates: [
      {
        id: "template_gyan_geo",
        title: "The Smallest Countries on Earth",
        topic: "Geography Facts",
        text: "What is the smallest country on Earth? Vatican City, covering just 0.44 square kilometers. Second place goes to Monaco, small enough to walk across in under an hour. And third is Nauru, an island nation of only 21 square kilometers.",
      },
    ],
    isBuiltIn: true,
  },
  maya: {
    id: "maya",
    name: "Maya",
    title: "Finance & Business Analyst",
    domain: "Personal Finance, Markets & Startups",
    gender: "Female",
    perceivedAge: "29",
    avatarUrl: dicebear("lorelei", "maya-finance-pro"),
    baseVoice: "Aoede",
    pacingNote:
      "Clear conversational pace (140–150 WPM), relaxed authority, smooth pacing on financial numbers.",
    directorPrompt:
      "Sharp, approachable 29-year-old female finance analyst with natural breezy confidence, clear diction, steady conversational pace (~145 WPM), and clean pauses after key numbers and takeaways.",
    templates: [
      {
        id: "template_maya_finance",
        title: "The Power of Compound Interest",
        topic: "Personal Finance",
        text: "Most people think building wealth takes huge paychecks. In reality, time does the heavy lifting. When your earnings start generating their own earnings year after year, growth shifts from a straight line into a steep curve.",
      },
    ],
    isBuiltIn: true,
  },
  marcus: {
    id: "marcus",
    name: "Marcus",
    title: "True Crime & Mystery Documentary Host",
    domain: "Mystery, True Crime & Deep Dives",
    gender: "Male",
    perceivedAge: "38",
    avatarUrl: dicebear("adventurer", "marcus-mystery"),
    baseVoice: "Charon",
    pacingNote:
      "Measured, suspenseful documentary pace (120–135 WPM) with deliberate dramatic pauses.",
    directorPrompt:
      "Deep, calm, authoritative 38-year-old male documentary narrator with steady grounded delivery, slow suspenseful pacing (~128 WPM), restrained tension, and deliberate pauses before plot turns.",
    templates: [
      {
        id: "template_marcus_mystery",
        title: "The Unsolved Signal",
        topic: "Mystery & Investigation",
        text: "At 11:42 PM, every radar screen along the northern coast went blank for exactly nineteen seconds. When the signal returned, the freighter that had been anchored three miles offshore was gone. No distress call. No debris.",
      },
    ],
    isBuiltIn: true,
  },
  elena: {
    id: "elena",
    name: "Elena",
    title: "Biography & Authority Documentary Voice",
    domain: "Biographies, Essays & Long-Form Video",
    gender: "Female",
    perceivedAge: "42",
    avatarUrl: dicebear("lorelei", "elena-documentary"),
    baseVoice: "Gacrux",
    pacingNote:
      "Poised, deliberate narration (125–140 WPM) with rich gravitas and clean sentence endings.",
    directorPrompt:
      "Mature, poised, deeply trustworthy 42-year-old female documentary narrator with grounded authority, expressive restraint, measured pacing (~132 WPM), and clean breathing room between thoughts.",
    templates: [
      {
        id: "template_elena_bio",
        title: "Anatomy of a Breakthrough",
        topic: "Biography & Science",
        text: "For twelve winters, her laboratory notebooks recorded nothing but quiet failures. Yet every flawed equation narrowed the search, until one cold Tuesday morning changed modern physics forever.",
      },
    ],
    isBuiltIn: true,
  },
  viktor: {
    id: "viktor",
    name: "Viktor",
    title: "Thriller, Horror & Trailer Voice",
    domain: "Trailers, Horror Stories & Drama",
    gender: "Male",
    perceivedAge: "46",
    avatarUrl: dicebear("avataaars", "viktor-thriller"),
    baseVoice: "Algenib",
    pacingNote:
      "Slow, gravelly cinematic pace (105–125 WPM) with intense low-end weight and long tension beats.",
    directorPrompt:
      "Gravelly, rugged, intense 46-year-old male cinematic trailer narrator with textured low resonance, slow ominous pacing (~115 WPM), controlled whisper-to-bold dynamics, and haunting pauses.",
    templates: [
      {
        id: "template_viktor_trailer",
        title: "No Way Back",
        topic: "Cinematic Trailer",
        text: "Some doors were locked for a reason. When the lights fail and the footsteps stop outside your room... remember one rule. Do not answer the knock.",
      },
    ],
    isBuiltIn: true,
  },
  zara: {
    id: "zara",
    name: "Zara",
    title: "Viral Reels & Lifestyle Host",
    domain: "Lifestyle, Travel, Fashion & Promos",
    gender: "Female",
    perceivedAge: "21",
    avatarUrl: dicebear("adventurer", "zara-lifestyle"),
    baseVoice: "Laomedeia",
    pacingNote:
      "Bright, upbeat pace (155–170 WPM) with lively bounce, smile-in-voice warmth, and crisp hooks.",
    directorPrompt:
      "Lively, bright, upbeat 21-year-old female creator with expressive positive energy, fast social-media hook pace (~160 WPM), clear enthusiastic inflection, and effortless charm.",
    templates: [
      {
        id: "template_zara_reels",
        title: "3-Second Hook Promo",
        topic: "Lifestyle & Creators",
        text: "Stop scrolling for three seconds—because this tiny morning habit completely changed how I get ready in half the time. Let me show you exactly how it works!",
      },
    ],
    isBuiltIn: true,
  },
  sam: {
    id: "sam",
    name: "Sam",
    title: "Podcast & Chill Commentary Host",
    domain: "Podcasts, Interviews & Casual Essays",
    gender: "Male",
    perceivedAge: "31",
    avatarUrl: dicebear("avataaars", "sam-podcast-host"),
    baseVoice: "Umbriel",
    pacingNote:
      "Easy-going conversational flow (130–145 WPM) with relaxed warmth and natural phrasing.",
    directorPrompt:
      "Relaxed, laid-back 31-year-old male podcast host with warm smooth conversational flow, easy-going authenticity (~138 WPM), subtle humor, and natural close-mic pacing.",
    templates: [
      {
        id: "template_sam_podcast",
        title: "Late-Night Creative Talk",
        topic: "Podcast Intro",
        text: "Hey everyone, welcome back to the show. Grab a coffee, settle in, because tonight we are talking about why the best ideas almost always show up the moment you stop forcing them.",
      },
    ],
    isBuiltIn: true,
  },
  claire: {
    id: "claire",
    name: "Claire",
    title: "Calm Meditation & Bedtime Storyteller",
    domain: "Mindfulness, Sleep Stories & Wellness",
    gender: "Female",
    perceivedAge: "34",
    avatarUrl: dicebear("lorelei", "claire-mindfulness"),
    baseVoice: "Achernar",
    pacingNote:
      "Very slow, soothing cadence (95–115 WPM) with airy softness and gentle lingering pauses.",
    directorPrompt:
      "Soft, delicate, soothing 34-year-old female wellness and bedtime narrator with gentle airy warmth, slow calming rhythm (~105 WPM), and unhurried reassuring pauses.",
    templates: [
      {
        id: "template_claire_calm",
        title: "Evening Wind-Down",
        topic: "Meditation & Sleep",
        text: "Take a slow, easy breath in... and let your shoulders drop as you exhale. Everything that needed to happen today can wait until morning. Right now, there is nowhere else you need to be.",
      },
    ],
    isBuiltIn: true,
  },
  professor: {
    id: "professor",
    name: "Professor Reed",
    title: "Science & Education Guide",
    domain: "Science, Tutorials & E-Learning",
    gender: "Male",
    perceivedAge: "52",
    avatarUrl: dicebear("avataaars", "professor-reed-sci"),
    baseVoice: "Sadaltager",
    pacingNote:
      "Steady, thoughtful lecture pace (130–142 WPM) with clear emphasis on concepts and structure.",
    directorPrompt:
      "Wise, knowledgeable 52-year-old male educator with warm professor-like clarity, steady measured pacing (~136 WPM), encouraging curiosity, and precise emphasis on key concepts.",
    templates: [
      {
        id: "template_reed_science",
        title: "Why the Sky Turns Red at Sunset",
        topic: "Physics & Nature",
        text: "Sunlight looks white, yet it carries every color of the rainbow. At sunset, light travels through far more atmosphere before reaching your eyes—scattering away the blue wavelengths and leaving warm oranges and deep reds behind.",
      },
    ],
    isBuiltIn: true,
  },
  nina: {
    id: "nina",
    name: "Nina",
    title: "Playful Kids & Animated Storyteller",
    domain: "Kids Stories, Animation & Fun Learning",
    gender: "Female",
    perceivedAge: "20",
    avatarUrl: dicebear("adventurer", "nina-playful-stories"),
    baseVoice: "Leda",
    pacingNote:
      "Expressive, bouncy pace (140–155 WPM) with bright curiosity and joyful vocal contrast.",
    directorPrompt:
      "Fresh, friendly, youthful 20-year-old female animated storyteller with bright playful energy, expressive cheerful pacing (~148 WPM), clear gentle diction, and warm wonder.",
    templates: [
      {
        id: "template_nina_stories",
        title: "The Curious Paper Boat",
        topic: "Animated Storytelling",
        text: "One rainy afternoon, a tiny blue paper boat slipped right off the windowsill and splashed into the biggest puddle on Maple Street. Where do you think it was sailing first?",
      },
    ],
    isBuiltIn: true,
  },
};

export const DEFAULT_PERSONA_ID = "arya";
const PERSONAS_STORAGE_KEY = "audio_studio_personas_v4";
const PROMPT38_MIGRATION_KEY = "voicescribe.prompt38Migrated.v1";
const AVATAR_DICEBEAR_MIGRATION_KEY = "voicescribe.defaultAvatarsMigrated.v1";

export function loadPersonas(): Record<string, PersonaConfig> {
  if (typeof window === "undefined") {
    return DEFAULT_PERSONAS;
  }

  try {
    const raw = localStorage.getItem(PERSONAS_STORAGE_KEY);
    if (!raw) {
      // Clear legacy persona keys so old voices do not linger
      localStorage.removeItem("audio_studio_personas_v2");
      localStorage.removeItem("audio_studio_personas_v3");
      localStorage.setItem(PROMPT38_MIGRATION_KEY, "1");
      localStorage.setItem(AVATAR_DICEBEAR_MIGRATION_KEY, "1");
      savePersonas(DEFAULT_PERSONAS);
      return DEFAULT_PERSONAS;
    }

    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Object.keys(parsed).length === 0) {
      savePersonas(DEFAULT_PERSONAS);
      return DEFAULT_PERSONAS;
    }

    // Preserve saved customizations (including designed custom voice IDs) while keeping defaults present
    const merged: Record<string, PersonaConfig> = { ...DEFAULT_PERSONAS };
    for (const [id, persona] of Object.entries(parsed)) {
      if (persona && typeof persona === "object") {
        merged[id] = persona as PersonaConfig;
      }
    }

    let needsSave = false;

    // One-time upgrade: align built-in defaults' directorPrompt with Gemini 3.8 speechMetadata.style
    if (!localStorage.getItem(PROMPT38_MIGRATION_KEY)) {
      for (const [defId, defPersona] of Object.entries(DEFAULT_PERSONAS)) {
        if (merged[defId]) {
          merged[defId] = {
            ...merged[defId],
            directorPrompt: defPersona.directorPrompt,
          };
        }
      }
      localStorage.setItem(PROMPT38_MIGRATION_KEY, "1");
      needsSave = true;
    }

    // One-time upgrade: replace removed local stored avatars (/professors/...) with DiceBear avatars
    if (!localStorage.getItem(AVATAR_DICEBEAR_MIGRATION_KEY)) {
      for (const [id, p] of Object.entries(merged)) {
        const def = DEFAULT_PERSONAS[id];
        const hasRemovedLocalAvatar =
          typeof p.avatarUrl === "string" && p.avatarUrl.includes("/professors/");
        if (hasRemovedLocalAvatar || (def && !p.avatarUrl)) {
          merged[id] = {
            ...p,
            avatarUrl: def?.avatarUrl || dicebear("adventurer", p.name || id),
            avatarEmoji: undefined,
          };
        } else if (def && p.avatarEmoji) {
          merged[id] = {
            ...p,
            avatarEmoji: undefined,
          };
        }
      }
      localStorage.setItem(AVATAR_DICEBEAR_MIGRATION_KEY, "1");
      needsSave = true;
    }

    // Runtime safety: never point any persona at the deleted /professors/ path
    for (const [id, p] of Object.entries(merged)) {
      if (typeof p.avatarUrl === "string" && p.avatarUrl.includes("/professors/")) {
        merged[id] = {
          ...p,
          avatarUrl: DEFAULT_PERSONAS[id]?.avatarUrl || dicebear("adventurer", p.name || id),
        };
        needsSave = true;
      }
    }

    if (needsSave) {
      savePersonas(merged);
    }

    return merged;
  } catch (err) {
    console.error("Failed to load personas:", err);
    return DEFAULT_PERSONAS;
  }
}

export function savePersonas(personas: Record<string, PersonaConfig>): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(PERSONAS_STORAGE_KEY, JSON.stringify(personas));
  } catch (err) {
    console.error("Failed to save personas:", err);
  }
}

export function saveSinglePersona(persona: PersonaConfig): Record<string, PersonaConfig> {
  const all = loadPersonas();
  all[persona.id] = persona;
  savePersonas(all);
  return all;
}

export function deletePersona(personaId: string): Record<string, PersonaConfig> {
  if (DEFAULT_PERSONAS[personaId]) {
    return loadPersonas();
  }
  const all = loadPersonas();
  delete all[personaId];
  if (Object.keys(all).length === 0) {
    all.arya = DEFAULT_PERSONAS.arya;
  }
  savePersonas(all);
  return all;
}

export function resetPersonasToDefaults(): Record<string, PersonaConfig> {
  savePersonas(DEFAULT_PERSONAS);
  return DEFAULT_PERSONAS;
}

export function exportPersonasToJson(): string {
  const all = loadPersonas();
  return JSON.stringify(all, null, 2);
}

export function importPersonasFromJson(jsonStr: string): Record<string, PersonaConfig> | null {
  const map = parsePersonaMap(jsonStr);
  if (!map) {
    console.error("Invalid persona JSON import.");
    return null;
  }
  const merged = { ...loadPersonas(), ...map };
  savePersonas(merged);
  return merged;
}

/**
 * Lenient JSON parser for LLM-generated persona files.
 * Normalizes smart quotes, markdown fences, and trailing commas before parsing.
 * Accepts both persona maps and single persona objects (wrapped automatically).
 */
export function sanitizeJsonText(text: string): string {
  let t = (text || "").trim().replace(/^﻿/, "");
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) t = fence[1].trim();
  const s = t.indexOf("{");
  const e = t.lastIndexOf("}");
  if (s !== -1 && e > s) t = t.slice(s, e + 1);
  t = t.replace(/[“”„‟]/g, '"').replace(/[‘’‚]/g, "'");
  t = t.replace(/,\s*([}\]])/g, "$1");
  return t;
}

const VALID_VOICE_IDS = new Set(GEMINI_VOICES.map((v) => v.id));

function coercePersona(id: string, p: unknown): PersonaConfig | null {
  if (!p || typeof p !== "object") return null;
  const o = p as Record<string, unknown>;
  if (typeof o.id !== "string" || typeof o.name !== "string" || typeof o.baseVoice !== "string") {
    return null;
  }
  const trimmedVoice = o.baseVoice.trim();
  const isCustomVoiceId =
    trimmedVoice.startsWith("voice_") ||
    trimmedVoice.startsWith("voices/") ||
    trimmedVoice.length > 0;
  const voiceId = VALID_VOICE_IDS.has(trimmedVoice)
    ? trimmedVoice
    : isCustomVoiceId
    ? trimmedVoice
    : "Kore";
  const voiceInfo = GEMINI_VOICES.find((v) => v.id === voiceId);
  const gender = o.gender === "Male" || o.gender === "Female" ? o.gender : voiceInfo?.gender || "Female";
  const templates = Array.isArray(o.templates)
    ? o.templates
        .filter(
          (t): t is Record<string, unknown> =>
            !!t && typeof t === "object" && typeof (t as Record<string, unknown>).text === "string"
        )
        .map((t, i) => ({
          id: typeof t.id === "string" ? t.id : `template_${Date.now()}_${i}`,
          title: typeof t.title === "string" ? t.title : `Sample ${i + 1}`,
          topic: typeof t.topic === "string" ? t.topic : "General",
          text: t.text as string,
        }))
    : [];
  const avatarUrl =
    typeof o.avatarUrl === "string" && o.avatarUrl.trim() ? o.avatarUrl.trim() : undefined;
  return {
    id: o.id,
    name: o.name,
    title: typeof o.title === "string" ? o.title : "Custom Voice Narrator",
    domain: typeof o.domain === "string" ? o.domain : "General",
    gender,
    perceivedAge: typeof o.perceivedAge === "string" ? o.perceivedAge : "25",
    avatarUrl,
    avatarEmoji: typeof o.avatarEmoji === "string" ? o.avatarEmoji : "🎙️",
    baseVoice: voiceId,
    pacingNote:
      typeof o.pacingNote === "string" ? o.pacingNote : "Natural conversational pace (~145 WPM).",
    directorPrompt: typeof o.directorPrompt === "string" ? o.directorPrompt : "",
    templates:
      templates.length > 0
        ? templates
        : [
            {
              id: `template_${Date.now()}`,
              title: "Sample Script",
              topic: "General",
              text: "Welcome back! This is my first sample voiceover script.",
            },
          ],
    isBuiltIn: Boolean(DEFAULT_PERSONAS[o.id]),
  };
}

export function parsePersonaMap(jsonStr: string): Record<string, PersonaConfig> | null {
  try {
    const parsed: unknown = JSON.parse(sanitizeJsonText(jsonStr));
    if (!parsed || typeof parsed !== "object") return null;
    const map: Record<string, PersonaConfig> = {};
    const rec = parsed as Record<string, unknown>;
    if (typeof rec.baseVoice === "string" && typeof rec.id === "string") {
      // Single persona object (not wrapped in a map)
      const c = coercePersona(rec.id, rec);
      if (c) map[c.id] = c;
    } else {
      for (const [k, v] of Object.entries(rec)) {
        const c = coercePersona(k, v);
        if (c) map[c.id] = c;
      }
    }
    return Object.keys(map).length > 0 ? map : null;
  } catch (err) {
    console.error("Invalid persona JSON import:", err);
    return null;
  }
}

export interface DesignedVoiceRecord {
  voiceId: string;
  displayName: string;
  model: string;
  languageCode: string;
  prompt: string;
  sampleAudioDataUrl?: string | null;
  createdAt: number;
}

const DESIGNED_VOICES_KEY = "voicescribe.designedVoices.v1";

export function loadDesignedVoices(): DesignedVoiceRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(DESIGNED_VOICES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveDesignedVoice(record: DesignedVoiceRecord): DesignedVoiceRecord[] {
  const existing = loadDesignedVoices().filter((v) => v.voiceId !== record.voiceId);
  const next = [record, ...existing].slice(0, 30);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(DESIGNED_VOICES_KEY, JSON.stringify(next));
    } catch {
      // If localStorage quota is tight because of sampleAudioDataUrl, strip old audio clips
      const slim = next.map((v, idx) =>
        idx === 0 ? v : { ...v, sampleAudioDataUrl: null }
      );
      try {
        window.localStorage.setItem(DESIGNED_VOICES_KEY, JSON.stringify(slim));
      } catch {
        const noAudio = next.map((v) => ({ ...v, sampleAudioDataUrl: null }));
        window.localStorage.setItem(DESIGNED_VOICES_KEY, JSON.stringify(noAudio));
      }
    }
  }
  return next;
}

export function deleteDesignedVoice(voiceId: string): DesignedVoiceRecord[] {
  const next = loadDesignedVoices().filter((v) => v.voiceId !== voiceId);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(DESIGNED_VOICES_KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  }
  return next;
}
