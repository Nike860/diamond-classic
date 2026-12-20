import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AUDIO_PREFS_STORAGE_KEY,
  DEFAULT_MUSIC_TRACK_ID,
  GAME_DAY_AUTO_SPEEDS,
  GAME_DAY_SPEED_STORAGE_KEY,
  GAME_MUSIC_PLAYLIST,
  GameDayAutoSpeed,
  GameMusicTrack,
  getConfig,
} from '../constants';
import {gameAudio} from './helper';

export type RepeatMode = 'ALL' | 'ONE';
type TrackTransitionReason = 'manual' | 'auto';

export interface AudioPreferences {
  currentTrackId: string;
  musicMuted: boolean;
  musicVolume: number; // 0..1
  sfxMuted: boolean;
  sfxVolume: number; // 0..1
  shuffle: boolean;
  repeatMode: RepeatMode;
}

export interface MusicPlaylistController {
  tracks: readonly GameMusicTrack[];
  currentTrack: GameMusicTrack;
  currentTrackIndex: number;
  isPlaying: boolean;
  musicMuted: boolean;
  musicVolume: number;
  sfxMuted: boolean;
  sfxVolume: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  audioErrorTrackId: string | null;
  onTogglePlayPause: () => void;
  onNextTrack: () => void;
  onPrevTrack: () => void;
  onSelectTrack: (trackId: string) => void;
  onToggleShuffle: () => void;
  onToggleRepeatMode: () => void;
  onSetMusicVolume: (volume: number) => void;
  onToggleMusicMute: () => void;
  onSetSfxVolume: (volume: number) => void;
  onToggleSfxMute: () => void;
}

interface WindowWithWebkitAudio extends Window {
  webkitAudioContext?: typeof AudioContext;
}

interface TrimmedBoundaries {
  readonly startSample: number;
  readonly endSample: number;
}

interface CachedTrackAudio {
  readonly url: string;
  readonly sampleRate: number;
  readonly trimmedBuffer: AudioBuffer;
  readonly seamlessLoopBuffer: AudioBuffer;
  readonly loopStartSec: number;
  readonly loopEndSec: number;
  readonly trimmedDurationSec: number;
}

interface ActiveWebVoice {
  readonly id: number;
  readonly trackId: string;
  readonly url: string;
  readonly mode: RepeatMode;
  readonly source: AudioBufferSourceNode;
  readonly gain: GainNode;
  readonly startedAtCtxTime: number;
  readonly startOffsetSec: number;
  readonly loopStartSec: number;
  readonly loopEndSec: number;
  readonly durationSec: number;
  fadingOut: boolean;
  stopTimer: ReturnType<typeof setTimeout> | null;
}

// ============================================================================
// SEAMLESS WEB AUDIO TUNING CONSTANTS
// ============================================================================

const SILENCE_THRESHOLD_AMPLITUDE = 0.0025; // ~ -52 dBFS MP3 padding threshold
const MAX_EDGE_TRIM_SEC = 0.45; // Cap leading/trailing trim so musical intros/outros stay intact
const SAFETY_MARGIN_SEC = 0.002; // 2ms pre/post roll safety margin
const EDGE_DECLICK_SEC = 0.004; // 4ms micro edge ramp on Repeat-All trimmed buffer
const LOOP_CROSSFADE_SEC = 0.75; // 750ms equal-power overlap baked into seamless loop buffer
const AUTO_NEXT_CROSSFADE_SEC = 0.6; // 600ms equal-power crossfade between tracks
const MANUAL_SWITCH_CROSSFADE_SEC = 0.12; // 120ms crisp equal-power crossfade on Prev/Next/Select
const MODE_SWITCH_CROSSFADE_SEC = 0.08; // 80ms crossfade when toggling Repeat One <-> All live
const PAUSE_FADE_SEC = 0.03; // 30ms click-free fade on Play/Pause
const MASTER_GAIN_TIME_CONSTANT_SEC = 0.015; // 15ms de-zippering time constant
const PRELOAD_LEAD_SEC = 4.5; // Pre-decode next track ahead of end-of-track crossfade
const MIN_SAMPLES = 128;
const EQUAL_POWER_RAMP_STEPS = 8;
const HALF_PI = Math.PI / 2;

const UNLOCK_EVENTS = [
  'pointerdown',
  'keydown',
  'touchstart',
  'touchend',
  'click',
] as const;

// ============================================================================
// PREFERENCES & PLAYLIST HELPERS
// ============================================================================

function clampUnit(value: unknown, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(1, num));
}

function getDefaultTrackId(): string {
  const explicit = GAME_MUSIC_PLAYLIST.find(
    (track) => track.id === DEFAULT_MUSIC_TRACK_ID,
  );
  return explicit ? explicit.id : GAME_MUSIC_PLAYLIST[0].id;
}

function isValidTrackId(id: unknown): id is string {
  return (
    typeof id === 'string' &&
    GAME_MUSIC_PLAYLIST.some((track) => track.id === id)
  );
}

function pickNextPlaylistTrackId(fromId: string, useShuffle: boolean): string {
  const len = GAME_MUSIC_PLAYLIST.length;
  if (len <= 1) return getDefaultTrackId();
  if (useShuffle) {
    const candidates = GAME_MUSIC_PLAYLIST.filter((t) => t.id !== fromId);
    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    return picked ? picked.id : getDefaultTrackId();
  }
  const idx = GAME_MUSIC_PLAYLIST.findIndex((t) => t.id === fromId);
  const nextIdx = ((idx >= 0 ? idx : 0) + 1) % len;
  return GAME_MUSIC_PLAYLIST[nextIdx].id;
}

export function loadPersistedGameDaySpeed(): GameDayAutoSpeed {
  if (typeof window === 'undefined') return 1;
  try {
    const raw = window.localStorage.getItem(GAME_DAY_SPEED_STORAGE_KEY);
    if (!raw) return 1;
    const parsed = Number(raw);
    const match = GAME_DAY_AUTO_SPEEDS.find((s) => s.value === parsed);
    return match ? match.value : 1;
  } catch {
    return 1;
  }
}

export function savePersistedGameDaySpeed(speed: GameDayAutoSpeed): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GAME_DAY_SPEED_STORAGE_KEY, String(speed));
  } catch {
    // Ignore storage quota/privacy mode errors cleanly
  }
}

export function saveAudioPreferences(prefs: AudioPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AUDIO_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage write errors cleanly
  }
}

export function loadAudioPreferences(): AudioPreferences {
  const defaultMusicVol = clampUnit(getConfig('defaultMusicVolume'), 0.3);
  const defaultSfxVol = clampUnit(getConfig('defaultSfxVolume'), 0.55);
  const defaultTrackId = getDefaultTrackId();
  const defaults: AudioPreferences = {
    currentTrackId: defaultTrackId,
    musicMuted: true,
    musicVolume: defaultMusicVol,
    sfxMuted: gameAudio.getMuteState(),
    sfxVolume: defaultSfxVol,
    shuffle: false,
    repeatMode: 'ALL',
  };

  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(AUDIO_PREFS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<AudioPreferences> | null;
    if (!parsed || typeof parsed !== 'object') return defaults;

    const validTrackId = isValidTrackId(parsed.currentTrackId)
      ? parsed.currentTrackId
      : null;
    const hydrated: AudioPreferences = {
      currentTrackId: validTrackId ?? defaultTrackId,
      musicMuted:
        typeof parsed.musicMuted === 'boolean'
          ? parsed.musicMuted
          : defaults.musicMuted,
      musicVolume: clampUnit(parsed.musicVolume, defaults.musicVolume),
      sfxMuted:
        typeof parsed.sfxMuted === 'boolean'
          ? parsed.sfxMuted
          : defaults.sfxMuted,
      sfxVolume: clampUnit(parsed.sfxVolume, defaults.sfxVolume),
      shuffle:
        typeof parsed.shuffle === 'boolean' ? parsed.shuffle : defaults.shuffle,
      repeatMode:
        parsed.repeatMode === 'ONE' || parsed.repeatMode === 'ALL'
          ? parsed.repeatMode
          : defaults.repeatMode,
    };

    // Immediately persist migrated track ID when a stale/removed ID was stored
    if (validTrackId === null) {
      saveAudioPreferences(hydrated);
    }

    return hydrated;
  } catch {
    return defaults;
  }
}

// ============================================================================
// MP3 SILENCE TRIMMING & PRE-BAKED SEAMLESS LOOP BUFFER SYNTHESIS
// ============================================================================

function scanBoundedAudioBoundaries(buffer: AudioBuffer): TrimmedBoundaries {
  const sampleRate = buffer.sampleRate;
  const numChannels = buffer.numberOfChannels;
  const totalSamples = buffer.length;
  if (totalSamples <= MIN_SAMPLES) {
    return {startSample: 0, endSample: totalSamples};
  }

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  const marginSamples = Math.floor(sampleRate * SAFETY_MARGIN_SEC);
  const maxEdgeSamples = Math.min(
    Math.floor(totalSamples * 0.25),
    Math.floor(sampleRate * MAX_EDGE_TRIM_SEC),
  );

  // 1. Scan leading MP3 encoder priming silence (bounded strictly to <= MAX_EDGE_TRIM_SEC)
  let startSample = maxEdgeSamples;
  for (let i = 0; i < maxEdgeSamples; i++) {
    let peak = 0;
    for (let c = 0; c < numChannels; c++) {
      const amp = Math.abs(channels[c][i]);
      if (amp > peak) peak = amp;
    }
    if (peak > SILENCE_THRESHOLD_AMPLITUDE) {
      let target = Math.max(0, i - marginSamples);
      const minSnap = Math.max(0, target - 256);
      while (target > minSnap) {
        if (channels[0][target] >= 0 && channels[0][target - 1] < 0) {
          break;
        }
        target--;
      }
      startSample = target;
      break;
    }
  }

  // 2. Scan trailing MP3 padding silence (bounded strictly to <= MAX_EDGE_TRIM_SEC)
  const minEndScan = Math.max(
    startSample + MIN_SAMPLES,
    totalSamples - maxEdgeSamples,
  );
  let endSample = minEndScan;
  for (let i = totalSamples - 1; i >= minEndScan; i--) {
    let peak = 0;
    for (let c = 0; c < numChannels; c++) {
      const amp = Math.abs(channels[c][i]);
      if (amp > peak) peak = amp;
    }
    if (peak > SILENCE_THRESHOLD_AMPLITUDE) {
      let target = Math.min(totalSamples, i + 1 + marginSamples);
      const maxSnap = Math.min(totalSamples, target + 256);
      while (target < maxSnap && target > 0) {
        if (channels[0][target] >= 0 && channels[0][target - 1] < 0) {
          break;
        }
        target++;
      }
      endSample = target;
      break;
    }
  }

  if (endSample - startSample < MIN_SAMPLES) {
    return {startSample: 0, endSample: totalSamples};
  }
  return {startSample, endSample};
}

/**
 * Pre-bakes both:
 * 1. `trimmedBuffer`: MP3 priming/padding-trimmed buffer for gapless Repeat All / Shuffle playback.
 * 2. `seamlessLoopBuffer`: sample-accurate pre-crossfaded loop buffer where the trailing `~0.75s`
 *    is equal-power (sin/cos) blended into the opening `~0.75s`. Playing with `source.loop = true`,
 *    `loopStart = overlapSec`, and `loopEnd = trimmedDurationSec` guarantees zero audible seams,
 *    zero timer jitter, and full musical attack from t = 0.
 */
export function createSeamlessLoopBuffer(
  ctx: BaseAudioContext,
  url: string,
  rawBuffer: AudioBuffer,
  overlapDurationSec = LOOP_CROSSFADE_SEC,
): CachedTrackAudio {
  const sampleRate = rawBuffer.sampleRate;
  const numChannels = rawBuffer.numberOfChannels;
  const {startSample, endSample} = scanBoundedAudioBoundaries(rawBuffer);
  const trimmedLength = Math.max(MIN_SAMPLES, endSample - startSample);

  // 1. Build clean trimmed buffer for Repeat All / Shuffle transitions
  const trimmedBuffer = ctx.createBuffer(
    numChannels,
    trimmedLength,
    sampleRate,
  );
  const edgeFadeSamples = Math.min(
    Math.floor(sampleRate * EDGE_DECLICK_SEC),
    Math.floor(trimmedLength * 0.05),
  );
  for (let c = 0; c < numChannels; c++) {
    const src = rawBuffer.getChannelData(c);
    const dst = trimmedBuffer.getChannelData(c);
    dst.set(src.subarray(startSample, startSample + trimmedLength), 0);
    if (edgeFadeSamples > 1) {
      for (let i = 0; i < edgeFadeSamples; i++) {
        const w = i / edgeFadeSamples;
        dst[i] *= w;
        dst[trimmedLength - 1 - i] *= w;
      }
    }
  }

  // 2. Build pre-baked equal-power seamless loop buffer for Repeat One
  const maxOverlap = Math.floor(trimmedLength * 0.25);
  const targetOverlap = Math.floor(overlapDurationSec * sampleRate);
  const overlapSamples = Math.min(targetOverlap, maxOverlap);

  if (overlapSamples < MIN_SAMPLES) {
    return {
      url,
      sampleRate,
      trimmedBuffer,
      seamlessLoopBuffer: trimmedBuffer,
      loopStartSec: 0,
      loopEndSec: trimmedBuffer.duration,
      trimmedDurationSec: trimmedBuffer.duration,
    };
  }

  const seamlessLoopBuffer = ctx.createBuffer(
    numChannels,
    trimmedLength,
    sampleRate,
  );
  const fadeInWeights = new Float32Array(overlapSamples);
  const fadeOutWeights = new Float32Array(overlapSamples);
  for (let i = 0; i < overlapSamples; i++) {
    const progress = i / overlapSamples;
    fadeInWeights[i] = Math.sin(progress * HALF_PI);
    fadeOutWeights[i] = Math.cos(progress * HALF_PI);
  }

  const bodyLength = trimmedLength - overlapSamples;
  const tailStart = startSample + bodyLength;

  for (let c = 0; c < numChannels; c++) {
    const src = rawBuffer.getChannelData(c);
    const dst = seamlessLoopBuffer.getChannelData(c);

    // Clean intro & main body: preserves initial transient at t = 0
    dst.set(src.subarray(startSample, startSample + bodyLength), 0);

    // Equal-power crossfade tail -> head at [bodyLength .. trimmedLength)
    for (let i = 0; i < overlapSamples; i++) {
      const headSample = src[startSample + i];
      const tailSample = src[tailStart + i];
      const mixed =
        headSample * fadeInWeights[i] + tailSample * fadeOutWeights[i];
      dst[bodyLength + i] = Math.max(-1, Math.min(1, mixed));
    }
  }

  return {
    url,
    sampleRate,
    trimmedBuffer,
    seamlessLoopBuffer,
    loopStartSec: overlapSamples / sampleRate,
    loopEndSec: seamlessLoopBuffer.duration,
    trimmedDurationSec: trimmedBuffer.duration,
  };
}

// ============================================================================
// EQUAL-POWER GAIN AUTOMATION & CONTEXT HELPERS
// ============================================================================

function scheduleEqualPowerFadeIn(
  gainParam: AudioParam,
  now: number,
  durSec: number,
): void {
  const safeNow = Math.max(0, Number.isFinite(now) ? now : 0);
  gainParam.cancelScheduledValues(safeNow);
  if (!Number.isFinite(durSec) || durSec <= 0.005) {
    gainParam.setValueAtTime(1, safeNow);
    return;
  }
  gainParam.setValueAtTime(0, safeNow);
  for (let step = 1; step <= EQUAL_POWER_RAMP_STEPS; step++) {
    const p = step / EQUAL_POWER_RAMP_STEPS;
    gainParam.linearRampToValueAtTime(
      Math.sin(p * HALF_PI),
      safeNow + durSec * p,
    );
  }
}

function scheduleEqualPowerFadeOut(
  gainParam: AudioParam,
  now: number,
  durSec: number,
): void {
  const safeNow = Math.max(0, Number.isFinite(now) ? now : 0);
  const currentVal = Number.isFinite(gainParam.value)
    ? Math.max(0, Math.min(1, gainParam.value))
    : 1;
  gainParam.cancelScheduledValues(safeNow);
  gainParam.setValueAtTime(currentVal, safeNow);
  if (!Number.isFinite(durSec) || durSec <= 0.005 || currentVal <= 0.0001) {
    gainParam.setValueAtTime(0, safeNow);
    return;
  }
  for (let step = 1; step <= EQUAL_POWER_RAMP_STEPS; step++) {
    const p = step / EQUAL_POWER_RAMP_STEPS;
    gainParam.linearRampToValueAtTime(
      currentVal * Math.cos(p * HALF_PI),
      safeNow + durSec * p,
    );
  }
}

function kickstartSilentAudio(ctx: AudioContext): void {
  try {
    const buf = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start(0);
  } catch {
    // Ignore iOS silent kickstart errors
  }
}

function isDocumentHidden(): boolean {
  return typeof document !== 'undefined' && document.hidden;
}

function computeVoiceOffsetSec(
  voice: ActiveWebVoice,
  nowCtxTime: number,
): number {
  const elapsed = Math.max(0, nowCtxTime - voice.startedAtCtxTime);
  const rawPos = voice.startOffsetSec + elapsed;
  if (voice.mode === 'ONE' && voice.loopEndSec > voice.loopStartSec + 0.05) {
    if (rawPos < voice.loopEndSec) return Math.max(0, rawPos);
    const loopLen = voice.loopEndSec - voice.loopStartSec;
    return voice.loopStartSec + ((rawPos - voice.loopStartSec) % loopLen);
  }
  return Math.max(0, Math.min(Math.max(0, voice.durationSec - 0.05), rawPos));
}

// ============================================================================
// MAIN PLAYLIST CONTROLLER HOOK
// ============================================================================

/**
 * Unified playlist + audio preferences manager for Diamond Ledger.
 * Synchronizes the Seamless Web Audio music engine (with Dual-Deck HTML5 fallback),
 * Web Audio SFX volume/mute (`gameAudio`), and safe `localStorage` persistence.
 */
export function useMusicPlaylistController(): {
  controller: MusicPlaylistController;
  audioElement: React.ReactElement | null;
} {
  const [prefs, setPrefs] = useState<AudioPreferences>(() =>
    loadAudioPreferences(),
  );
  const [audioErrorTrackId, setAudioErrorTrackId] = useState<string | null>(
    null,
  );
  const [platformMuted, setPlatformMuted] = useState(false);

  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const trackHistoryRef = useRef<string[]>([]);
  const transitionReasonRef = useRef<TrackTransitionReason>('manual');

  const [queuedNextTrackId, setQueuedNextTrackId] = useState<string>(() =>
    pickNextPlaylistTrackId(prefs.currentTrackId, prefs.shuffle),
  );
  const queuedNextTrackIdRef = useRef(queuedNextTrackId);
  queuedNextTrackIdRef.current = queuedNextTrackId;

  const lastNonZeroMusicVolRef = useRef(
    prefs.musicVolume > 0
      ? prefs.musicVolume
      : clampUnit(getConfig('defaultMusicVolume'), 0.3),
  );
  const lastNonZeroSfxVolRef = useRef(
    prefs.sfxVolume > 0
      ? prefs.sfxVolume
      : clampUnit(getConfig('defaultSfxVolume'), 0.55),
  );

  // Keep upcoming track pre-selected so preload & shuffle crossfade hit the exact cached buffer
  useEffect(() => {
    const nextId = pickNextPlaylistTrackId(prefs.currentTrackId, prefs.shuffle);
    setQueuedNextTrackId(nextId);
  }, [prefs.currentTrackId, prefs.shuffle]);

  // Persist preferences safely whenever they change
  useEffect(() => {
    saveAudioPreferences(prefs);
  }, [prefs]);

  // Synchronize Web Audio SFX master gain & mute state with `gameAudio`
  useEffect(() => {
    gameAudio.setVolume(prefs.sfxVolume);
  }, [prefs.sfxVolume]);

  useEffect(() => {
    if (gameAudio.getMuteState() !== prefs.sfxMuted) {
      gameAudio.setMuted(prefs.sfxMuted);
    }
  }, [prefs.sfxMuted]);

  // Listen for Playground host mute events
  useEffect(() => {
    const handlePlatformMute = (e: Event) => {
      const customEvent = e as CustomEvent<{muted?: boolean}>;
      if (typeof customEvent.detail?.muted === 'boolean') {
        setPlatformMuted(customEvent.detail.muted);
      }
    };
    window.addEventListener('playground-mute', handlePlatformMute);
    return () => {
      window.removeEventListener('playground-mute', handlePlatformMute);
    };
  }, []);

  const currentTrackIndex = useMemo(() => {
    const idx = GAME_MUSIC_PLAYLIST.findIndex(
      (t) => t.id === prefs.currentTrackId,
    );
    return idx >= 0 ? idx : 0;
  }, [prefs.currentTrackId]);

  const currentTrack = GAME_MUSIC_PLAYLIST[currentTrackIndex];
  const upcomingTrack = useMemo(() => {
    return (
      GAME_MUSIC_PLAYLIST.find((t) => t.id === queuedNextTrackId) ??
      GAME_MUSIC_PLAYLIST[(currentTrackIndex + 1) % GAME_MUSIC_PLAYLIST.length]
    );
  }, [queuedNextTrackId, currentTrackIndex]);

  const isPlaying = !prefs.musicMuted && prefs.musicVolume > 0;

  const onTogglePlayPause = useCallback(() => {
    gameAudio.playCrispClick();
    setAudioErrorTrackId(null);
    setPrefs((prev) => {
      const currentlyPlaying = !prev.musicMuted && prev.musicVolume > 0;
      if (currentlyPlaying) {
        return {...prev, musicMuted: true};
      }
      const restoredVol =
        prev.musicVolume > 0
          ? prev.musicVolume
          : lastNonZeroMusicVolRef.current;
      return {
        ...prev,
        musicMuted: false,
        musicVolume: restoredVol,
      };
    });
  }, []);

  const onNextTrack = useCallback(() => {
    gameAudio.playCrispClick();
    setAudioErrorTrackId(null);
    transitionReasonRef.current = 'manual';
    setPrefs((prev) => {
      trackHistoryRef.current = [
        ...trackHistoryRef.current.slice(-19),
        prev.currentTrackId,
      ];
      const queued = queuedNextTrackIdRef.current;
      const nextId =
        isValidTrackId(queued) && queued !== prev.currentTrackId
          ? queued
          : pickNextPlaylistTrackId(prev.currentTrackId, prev.shuffle);
      return {...prev, currentTrackId: nextId};
    });
  }, []);

  const onPrevTrack = useCallback(() => {
    gameAudio.playCrispClick();
    setAudioErrorTrackId(null);
    transitionReasonRef.current = 'manual';
    setPrefs((prev) => {
      if (prev.shuffle && trackHistoryRef.current.length > 0) {
        while (trackHistoryRef.current.length > 0) {
          const prevId = trackHistoryRef.current.pop();
          if (
            prevId &&
            isValidTrackId(prevId) &&
            prevId !== prev.currentTrackId
          ) {
            return {...prev, currentTrackId: prevId};
          }
        }
      }
      const len = GAME_MUSIC_PLAYLIST.length;
      const idx = GAME_MUSIC_PLAYLIST.findIndex(
        (t) => t.id === prev.currentTrackId,
      );
      const prevIdx = ((idx >= 0 ? idx : 0) - 1 + len) % len;
      return {...prev, currentTrackId: GAME_MUSIC_PLAYLIST[prevIdx].id};
    });
  }, []);

  const onSelectTrack = useCallback((trackId: string) => {
    if (!isValidTrackId(trackId)) return;
    gameAudio.playCrispClick();
    setAudioErrorTrackId(null);
    transitionReasonRef.current = 'manual';
    setPrefs((prev) => {
      if (prev.currentTrackId !== trackId) {
        trackHistoryRef.current = [
          ...trackHistoryRef.current.slice(-19),
          prev.currentTrackId,
        ];
      }
      const nextVol =
        !prev.musicMuted && prev.musicVolume === 0
          ? lastNonZeroMusicVolRef.current
          : prev.musicVolume;
      return {
        ...prev,
        currentTrackId: trackId,
        musicVolume: nextVol,
      };
    });
  }, []);

  const onToggleShuffle = useCallback(() => {
    gameAudio.playCrispClick();
    setPrefs((prev) => ({...prev, shuffle: !prev.shuffle}));
  }, []);

  const onToggleRepeatMode = useCallback(() => {
    gameAudio.playCrispClick();
    setPrefs((prev) => ({
      ...prev,
      repeatMode: prev.repeatMode === 'ALL' ? 'ONE' : 'ALL',
    }));
  }, []);

  const onSetMusicVolume = useCallback((volume: number) => {
    const nextVol = clampUnit(volume, 0.3);
    if (nextVol > 0) {
      lastNonZeroMusicVolRef.current = nextVol;
    }
    setAudioErrorTrackId(null);
    setPrefs((prev) => ({
      ...prev,
      musicVolume: nextVol,
      musicMuted: nextVol <= 0,
    }));
  }, []);

  const onToggleMusicMute = useCallback(() => {
    onTogglePlayPause();
  }, [onTogglePlayPause]);

  const onSetSfxVolume = useCallback((volume: number) => {
    const nextVol = clampUnit(volume, 0.55);
    if (nextVol > 0) {
      lastNonZeroSfxVolRef.current = nextVol;
    }
    gameAudio.setVolume(nextVol);
    setPrefs((prev) => {
      const nextMuted = nextVol <= 0;
      if (gameAudio.getMuteState() !== nextMuted) {
        gameAudio.setMuted(nextMuted);
      }
      return {
        ...prev,
        sfxVolume: nextVol,
        sfxMuted: nextMuted,
      };
    });
  }, []);

  const onToggleSfxMute = useCallback(() => {
    setPrefs((prev) => {
      const currentlyOn = !prev.sfxMuted && prev.sfxVolume > 0;
      if (currentlyOn) {
        gameAudio.setMuted(true);
        return {...prev, sfxMuted: true};
      }
      const restoredVol =
        prev.sfxVolume > 0 ? prev.sfxVolume : lastNonZeroSfxVolRef.current;
      gameAudio.setVolume(restoredVol);
      gameAudio.setMuted(false);
      gameAudio.playCrispClick();
      return {
        ...prev,
        sfxMuted: false,
        sfxVolume: restoredVol,
      };
    });
  }, []);

  const handleAutoAdvance = useCallback(() => {
    const cur = prefsRef.current;
    if (cur.repeatMode === 'ONE') return;
    transitionReasonRef.current = 'auto';
    setPrefs((prev) => {
      if (prev.repeatMode === 'ONE') return prev;
      trackHistoryRef.current = [
        ...trackHistoryRef.current.slice(-19),
        prev.currentTrackId,
      ];
      const queued = queuedNextTrackIdRef.current;
      const nextId =
        isValidTrackId(queued) && queued !== prev.currentTrackId
          ? queued
          : pickNextPlaylistTrackId(prev.currentTrackId, prev.shuffle);
      return {...prev, currentTrackId: nextId};
    });
  }, []);

  const handleTrackError = useCallback((failedTrackId: string) => {
    setAudioErrorTrackId(failedTrackId);
  }, []);

  const controller: MusicPlaylistController = useMemo(
    () => ({
      tracks: GAME_MUSIC_PLAYLIST,
      currentTrack,
      currentTrackIndex,
      isPlaying,
      musicMuted: prefs.musicMuted,
      musicVolume: prefs.musicVolume,
      sfxMuted: prefs.sfxMuted,
      sfxVolume: prefs.sfxVolume,
      shuffle: prefs.shuffle,
      repeatMode: prefs.repeatMode,
      audioErrorTrackId,
      onTogglePlayPause,
      onNextTrack,
      onPrevTrack,
      onSelectTrack,
      onToggleShuffle,
      onToggleRepeatMode,
      onSetMusicVolume,
      onToggleMusicMute,
      onSetSfxVolume,
      onToggleSfxMute,
    }),
    [
      currentTrack,
      currentTrackIndex,
      isPlaying,
      prefs.musicMuted,
      prefs.musicVolume,
      prefs.sfxMuted,
      prefs.sfxVolume,
      prefs.shuffle,
      prefs.repeatMode,
      audioErrorTrackId,
      onTogglePlayPause,
      onNextTrack,
      onPrevTrack,
      onSelectTrack,
      onToggleShuffle,
      onToggleRepeatMode,
      onSetMusicVolume,
      onToggleMusicMute,
      onSetSfxVolume,
      onToggleSfxMute,
    ],
  );

  const audioElement = (
    <SeamlessPlaylistAudio
      trackId={currentTrack.id}
      url={currentTrack.url}
      upcomingTrackUrl={upcomingTrack?.url ?? null}
      isPlaying={isPlaying}
      isMuted={prefs.musicMuted || platformMuted}
      volume={prefs.musicVolume}
      repeatMode={prefs.repeatMode}
      transitionReasonRef={transitionReasonRef}
      onAutoAdvance={handleAutoAdvance}
      onError={handleTrackError}
    />
  );

  return {controller, audioElement};
}

// ============================================================================
// SEAMLESS WEB AUDIO ENGINE + DUAL-DECK HTML5 CROSSFADE FALLBACK
// ============================================================================

interface SeamlessPlaylistAudioProps {
  trackId: string;
  url: string;
  upcomingTrackUrl: string | null;
  isPlaying: boolean;
  isMuted: boolean;
  volume: number;
  repeatMode: RepeatMode;
  transitionReasonRef: React.MutableRefObject<TrackTransitionReason>;
  onAutoAdvance: () => void;
  onError: (trackId: string) => void;
}

function SeamlessPlaylistAudio({
  trackId,
  url,
  upcomingTrackUrl,
  isPlaying,
  isMuted,
  volume,
  repeatMode,
  transitionReasonRef,
  onAutoAdvance,
  onError,
}: SeamlessPlaylistAudioProps) {
  const [useFallback, setUseFallback] = useState(false);
  const useFallbackRef = useRef(false);
  useFallbackRef.current = useFallback;

  // Live prop refs for stable callbacks & timers
  const trackIdRef = useRef(trackId);
  trackIdRef.current = trackId;
  const urlRef = useRef(url);
  urlRef.current = url;
  const upcomingUrlRef = useRef(upcomingTrackUrl);
  upcomingUrlRef.current = upcomingTrackUrl;
  const repeatModeRef = useRef(repeatMode);
  repeatModeRef.current = repeatMode;
  const volumeRef = useRef(clampUnit(volume, 0.3));
  volumeRef.current = clampUnit(volume, 0.3);
  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;
  const shouldPlayRef = useRef(isPlaying && !isMuted);
  shouldPlayRef.current = isPlaying && !isMuted;
  const onAutoAdvanceRef = useRef(onAutoAdvance);
  onAutoAdvanceRef.current = onAutoAdvance;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  // Web Audio graph & caches
  const ctxRef = useRef<AudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const decodedCacheRef = useRef<Map<string, CachedTrackAudio>>(new Map());
  const inflightDecodeRef = useRef<Map<string, Promise<CachedTrackAudio>>>(
    new Map(),
  );
  const activeVoicesRef = useRef<ActiveWebVoice[]>([]);
  const primaryVoiceRef = useRef<ActiveWebVoice | null>(null);
  const voiceIdSeqRef = useRef(0);
  const requestSeqRef = useRef(0);
  const mountedRef = useRef(true);

  // Exact Play/Pause offset tracking
  const pausedTrackIdRef = useRef<string>(trackId);
  const pausedOffsetSecRef = useRef<number>(0);

  // Timers & unlock handlers
  const endAdvanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const preloadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unlockCleanupRef = useRef<(() => void) | null>(null);

  const clearScheduledTimers = useCallback(() => {
    if (endAdvanceTimerRef.current !== null) {
      clearTimeout(endAdvanceTimerRef.current);
      endAdvanceTimerRef.current = null;
    }
    if (preloadTimerRef.current !== null) {
      clearTimeout(preloadTimerRef.current);
      preloadTimerRef.current = null;
    }
  }, []);

  const cleanupVoiceNow = useCallback((voice: ActiveWebVoice) => {
    if (voice.stopTimer !== null) {
      clearTimeout(voice.stopTimer);
      voice.stopTimer = null;
    }
    voice.fadingOut = true;
    voice.source.onended = null;
    try {
      voice.source.stop();
    } catch {
      // Already stopped
    }
    try {
      voice.source.disconnect();
    } catch {
      // Already disconnected
    }
    try {
      voice.gain.disconnect();
    } catch {
      // Already disconnected
    }
    activeVoicesRef.current = activeVoicesRef.current.filter(
      (v) => v.id !== voice.id,
    );
    if (primaryVoiceRef.current?.id === voice.id) {
      primaryVoiceRef.current = null;
    }
  }, []);

  const fadeOutVoice = useCallback(
    (voice: ActiveWebVoice, fadeSec: number) => {
      const ctx = ctxRef.current;
      if (!ctx || ctx.state === 'closed') {
        cleanupVoiceNow(voice);
        return;
      }
      if (voice.fadingOut) return;
      voice.fadingOut = true;
      voice.source.onended = () => {
        cleanupVoiceNow(voice);
      };

      const now = Math.max(0, ctx.currentTime);
      const safeFade = Math.max(0.015, fadeSec);
      scheduleEqualPowerFadeOut(voice.gain.gain, now, safeFade);

      try {
        voice.source.stop(now + safeFade + 0.025);
      } catch {
        // Ignore already-stopped source
      }

      if (voice.stopTimer !== null) {
        clearTimeout(voice.stopTimer);
      }
      voice.stopTimer = setTimeout(
        () => {
          cleanupVoiceNow(voice);
        },
        Math.ceil((safeFade + 0.12) * 1000),
      );
    },
    [cleanupVoiceNow],
  );

  const fadeOutAllVoices = useCallback(
    (fadeSec: number) => {
      const snapshot = [...activeVoicesRef.current];
      const alreadyFading = snapshot.filter((v) => v.fadingOut);
      // Cap fading voices during frantic skip clicking so nodes never pile up
      if (alreadyFading.length > 2) {
        for (const stale of alreadyFading.slice(0, alreadyFading.length - 1)) {
          cleanupVoiceNow(stale);
        }
      }
      for (const voice of snapshot) {
        if (!voice.fadingOut) {
          fadeOutVoice(voice, fadeSec);
        }
      }
      primaryVoiceRef.current = null;
    },
    [cleanupVoiceNow, fadeOutVoice],
  );

  const hardStopAllVoices = useCallback(() => {
    clearScheduledTimers();
    const snapshot = [...activeVoicesRef.current];
    for (const voice of snapshot) {
      cleanupVoiceNow(voice);
    }
    activeVoicesRef.current = [];
    primaryVoiceRef.current = null;
  }, [clearScheduledTimers, cleanupVoiceNow]);

  const ensureAudioContext = useCallback((): AudioContext | null => {
    if (useFallbackRef.current) return null;
    if (typeof window === 'undefined') return null;
    if (ctxRef.current && ctxRef.current.state !== 'closed') {
      return ctxRef.current;
    }

    const AudioCtxCtor =
      window.AudioContext ||
      (window as WindowWithWebkitAudio).webkitAudioContext;
    if (!AudioCtxCtor) {
      useFallbackRef.current = true;
      setUseFallback(true);
      return null;
    }

    try {
      const ctx = new AudioCtxCtor();
      const masterGain = ctx.createGain();
      const now = Number.isFinite(ctx.currentTime)
        ? Math.max(0, ctx.currentTime)
        : 0;
      const initialGain = isMutedRef.current ? 0 : volumeRef.current;
      masterGain.gain.setValueAtTime(initialGain, now);
      masterGain.connect(ctx.destination);

      ctxRef.current = ctx;
      masterGainRef.current = masterGain;
      return ctx;
    } catch {
      useFallbackRef.current = true;
      setUseFallback(true);
      return null;
    }
  }, []);

  const loadAndCacheTrack = useCallback(
    async (
      targetUrl: string,
      ctx: AudioContext,
    ): Promise<CachedTrackAudio> => {
      const cached = decodedCacheRef.current.get(targetUrl);
      if (cached) return cached;

      const existingPromise = inflightDecodeRef.current.get(targetUrl);
      if (existingPromise) return existingPromise;

      const decodePromise = (async () => {
        const response = await fetch(targetUrl, {
          mode: 'cors',
          credentials: 'omit',
        });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status} loading ${targetUrl}`);
        }
        const arrayBuf = await response.arrayBuffer();
        // Copy buffer slice safely for browsers that detach transferred ArrayBuffers
        const rawDecoded = await ctx.decodeAudioData(arrayBuf.slice(0));
        const prepared = createSeamlessLoopBuffer(
          ctx,
          targetUrl,
          rawDecoded,
          LOOP_CROSSFADE_SEC,
        );
        if (mountedRef.current) {
          decodedCacheRef.current.set(targetUrl, prepared);
        }
        return prepared;
      })();

      inflightDecodeRef.current.set(targetUrl, decodePromise);
      try {
        return await decodePromise;
      } finally {
        if (inflightDecodeRef.current.get(targetUrl) === decodePromise) {
          inflightDecodeRef.current.delete(targetUrl);
        }
      }
    },
    [],
  );

  const scheduleRepeatAllTimers = useCallback(
    (voice: ActiveWebVoice, ctx: AudioContext) => {
      clearScheduledTimers();
      if (voice.mode !== 'ALL' || voice.fadingOut) return;

      const scheduleCheck = () => {
        if (
          !mountedRef.current ||
          primaryVoiceRef.current?.id !== voice.id ||
          voice.fadingOut ||
          repeatModeRef.current !== 'ALL' ||
          !shouldPlayRef.current ||
          isDocumentHidden()
        ) {
          return;
        }
        const curOffset = computeVoiceOffsetSec(voice, ctx.currentTime);
        const remaining = voice.durationSec - curOffset;
        if (remaining <= AUTO_NEXT_CROSSFADE_SEC + 0.06) {
          onAutoAdvanceRef.current();
          return;
        }
        const waitMs = Math.max(
          40,
          Math.floor((remaining - AUTO_NEXT_CROSSFADE_SEC) * 1000),
        );
        endAdvanceTimerRef.current = setTimeout(scheduleCheck, waitMs);
      };

      const initialRemaining = Math.max(
        0,
        voice.durationSec - voice.startOffsetSec,
      );
      const triggerDelayMs = Math.max(
        50,
        Math.floor((initialRemaining - AUTO_NEXT_CROSSFADE_SEC) * 1000),
      );
      endAdvanceTimerRef.current = setTimeout(scheduleCheck, triggerDelayMs);

      // Quietly pre-decode the upcoming track ahead of the crossfade boundary
      const nextUrl = upcomingUrlRef.current;
      if (nextUrl && nextUrl !== voice.url && !decodedCacheRef.current.has(nextUrl)) {
        const preloadDelayMs = Math.max(
          150,
          Math.floor((initialRemaining - PRELOAD_LEAD_SEC) * 1000),
        );
        preloadTimerRef.current = setTimeout(() => {
          preloadTimerRef.current = null;
          const activeCtx = ctxRef.current;
          if (
            mountedRef.current &&
            !useFallbackRef.current &&
            activeCtx &&
            activeCtx.state !== 'closed' &&
            shouldPlayRef.current
          ) {
            void loadAndCacheTrack(nextUrl, activeCtx).catch(() => {
              // Non-fatal preload failure; active playback handles errors if needed
            });
          }
        }, preloadDelayMs);
      }
    },
    [clearScheduledTimers, loadAndCacheTrack],
  );

  const startVoiceFromCached = useCallback(
    (
      ctx: AudioContext,
      cached: CachedTrackAudio,
      targetTrackId: string,
      mode: RepeatMode,
      offsetSec: number,
      fadeInSec: number,
      fadeOutPrevSec: number,
    ) => {
      const masterGain = masterGainRef.current;
      if (!masterGain || ctx.state === 'closed') return;

      clearScheduledTimers();
      fadeOutAllVoices(fadeOutPrevSec);

      const useLoopBuf = mode === 'ONE';
      const buffer = useLoopBuf
        ? cached.seamlessLoopBuffer
        : cached.trimmedBuffer;
      const safeDur = Math.max(0.1, buffer.duration);
      const clampedOffset = Math.max(0, Math.min(safeDur - 0.04, offsetSec));

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      if (useLoopBuf) {
        source.loop = true;
        source.loopStart = cached.loopStartSec;
        source.loopEnd = cached.loopEndSec;
      } else {
        source.loop = false;
      }

      const voiceGain = ctx.createGain();
      const now = Math.max(0, ctx.currentTime);
      scheduleEqualPowerFadeIn(voiceGain.gain, now, fadeInSec);

      source.connect(voiceGain);
      voiceGain.connect(masterGain);

      const voice: ActiveWebVoice = {
        id: ++voiceIdSeqRef.current,
        trackId: targetTrackId,
        url: cached.url,
        mode,
        source,
        gain: voiceGain,
        startedAtCtxTime: now,
        startOffsetSec: clampedOffset,
        loopStartSec: cached.loopStartSec,
        loopEndSec: cached.loopEndSec,
        durationSec: safeDur,
        fadingOut: false,
        stopTimer: null,
      };

      source.onended = () => {
        const wasPrimaryActive =
          primaryVoiceRef.current?.id === voice.id && !voice.fadingOut;
        cleanupVoiceNow(voice);
        if (
          wasPrimaryActive &&
          mountedRef.current &&
          shouldPlayRef.current &&
          !isDocumentHidden() &&
          repeatModeRef.current === 'ALL'
        ) {
          onAutoAdvanceRef.current();
        }
      };

      activeVoicesRef.current.push(voice);
      primaryVoiceRef.current = voice;

      try {
        source.start(now, clampedOffset);
      } catch {
        cleanupVoiceNow(voice);
        return;
      }

      if (mode === 'ALL') {
        scheduleRepeatAllTimers(voice, ctx);
      }
    },
    [
      clearScheduledTimers,
      cleanupVoiceNow,
      fadeOutAllVoices,
      scheduleRepeatAllTimers,
    ],
  );

  const attachWebAudioUnlock = useCallback(
    (ctx: AudioContext, onUnlocked: () => void) => {
      if (typeof window === 'undefined' || ctx.state === 'closed') return;
      unlockCleanupRef.current?.();
      const cleanup = () => {
        for (const ev of UNLOCK_EVENTS) {
          window.removeEventListener(ev, handleUnlock);
        }
        if (unlockCleanupRef.current === cleanup) {
          unlockCleanupRef.current = null;
        }
      };
      const handleUnlock = () => {
        if (ctxRef.current !== ctx || ctx.state === 'closed') {
          cleanup();
          return;
        }
        if (!shouldPlayRef.current || isDocumentHidden()) {
          return;
        }
        kickstartSilentAudio(ctx);
        void ctx
          .resume()
          .then(() => {
            if (
              mountedRef.current &&
              ctxRef.current === ctx &&
              ctx.state === 'running'
            ) {
              cleanup();
              onUnlocked();
            }
          })
          .catch(() => {
            // Browser still awaiting valid gesture
          });
      };
      unlockCleanupRef.current = cleanup;
      for (const ev of UNLOCK_EVENTS) {
        window.addEventListener(ev, handleUnlock, {passive: true});
      }
    },
    [],
  );

  const startOrResumeWebAudio = useCallback(
    (fadeInSec: number, fadeOutPrevSec: number) => {
      if (useFallbackRef.current) return;
      if (!shouldPlayRef.current || isDocumentHidden()) return;

      const ctx = ensureAudioContext();
      if (!ctx) return;

      const targetTrackId = trackIdRef.current;
      const targetUrl = urlRef.current;
      const targetMode = repeatModeRef.current;
      const reqId = ++requestSeqRef.current;
      clearScheduledTimers();

      const beginWithRunningContext = () => {
        if (
          !mountedRef.current ||
          useFallbackRef.current ||
          reqId !== requestSeqRef.current ||
          !shouldPlayRef.current ||
          isDocumentHidden()
        ) {
          return;
        }
        const offsetSec =
          pausedTrackIdRef.current === targetTrackId
            ? pausedOffsetSecRef.current
            : 0;

        const cached = decodedCacheRef.current.get(targetUrl);
        if (cached) {
          startVoiceFromCached(
            ctx,
            cached,
            targetTrackId,
            targetMode,
            offsetSec,
            fadeInSec,
            fadeOutPrevSec,
          );
          return;
        }

        void loadAndCacheTrack(targetUrl, ctx)
          .then((loaded) => {
            if (
              !mountedRef.current ||
              useFallbackRef.current ||
              reqId !== requestSeqRef.current ||
              !shouldPlayRef.current ||
              isDocumentHidden()
            ) {
              return;
            }
            const resumeAt =
              pausedTrackIdRef.current === targetTrackId
                ? pausedOffsetSecRef.current
                : 0;
            startVoiceFromCached(
              ctx,
              loaded,
              targetTrackId,
              repeatModeRef.current,
              resumeAt,
              fadeInSec,
              fadeOutPrevSec,
            );
          })
          .catch((err: unknown) => {
            if (!mountedRef.current || reqId !== requestSeqRef.current) return;
            console.warn(
              `[MusicPlaylist] Web Audio decode failed for ${targetUrl}; switching to dual-deck HTML5 fallback:`,
              err,
            );
            hardStopAllVoices();
            unlockCleanupRef.current?.();
            useFallbackRef.current = true;
            setUseFallback(true);
          });
      };

      if (ctx.state === 'running') {
        beginWithRunningContext();
        return;
      }

      // Kick off fetch/decode in parallel while unlocking AudioContext so playback starts instantly
      void loadAndCacheTrack(targetUrl, ctx).catch(() => {
        // Fallback handled once context resumes or decode rejects during start
      });

      attachWebAudioUnlock(ctx, beginWithRunningContext);
      void ctx
        .resume()
        .then(() => {
          if (
            mountedRef.current &&
            ctxRef.current === ctx &&
            ctx.state === 'running'
          ) {
            unlockCleanupRef.current?.();
            beginWithRunningContext();
          }
        })
        .catch(() => {
          // Waiting for first user pointer/key gesture
        });
    },
    [
      attachWebAudioUnlock,
      clearScheduledTimers,
      ensureAudioContext,
      hardStopAllVoices,
      loadAndCacheTrack,
      startVoiceFromCached,
    ],
  );

  const pauseWebAudioCleanly = useCallback(() => {
    requestSeqRef.current++;
    clearScheduledTimers();
    unlockCleanupRef.current?.();

    const primary = primaryVoiceRef.current;
    const ctx = ctxRef.current;
    if (primary && !primary.fadingOut && ctx && ctx.state !== 'closed') {
      pausedTrackIdRef.current = primary.trackId;
      pausedOffsetSecRef.current = computeVoiceOffsetSec(
        primary,
        ctx.currentTime,
      );
    }
    fadeOutAllVoices(PAUSE_FADE_SEC);
  }, [clearScheduledTimers, fadeOutAllVoices]);

  // 1. Smooth master gain automation for volume & mute (zero zipper clicks)
  useEffect(() => {
    if (useFallback) return;
    const ctx = ctxRef.current;
    const masterGain = masterGainRef.current;
    if (!ctx || !masterGain || ctx.state === 'closed') return;
    const targetGain = isMuted ? 0 : clampUnit(volume, 0.3);
    const now = Number.isFinite(ctx.currentTime)
      ? Math.max(0, ctx.currentTime)
      : 0;
    if (typeof masterGain.gain.setTargetAtTime === 'function') {
      masterGain.gain.setTargetAtTime(
        targetGain,
        now,
        MASTER_GAIN_TIME_CONSTANT_SEC,
      );
    } else {
      masterGain.gain.setValueAtTime(targetGain, now);
    }
  }, [isMuted, volume, useFallback]);

  // 2. Track change handling (manual crisp 0.12s crossfade vs auto-advance 0.6s equal-power crossfade)
  const prevTrackUrlRef = useRef<string>(url);
  useEffect(() => {
    if (useFallback) return;
    const trackChanged = prevTrackUrlRef.current !== url;
    prevTrackUrlRef.current = url;

    if (trackChanged) {
      pausedTrackIdRef.current = trackId;
      pausedOffsetSecRef.current = 0;
      const isAuto = transitionReasonRef.current === 'auto';
      transitionReasonRef.current = 'manual';
      if (isPlaying && !isMuted && !isDocumentHidden()) {
        const fade = isAuto
          ? AUTO_NEXT_CROSSFADE_SEC
          : MANUAL_SWITCH_CROSSFADE_SEC;
        startOrResumeWebAudio(fade, fade);
      } else {
        pauseWebAudioCleanly();
      }
    }
  }, [
    url,
    trackId,
    isPlaying,
    isMuted,
    useFallback,
    transitionReasonRef,
    startOrResumeWebAudio,
    pauseWebAudioCleanly,
  ]);

  // 3. Play / Pause toggle (resumes from exact paused offset!)
  useEffect(() => {
    if (useFallback) return;
    if (isPlaying && !isMuted) {
      const primary = primaryVoiceRef.current;
      if (
        !primary ||
        primary.fadingOut ||
        primary.url !== urlRef.current
      ) {
        startOrResumeWebAudio(PAUSE_FADE_SEC, PAUSE_FADE_SEC);
      }
    } else {
      pauseWebAudioCleanly();
    }
  }, [isPlaying, isMuted, useFallback, startOrResumeWebAudio, pauseWebAudioCleanly]);

  // 4. Live Repeat Mode toggle (`Repeat One` <-> `Repeat All`) seamlessly preserves playback position
  useEffect(() => {
    if (useFallback) return;
    const primary = primaryVoiceRef.current;
    const ctx = ctxRef.current;
    if (
      !primary ||
      primary.fadingOut ||
      !ctx ||
      ctx.state !== 'running' ||
      !shouldPlayRef.current
    ) {
      return;
    }
    if (primary.mode === repeatMode) {
      // Refresh upcoming preload if shuffle/next track changed while in Repeat All
      if (repeatMode === 'ALL') {
        scheduleRepeatAllTimers(primary, ctx);
      }
      return;
    }

    const cached = decodedCacheRef.current.get(primary.url);
    if (!cached) return;
    const curOffset = computeVoiceOffsetSec(primary, ctx.currentTime);
    pausedTrackIdRef.current = primary.trackId;
    pausedOffsetSecRef.current = curOffset;
    startVoiceFromCached(
      ctx,
      cached,
      primary.trackId,
      repeatMode,
      curOffset,
      MODE_SWITCH_CROSSFADE_SEC,
      MODE_SWITCH_CROSSFADE_SEC,
    );
  }, [
    repeatMode,
    upcomingTrackUrl,
    useFallback,
    scheduleRepeatAllTimers,
    startVoiceFromCached,
  ]);

  // 5. Tab visibility pause / exact-offset resume
  useEffect(() => {
    if (useFallback) return;
    const handleVisibility = () => {
      if (document.hidden) {
        pauseWebAudioCleanly();
      } else if (shouldPlayRef.current) {
        startOrResumeWebAudio(PAUSE_FADE_SEC, PAUSE_FADE_SEC);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [useFallback, pauseWebAudioCleanly, startOrResumeWebAudio]);

  // 6. Full cleanup on unmount (zero leaks, zero orphaned AudioContext/nodes)
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestSeqRef.current++;
      hardStopAllVoices();
      unlockCleanupRef.current?.();
      decodedCacheRef.current.clear();
      inflightDecodeRef.current.clear();
      const ctx = ctxRef.current;
      ctxRef.current = null;
      masterGainRef.current = null;
      if (ctx && ctx.state !== 'closed') {
        void ctx.close().catch(() => {
          // Ignore AudioContext close errors on unmount
        });
      }
    };
  }, [hardStopAllVoices]);

  if (useFallback) {
    return (
      <DualDeckHtml5Fallback
        trackId={trackId}
        url={url}
        isPlaying={isPlaying}
        isMuted={isMuted}
        volume={volume}
        repeatMode={repeatMode}
        transitionReasonRef={transitionReasonRef}
        onAutoAdvance={onAutoAdvance}
        onError={onError}
      />
    );
  }

  return (
    <audio
      data-testid="game-music-audio-element"
      data-track-id={trackId}
      data-engine="webaudio"
      aria-hidden="true"
      style={{display: 'none'}}
    />
  );
}

// ============================================================================
// BULLETPROOF DUAL-DECK HTML5 <audio> CROSSFADE FALLBACK
// ============================================================================

function DualDeckHtml5Fallback({
  trackId,
  url,
  isPlaying,
  isMuted,
  volume,
  repeatMode,
  transitionReasonRef,
  onAutoAdvance,
  onError,
}: {
  trackId: string;
  url: string;
  isPlaying: boolean;
  isMuted: boolean;
  volume: number;
  repeatMode: RepeatMode;
  transitionReasonRef: React.MutableRefObject<TrackTransitionReason>;
  onAutoAdvance: () => void;
  onError: (trackId: string) => void;
}) {
  const deckARef = useRef<HTMLAudioElement | null>(null);
  const deckBRef = useRef<HTMLAudioElement | null>(null);
  const activeDeckIdxRef = useRef<0 | 1>(0);
  const fadeRafRef = useRef<number | null>(null);
  const loopTriggeredAtRef = useRef<number>(0);
  const pendingUnlockRef = useRef(false);
  const loadedUrlRef = useRef<string>('');

  const shouldPlayRef = useRef(isPlaying && !isMuted);
  shouldPlayRef.current = isPlaying && !isMuted;
  const volumeRef = useRef(clampUnit(volume, 0.3));
  volumeRef.current = clampUnit(volume, 0.3);
  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;
  const repeatModeRef = useRef(repeatMode);
  repeatModeRef.current = repeatMode;
  const trackIdRef = useRef(trackId);
  trackIdRef.current = trackId;
  const onAutoAdvanceRef = useRef(onAutoAdvance);
  onAutoAdvanceRef.current = onAutoAdvance;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const getDeck = (idx: 0 | 1) => (idx === 0 ? deckARef.current : deckBRef.current);

  const safeSetDeckGain = useCallback((el: HTMLAudioElement | null, g: number) => {
    if (!el) return;
    const clamped = Math.max(0, Math.min(1, g));
    el.muted = isMutedRef.current || clamped <= 0.0001;
    try {
      el.volume = isMutedRef.current ? 0 : clamped;
    } catch {
      // Ignore iOS programmatic volume restrictions
    }
  }, []);

  const cancelFadeRaf = useCallback(() => {
    if (fadeRafRef.current !== null) {
      cancelAnimationFrame(fadeRafRef.current);
      fadeRafRef.current = null;
    }
  }, []);

  const crossfadeDecks = useCallback(
    (nextUrl: string, durationSec: number, resetSameDeck = false) => {
      cancelFadeRaf();
      const prevIdx = activeDeckIdxRef.current;
      const nextIdx: 0 | 1 = prevIdx === 0 ? 1 : 0;
      const prevDeck = getDeck(prevIdx);
      const nextDeck = getDeck(nextIdx);
      if (!nextDeck) return;

      activeDeckIdxRef.current = nextIdx;
      loadedUrlRef.current = nextUrl;

      if (resetSameDeck || nextDeck.getAttribute('src') !== nextUrl) {
        nextDeck.pause();
        nextDeck.src = nextUrl;
        nextDeck.load();
      }
      try {
        nextDeck.currentTime = 0;
      } catch {
        // Ignore seek before metadata loaded
      }

      if (!shouldPlayRef.current || isDocumentHidden()) {
        prevDeck?.pause();
        safeSetDeckGain(prevDeck, 0);
        safeSetDeckGain(nextDeck, 0);
        return;
      }

      const targetVol = volumeRef.current;
      safeSetDeckGain(nextDeck, 0.001);
      const playPromise = nextDeck.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          pendingUnlockRef.current = true;
        });
      }

      const startMs = performance.now();
      const durMs = Math.max(40, durationSec * 1000);
      const prevStartVol =
        prevDeck && !prevDeck.paused ? Math.min(targetVol, prevDeck.volume) : 0;

      const tick = (nowMs: number) => {
        const p = Math.min(1, (nowMs - startMs) / durMs);
        const liveVol = isMutedRef.current ? 0 : volumeRef.current;
        safeSetDeckGain(nextDeck, liveVol * Math.sin(p * HALF_PI));
        if (prevDeck && prevStartVol > 0) {
          safeSetDeckGain(
            prevDeck,
            Math.min(prevStartVol, liveVol) * Math.cos(p * HALF_PI),
          );
        }
        if (p < 1 && shouldPlayRef.current && !isDocumentHidden()) {
          fadeRafRef.current = requestAnimationFrame(tick);
        } else {
          fadeRafRef.current = null;
          safeSetDeckGain(nextDeck, liveVol);
          if (prevDeck) {
            prevDeck.pause();
            safeSetDeckGain(prevDeck, 0);
          }
        }
      };

      fadeRafRef.current = requestAnimationFrame(tick);
    },
    [cancelFadeRaf, safeSetDeckGain],
  );

  // Track switch -> dual-deck crossfade
  useEffect(() => {
    const isAuto = transitionReasonRef.current === 'auto';
    transitionReasonRef.current = 'manual';
    const dur = isAuto ? AUTO_NEXT_CROSSFADE_SEC : MANUAL_SWITCH_CROSSFADE_SEC;
    crossfadeDecks(url, dur, true);
  }, [url, crossfadeDecks, transitionReasonRef]);

  // Play / Pause without losing active deck offset (preserves active crossfade ramps)
  useEffect(() => {
    const active = getDeck(activeDeckIdxRef.current);
    const other = getDeck(activeDeckIdxRef.current === 0 ? 1 : 0);
    if (!active) return;

    if (isPlaying && !isMuted && !isDocumentHidden()) {
      if (loadedUrlRef.current !== url) {
        crossfadeDecks(url, PAUSE_FADE_SEC, true);
        return;
      }
      if (fadeRafRef.current !== null) return;
      safeSetDeckGain(active, volumeRef.current);
      const p = active.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          pendingUnlockRef.current = true;
        });
      }
    } else {
      cancelFadeRaf();
      pendingUnlockRef.current = false;
      active.pause();
      other?.pause();
    }
  }, [isPlaying, isMuted, url, cancelFadeRaf, crossfadeDecks, safeSetDeckGain]);

  // Real-time volume update
  useEffect(() => {
    const active = getDeck(activeDeckIdxRef.current);
    if (active && fadeRafRef.current === null) {
      safeSetDeckGain(active, isMuted ? 0 : volume);
    }
  }, [isMuted, volume, safeSetDeckGain]);

  // Poll active deck for smooth early crossfade near track end (Repeat One & Repeat All)
  useEffect(() => {
    const interval = setInterval(() => {
      if (!shouldPlayRef.current || isDocumentHidden()) return;
      const active = getDeck(activeDeckIdxRef.current);
      if (!active || active.paused) return;
      const dur = active.duration;
      if (!Number.isFinite(dur) || dur <= 1.2) return;
      const remaining = dur - active.currentTime;
      const nowMs = performance.now();
      if (
        remaining <= AUTO_NEXT_CROSSFADE_SEC + 0.08 &&
        nowMs - loopTriggeredAtRef.current > 1500
      ) {
        loopTriggeredAtRef.current = nowMs;
        if (repeatModeRef.current === 'ONE') {
          crossfadeDecks(loadedUrlRef.current || url, AUTO_NEXT_CROSSFADE_SEC, true);
        } else {
          onAutoAdvanceRef.current();
        }
      }
    }, 120);
    return () => clearInterval(interval);
  }, [crossfadeDecks, url]);

  // Autoplay unlock & tab visibility handling
  useEffect(() => {
    const handleUnlock = () => {
      if (!pendingUnlockRef.current || !shouldPlayRef.current || isDocumentHidden()) {
        return;
      }
      pendingUnlockRef.current = false;
      const active = getDeck(activeDeckIdxRef.current);
      if (active) {
        safeSetDeckGain(active, volumeRef.current);
        void active.play().catch(() => {
          pendingUnlockRef.current = true;
        });
      }
    };
    const handleVisibility = () => {
      const active = getDeck(activeDeckIdxRef.current);
      const other = getDeck(activeDeckIdxRef.current === 0 ? 1 : 0);
      if (document.hidden) {
        cancelFadeRaf();
        active?.pause();
        other?.pause();
      } else if (shouldPlayRef.current && active) {
        safeSetDeckGain(active, volumeRef.current);
        void active.play().catch(() => {
          pendingUnlockRef.current = true;
        });
      }
    };
    for (const ev of UNLOCK_EVENTS) {
      window.addEventListener(ev, handleUnlock, {passive: true});
    }
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      cancelFadeRaf();
      for (const ev of UNLOCK_EVENTS) {
        window.removeEventListener(ev, handleUnlock);
      }
      document.removeEventListener('visibilitychange', handleVisibility);
      deckARef.current?.pause();
      deckBRef.current?.pause();
    };
  }, [cancelFadeRaf, safeSetDeckGain]);

  const handleEnded = (deckIdx: 0 | 1) => {
    if (activeDeckIdxRef.current !== deckIdx) return;
    if (!shouldPlayRef.current || isDocumentHidden()) return;
    if (performance.now() - loopTriggeredAtRef.current < 1500) return;
    loopTriggeredAtRef.current = performance.now();
    if (repeatModeRef.current === 'ONE') {
      crossfadeDecks(url, AUTO_NEXT_CROSSFADE_SEC, true);
    } else {
      onAutoAdvanceRef.current();
    }
  };

  const handleError = (deckIdx: 0 | 1) => {
    if (activeDeckIdxRef.current !== deckIdx) return;
    onErrorRef.current(trackIdRef.current);
  };

  return (
    <>
      <audio
        ref={deckARef}
        data-testid="game-music-audio-element"
        data-track-id={trackId}
        data-engine="html5-dual-deck"
        preload="auto"
        onEnded={() => handleEnded(0)}
        onError={() => handleError(0)}
        style={{display: 'none'}}
      />
      <audio
        ref={deckBRef}
        data-testid="game-music-audio-deck-b"
        data-track-id={trackId}
        preload="auto"
        onEnded={() => handleEnded(1)}
        onError={() => handleError(1)}
        style={{display: 'none'}}
      />
    </>
  );
}
