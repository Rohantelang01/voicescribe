import type { PersonaConfig } from "@/lib/personas";

export type PersonaSection = "profile" | "voice" | "ai" | "design";

export interface AvatarChoice {
  url: string;
  style: string;
  seed: string;
}

export interface BuilderChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  persona?: PersonaConfig | null;
  actionType?: "create" | "update" | null;
  suggestions?: string[];
  toolsUsed?: string[];
  avatarOptions?: AvatarChoice[];
}

export const AVATAR_STYLES = [
  { id: "adventurer", name: "Adventurer" },
  { id: "bottts", name: "Robots" },
  { id: "lorelei", name: "Vector Art" },
  { id: "fun-emoji", name: "Emojis" },
  { id: "avataaars", name: "Illustrated" },
  { id: "pixel-art", name: "Pixel Art" },
] as const;

export const CHAT_STARTERS = [
  "Compare all characters",
  "Best voice for fast Shorts",
  "Create a calm narrator",
];

export const INPUT_AUTOCOMPLETE_HINTS = [
  "Compare all saved characters and voices",
  "Suggest the best female voice for documentaries",
  "Suggest the best male voice for tech Shorts",
  "Make the current character faster and more energetic",
  "Switch the current character to a deeper voice",
  "Female, early 20s, warm and energetic",
  "Male, mid 30s, authoritative tone",
  "Give the current character a robot avatar",
  "Create a calm bedtime storyteller",
  "Build the character now",
];

export const getShortTone = (tone: string) => tone.split("—")[0]?.trim() || tone;

export const makeRandomSeeds = () =>
  Array.from({ length: 10 }, () => Math.random().toString(36).substring(2, 9));
