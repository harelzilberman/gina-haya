import { pickVariant, type ResolvedAmbience, type ResolvedStepSound } from '@gina-haya/shared';

// ── Manual soundscape: one music bed + one nature layer per step ─────────────
//
// Web Audio, gapless: every sound is a looping AudioBufferSourceNode. Nothing
// is fetched or played before unlock(), which must run inside a tap handler
// (iOS Safari only lets an AudioContext start there). Step changes crossfade
// the layer over CROSSFADE_S; each start picks a random version, never the same
// one twice in a row for that base name. Only the next step's layer is
// preloaded. Muting, a hidden tab and dispose() stop or suspend everything.

const CROSSFADE_S = 1.5;
const MUSIC_FADE_IN_S = 2.5;
const DUCK_LEVEL = 0.5;
const DUCK_S = 0.6;

type Ctx = AudioContext;
interface Voice { src: AudioBufferSourceNode; gain: GainNode }

function createContext(): Ctx | null {
  try {
    const C = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    return C ? new C() : null;
  } catch {
    return null;
  }
}

export class Soundscape {
  private ctx: Ctx | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private buffers = new Map<string, Promise<AudioBuffer | null>>();
  /** base name (or music) → index of the version that played last. */
  private lastVariant = new Map<string, number>();
  /** base name → version already chosen (and preloaded) for its next start. */
  private nextVariant = new Map<string, number>();
  private music: Voice | null = null;
  private layer: Voice | null = null;
  private ambience: ResolvedAmbience | undefined;
  private musicUrl: string | null = null;
  private step: ResolvedStepSound | undefined;
  /** Bumped on every layer change, so a late decode never starts a stale layer. */
  private layerToken = 0;
  private unlocked = false;
  private muted = false;
  private hidden = false;
  private ducked = false;
  private disposed = false;

  constructor(ambience: ResolvedAmbience | undefined, muted: boolean) {
    this.ambience = ambience;
    this.muted = muted;
    // One music version per manual session
    const urls = ambience?.musicUrls ?? [];
    this.musicUrl = urls.length ? urls[pickVariant(urls.length, undefined)] : null;
  }

  get isUnlocked() { return this.unlocked; }

  /** Call from inside a tap / key handler. Safe to call again. */
  unlock() {
    if (this.disposed) return;
    if (!this.ctx) {
      this.ctx = createContext();
      if (!this.ctx) return;
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = this.ducked ? DUCK_LEVEL : 1;
      this.musicBus.connect(this.master);
    }
    // iOS: resume (and touch the output) synchronously within the gesture
    if (this.ctx.state !== 'running' && !this.hidden && !this.muted) void this.ctx.resume().catch(() => {});
    try {
      const b = this.ctx.createBuffer(1, 1, 22050);
      const s = this.ctx.createBufferSource();
      s.buffer = b;
      s.connect(this.ctx.destination);
      s.start(0);
    } catch { /* ignore */ }
    if (this.unlocked) return;
    this.unlocked = true;
    if (!this.muted) {
      this.startMusic();
      this.startLayer(false);
    }
  }

  /** The step that is now showing: crossfade its layer in and play its one-shot. */
  setStep(sound: ResolvedStepSound | undefined) {
    this.step = sound;
    if (!this.active()) return;
    this.startLayer(true);
  }

  /** Decode the next step's layer ahead of time (one version, the one it will play). */
  preload(sound: ResolvedStepSound | undefined) {
    if (!this.active() || !sound?.layer || !sound.layerUrls.length) return;
    const i = this.chooseNext(sound.layer, sound.layerUrls.length);
    void this.load(sound.layerUrls[i]);
  }

  setMuted(muted: boolean) {
    if (this.muted === muted) return;
    this.muted = muted;
    if (!this.ctx || !this.unlocked) return;
    if (muted) {
      this.fadeOut(this.music, 0.3);
      this.fadeOut(this.layer, 0.3);
      this.music = null;
      this.layer = null;
      this.layerToken++;
      window.setTimeout(() => { if (this.muted && this.ctx?.state === 'running') void this.ctx.suspend().catch(() => {}); }, 400);
    } else {
      if (!this.hidden) void this.ctx.resume().catch(() => {});
      this.startMusic();
      this.startLayer(false);
    }
  }

  /** Lower the music (e.g. while a stirring timer's direction chimes may sound). */
  setDucked(ducked: boolean) {
    this.ducked = ducked;
    if (!this.ctx || !this.musicBus) return;
    const t = this.ctx.currentTime;
    const g = this.musicBus.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(ducked ? DUCK_LEVEL : 1, t + DUCK_S);
  }

  /** Page hidden: suspend; visible again: resume (if sound is on). */
  setHidden(hidden: boolean) {
    this.hidden = hidden;
    if (!this.ctx || !this.unlocked) return;
    if (hidden) void this.ctx.suspend().catch(() => {});
    else if (!this.muted) void this.ctx.resume().catch(() => {});
  }

  dispose() {
    this.disposed = true;
    this.layerToken++;
    for (const v of [this.music, this.layer]) {
      try { v?.src.stop(); } catch { /* already stopped */ }
    }
    this.music = null;
    this.layer = null;
    this.buffers.clear();
    const ctx = this.ctx;
    this.ctx = null;
    if (ctx) void ctx.close().catch(() => {});
  }

  // ── internals ──────────────────────────────────────────────────────────────

  private active() {
    return !this.disposed && this.unlocked && !this.muted && !!this.ctx;
  }

  private chooseNext(key: string, count: number): number {
    const chosen = this.nextVariant.get(key);
    if (chosen !== undefined && chosen < count) return chosen;
    const i = pickVariant(count, this.lastVariant.get(key));
    this.nextVariant.set(key, i);
    return i;
  }

  private load(url: string): Promise<AudioBuffer | null> {
    const ctx = this.ctx;
    if (!ctx) return Promise.resolve(null);
    let p = this.buffers.get(url);
    if (!p) {
      p = fetch(url)
        .then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`HTTP ${r.status}`))))
        // The callback form also works in older Safari
        .then(ab => new Promise<AudioBuffer>((res, rej) => ctx.decodeAudioData(ab, res, rej)))
        .catch(() => { this.buffers.delete(url); return null; });
      this.buffers.set(url, p);
    }
    return p;
  }

  private play(buffer: AudioBuffer, bus: AudioNode, volume: number, fadeIn: number, loop: boolean): Voice | null {
    const ctx = this.ctx;
    if (!ctx) return null;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = loop;
    const gain = ctx.createGain();
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + fadeIn);
    src.connect(gain).connect(bus);
    src.start(t);
    return { src, gain };
  }

  private fadeOut(v: Voice | null, seconds: number) {
    const ctx = this.ctx;
    if (!v || !ctx) return;
    const t = ctx.currentTime;
    const g = v.gain.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0, t + seconds);
    try { v.src.stop(t + seconds + 0.05); } catch { /* already stopped */ }
  }

  private startMusic() {
    if (!this.active() || this.music || !this.musicUrl || !this.musicBus) return;
    const url = this.musicUrl;
    const volume = this.ambience?.volume ?? 0;
    void this.load(url).then(buf => {
      if (!buf || !this.active() || this.music || !this.musicBus) return;
      this.music = this.play(buf, this.musicBus, volume, MUSIC_FADE_IN_S, true);
    });
  }

  /** Starts the current step's layer (a fresh version), crossfading the old one out. */
  private startLayer(withOneShot: boolean) {
    if (!this.active() || !this.master) return;
    const sound = this.step;
    const token = ++this.layerToken;
    if (withOneShot && sound?.oneShotUrl) {
      const url = sound.oneShotUrl;
      void this.load(url).then(buf => {
        if (buf && this.active() && this.master) this.play(buf, this.master, 1, 0.01, false);
      });
    }
    const urls = sound?.layer ? sound.layerUrls : [];
    if (!sound?.layer || !urls.length) {
      this.fadeOut(this.layer, CROSSFADE_S);
      this.layer = null;
      return;
    }
    const key = sound.layer;
    const i = this.chooseNext(key, urls.length);
    this.nextVariant.delete(key);
    this.lastVariant.set(key, i);
    void this.load(urls[i]).then(buf => {
      if (!buf || token !== this.layerToken || !this.active() || !this.master) return;
      const old = this.layer;
      this.layer = this.play(buf, this.master, sound.volume, CROSSFADE_S, true);
      this.fadeOut(old, CROSSFADE_S);
    });
  }
}
