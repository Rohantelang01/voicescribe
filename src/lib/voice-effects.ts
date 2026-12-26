export interface VoiceEffect {
  id: string;
  label: string;
  group: string;
  filters: string;
  stereo?: boolean;
}

const pitch = (factor: number) =>
  `aresample=48000,asetrate=${Math.round(factor * 48000)},aresample=48000,atempo=${(1 / factor).toFixed(5)}`;
const band = (low: number, high: number) => `highpass=f=${low},lowpass=f=${high}`;
const echo = (delays: string, decays: string) => `aecho=0.85:0.72:${delays}:${decays}`;

type EffectRecipe = [label: string, filters: string, stereo?: boolean];
const recipes: Record<string, EffectRecipe[]> = {
  "Pitch & Characters": [
    ["High", pitch(1.16)],
    ["Low", pitch(0.86)],
    ["Deep Voice", pitch(0.73) + ",bass=f=130:g=4"],
    ["Chipmunk", pitch(1.53) + ",highpass=f=200"],
    ["Elf", pitch(1.30) + ",treble=f=4500:g=3"],
    ["Tiny Creature", pitch(1.67) + ",tremolo=f=8:d=0.20"],
    ["Giant", pitch(0.64) + "," + echo("72|161", "0.24|0.13")],
    ["Monster", pitch(0.61) + ",acrusher=bits=7:mix=0.35,tremolo=f=17:d=0.32"],
    ["Ghost", pitch(0.91) + ",vibrato=f=4:d=0.36," + echo("130|330|625", "0.31|0.21|0.12")],
    ["Alien", pitch(1.22) + ",aphaser=speed=1.7:decay=0.62,vibrato=f=9:d=0.45"],
    ["Goblin", pitch(1.13) + "," + band(340, 4800) + ",asoftclip=type=tanh:threshold=0.22"],
    ["Witch", pitch(1.37) + ",vibrato=f=5.7:d=0.52," + echo("110", "0.23")],
    ["Demon", pitch(0.68) + ",tremolo=f=28:d=0.60,asoftclip=type=atan:threshold=0.35"],
    ["Helium", pitch(1.44) + ",equalizer=f=3250:t=q:w=1:g=4"],
  ],
  "Rooms & Echoes": [
    ["Small Room", echo("22|41|66", "0.18|0.12|0.08")],
    ["High Room", "treble=f=4200:g=2," + echo("35|72|112|174", "0.23|0.16|0.11|0.07")],
    ["Music Hall", echo("52|101|180|290|420", "0.27|0.22|0.15|0.12|0.08")],
    ["Cathedral", echo("93|157|279|448|686|930", "0.30|0.25|0.20|0.16|0.11|0.07")],
    ["Tunnel", band(100, 3900) + "," + echo("113|238|365", "0.31|0.23|0.14")],
    ["Cave", band(90, 2700) + "," + echo("170|390|630|970", "0.39|0.29|0.22|0.13")],
    ["Bathroom", "treble=f=3300:g=4," + echo("17|29|48|86", "0.22|0.19|0.14|0.09")],
    ["Metal Chamber", "equalizer=f=1450:t=q:w=4:g=6," + echo("13|27|43|71", "0.33|0.24|0.19|0.12")],
    ["Slapback", echo("115", "0.36")],
    ["Double Echo", echo("220|440", "0.35|0.21")],
    ["Super Echo", echo("300|600|900|1200", "0.40|0.29|0.19|0.12")],
    ["Distant Call", band(260, 3100) + "," + echo("410|790", "0.33|0.24")],
  ],
  "Devices & Vintage": [
    ["Lo-Fi", band(190, 4200) + ",acrusher=bits=10:samples=4:mix=0.34"],
    ["Lo-Fi Chipmunk", pitch(1.40) + "," + band(220, 3900) + ",acrusher=bits=9:mix=0.43"],
    ["Telephone", band(350, 3250) + ",acompressor=threshold=0.14:ratio=4"],
    ["Walkie-Talkie", band(470, 2350) + ",acrusher=bits=7:samples=5:mix=0.55"],
    ["Megaphone", band(420, 4600) + ",equalizer=f=1250:t=q:w=1.6:g=8,asoftclip=type=tanh:threshold=0.25"],
    ["AM Radio", band(280, 3300) + ",equalizer=f=920:t=q:w=1:g=5,acrusher=bits=11:mix=0.25"],
    ["Tape Deck", band(85, 6700) + ",vibrato=f=0.7:d=0.18,asoftclip=type=tanh:threshold=0.58"],
    ["Vinyl Speaker", band(155, 5600) + ",treble=f=2700:g=-4,vibrato=f=0.55:d=0.24"],
    ["Intercom", band(585, 3800) + ",acompressor=threshold=0.10:ratio=6," + echo("44", "0.18")],
    ["Arcade 8-Bit", band(90, 7000) + ",acrusher=bits=5:samples=9:mix=0.77"],
    ["Toy Speaker", band(680, 4400) + ",equalizer=f=2400:t=q:w=2:g=6,asoftclip=type=atan:threshold=0.23"],
    ["Time Machine", band(130, 5100) + ",flanger=delay=6:depth=5:speed=0.42," + echo("275|550", "0.25|0.11")],
  ],
  "Electronic & Motion": [
    ["Robot", band(170, 4900) + ",tremolo=f=42:d=0.82,acrusher=bits=10:mix=0.28"],
    ["Synth Voice", "chorus=0.7:0.65:45|60:0.28|0.22:0.55|0.31:1.8|2.1"],
    ["Electronic", "aphaser=in_gain=0.65:out_gain=0.8:delay=3:decay=0.63:speed=1.1"],
    ["Glitch", "acrusher=bits=5:samples=12:mix=0.54:lfo=1:lforate=2.2,tremolo=f=12:d=0.47"],
    ["Tremble", "vibrato=f=7:d=0.49"],
    ["Chopper", "tremolo=f=11:d=0.93"],
    ["Slow Pulse", "tremolo=f=2.4:d=0.72"],
    ["Jet Sweep", "flanger=delay=4:depth=8:speed=0.32:regen=36:width=64"],
    ["Underwater", "lowpass=f=740,vibrato=f=1.6:d=0.55," + echo("82|175", "0.22|0.13")],
    ["Dream Voice", "chorus=0.7:0.6:59|76:0.24|0.18:0.36|0.24:2.4|3.2," + echo("228", "0.15")],
    ["Hard Clip", "asoftclip=type=hard:threshold=0.18:output=1.3"],
    ["Soft Drive", "asoftclip=type=tanh:threshold=0.46:output=1.1,bass=f=135:g=2"],
  ],
  "Studio & Stereo": [
    ["Cinema Voice", "bass=f=105:g=4,equalizer=f=390:t=q:w=1.2:g=-3,treble=f=5100:g=2,acompressor=threshold=0.16:ratio=2.9"],
    ["Live Broadcast", band(75, 10500) + ",acompressor=threshold=0.12:ratio=4.5:attack=6:release=90,equalizer=f=2900:t=q:w=1:g=3"],
    ["Warm Narrator", "bass=f=145:g=3.5,equalizer=f=330:t=q:w=1:g=-2,treble=f=4600:g=-2"],
    ["Bright Dialogue", "highpass=f=110,equalizer=f=3200:t=q:w=1:g=4.5,treble=f=8000:g=2"],
    ["Dark Dialogue", "bass=f=190:g=3,lowpass=f=3900,acompressor=threshold=0.16:ratio=2.2"],
    ["Bass Boost", "bass=f=95:g=7,highpass=f=38"],
    ["Stereo Wide", "aformat=channel_layouts=stereo,haas=right_delay=8:left_delay=2:side_gain=0.68", true],
    ["Moving Stereo", "aformat=channel_layouts=stereo,apulsator=hz=0.62:amount=0.72", true],
    ["Stereo Chamber", echo("49|111|167", "0.25|0.18|0.12") + ",aformat=channel_layouts=stereo,haas=right_delay=13:left_delay=3:side_gain=0.52", true],
    ["Stereo Drift", "aformat=channel_layouts=stereo,haas=right_delay=12:left_delay=4,apulsator=hz=0.24:amount=0.48", true],
  ],
};

export const VOICE_EFFECTS: VoiceEffect[] = Object.entries(recipes).flatMap(([group, items]) =>
  items.map(([label, filters, stereo]) => ({
    id: label.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    label, group, filters, stereo,
  }))
);

export function getVoiceEffect(id: unknown) {
  return VOICE_EFFECTS.find((effect) => effect.id === id);
}

export function voiceEffectGraph(base: string, effect: VoiceEffect, intensity: number): string {
  const strength = Number.isFinite(intensity) ? Math.max(0, Math.min(100, intensity)) / 100 : 1;
  if (strength === 0) return base;
  const layout = `aformat=channel_layouts=${effect.stereo ? "stereo" : "mono"}`;
  const limiter = "alimiter=limit=0.95:level=false:latency=1";
  if (strength === 1) return `${base},${layout},${effect.filters},${limiter}`;
  return `${base},${layout},asplit[dry][wet];[wet]${effect.filters},${layout}[effect];[dry][effect]amix=inputs=2:weights='${1 - strength} ${strength}':normalize=0,${limiter}`;
}
