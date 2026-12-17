import {Pause, Play, Volume2, VolumeX, X} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import {getContrastText, THEME} from '../constants';
import {gameAudio} from '../utils/helper';
import type {MusicPlaylistController} from '../utils/musicPlaylistManager';

// ============================================================================
// CRISP INLINE AUDIO & TRANSPORT SVG ICONS
// ============================================================================

export function MusicEqualizerIcon({
  playing,
  size = 14,
  color = 'currentColor',
}: {
  playing: boolean;
  size?: number;
  color?: string;
}) {
  if (!playing) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="shrink-0">
        <path d="M9 18V5l12-2v13" />
        <circle cx="6" cy="18" r="3" />
        <circle cx="18" cy="16" r="3" />
      </svg>
    );
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill={color}
      aria-hidden="true"
      className="shrink-0">
      <rect x="1.5" y="6" width="2.6" height="8.5" rx="1">
        <animate
          attributeName="height"
          values="5;12;6;10;5"
          dur="0.9s"
          repeatCount="indefinite"
        />
        <animate
          attributeName="y"
          values="9.5;2.5;8.5;4.5;9.5"
          dur="0.9s"
          repeatCount="indefinite"
        />
      </rect>
      <rect x="6.7" y="3" width="2.6" height="11.5" rx="1">
        <animate
          attributeName="height"
          values="11;5;13;7;11"
          dur="0.75s"
          repeatCount="indefinite"
        />
        <animate
          attributeName="y"
          values="3.5;9.5;1.5;7.5;3.5"
          dur="0.75s"
          repeatCount="indefinite"
        />
      </rect>
      <rect x="11.9" y="5" width="2.6" height="9.5" rx="1">
        <animate
          attributeName="height"
          values="7;12;4;11;7"
          dur="1.05s"
          repeatCount="indefinite"
        />
        <animate
          attributeName="y"
          values="7.5;2.5;10.5;3.5;7.5"
          dur="1.05s"
          repeatCount="indefinite"
        />
      </rect>
    </svg>
  );
}

function SkipPrevSvg({size = 14}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className="shrink-0">
      <rect x="4" y="5" width="2.6" height="14" rx="1" />
      <path d="M19.5 5.8a1 1 0 0 0-1.54-.84L8.6 11.16a1 1 0 0 0 0 1.68l9.36 6.2a1 1 0 0 0 1.54-.84V5.8Z" />
    </svg>
  );
}

function SkipNextSvg({size = 14}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className="shrink-0">
      <rect x="17.4" y="5" width="2.6" height="14" rx="1" />
      <path d="M4.5 5.8a1 1 0 0 1 1.54-.84l9.36 6.2a1 1 0 0 1 0 1.68l-9.36 6.2a1 1 0 0 1-1.54-.84V5.8Z" />
    </svg>
  );
}

function ShuffleSvg({size = 13}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0">
      <polyline points="16 3 21 3 21 8" />
      <line x1="4" y1="20" x2="21" y2="3" />
      <polyline points="21 16 21 21 16 21" />
      <line x1="15" y1="15" x2="21" y2="21" />
      <line x1="4" y1="4" x2="9" y2="9" />
    </svg>
  );
}

function RepeatSvg({
  mode,
  size = 13,
}: {
  mode: 'ALL' | 'ONE';
  size?: number;
}) {
  return (
    <span className="relative inline-flex items-center justify-center shrink-0">
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true">
        <polyline points="17 1 21 5 17 9" />
        <path d="M3 11V9a4 4 0 0 1 4-4h14" />
        <polyline points="7 23 3 19 7 15" />
        <path d="M21 13v2a4 4 0 0 1-4 4H3" />
      </svg>
      {mode === 'ONE' && (
        <span
          aria-hidden="true"
          className="absolute -top-1.5 -right-1.5 px-0.5 min-w-[11px] h-[11px] rounded-full text-[8px] font-mono font-black leading-none flex items-center justify-center"
          style={{backgroundColor: THEME.gold, color: '#0A1118'}}>
          1
        </span>
      )}
    </span>
  );
}

// ============================================================================
// CORE AUDIO SETTINGS & PLAYLIST PLAYER PANEL
// ============================================================================

export function MusicPlayerPanel({
  controller,
  accentColor = THEME.emerald,
  badgeBg = THEME.emerald,
  compact = false,
  testIdPrefix = 'audio-player',
}: {
  controller: MusicPlaylistController;
  accentColor?: string;
  badgeBg?: string;
  compact?: boolean;
  testIdPrefix?: string;
}) {
  const [playlistExpanded, setPlaylistExpanded] = useState(!compact);
  const [crowdVolume, setCrowdVolumeState] = useState<number>(() =>
    gameAudio.getCrowdVolume(),
  );
  const lastNonZeroCrowdVolRef = useRef<number>(
    crowdVolume > 0 ? crowdVolume : 0.8,
  );

  useEffect(() => {
    return gameAudio.subscribeCrowdVolume((nextVol) => {
      setCrowdVolumeState(nextVol);
      if (nextVol > 0) {
        lastNonZeroCrowdVolRef.current = nextVol;
      }
    });
  }, []);

  const {
    tracks,
    currentTrack,
    currentTrackIndex,
    isPlaying,
    musicMuted,
    musicVolume,
    sfxMuted,
    sfxVolume,
    shuffle,
    repeatMode,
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
  } = controller;

  const musicPct = musicMuted ? 0 : Math.round(musicVolume * 100);
  const sfxPct = sfxMuted ? 0 : Math.round(sfxVolume * 100);
  const crowdPct = sfxMuted ? 0 : Math.round(crowdVolume * 100);
  const badgeContrast = getContrastText(badgeBg);

  const handleSetCrowdVolume = (vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    if (clamped > 0) {
      lastNonZeroCrowdVolRef.current = clamped;
    }
    gameAudio.setCrowdVolume(clamped);
    if (clamped > 0 && sfxMuted) {
      onToggleSfxMute();
    }
  };

  const handleToggleCrowdMute = () => {
    if (sfxMuted) {
      if (crowdVolume <= 0) {
        gameAudio.setCrowdVolume(lastNonZeroCrowdVolRef.current || 0.8);
      }
      onToggleSfxMute();
      return;
    }
    if (crowdVolume > 0) {
      lastNonZeroCrowdVolRef.current = crowdVolume;
      gameAudio.setCrowdVolume(0);
    } else {
      gameAudio.setCrowdVolume(lastNonZeroCrowdVolRef.current || 0.8);
      gameAudio.playCrispClick();
    }
  };

  return (
    <div
      data-testid={`${testIdPrefix}-panel`}
      className={`rounded-xl border ${compact ? 'p-2 space-y-2' : 'p-3 sm:p-3.5 space-y-3'}`}
      style={{
        backgroundColor: THEME.surfaceRecessed,
        borderColor: THEME.borderHairline,
        color: THEME.inkPrimary,
      }}>
      {/* 1. Now Playing Header */}
      <div className="flex items-start justify-between gap-2 min-w-0">
        <div className="flex items-start gap-2 min-w-0 flex-1">
          <span
            className={`${compact ? 'w-7 h-7' : 'w-8 h-8'} rounded-lg border flex items-center justify-center shrink-0 mt-0.5`}
            style={{
              backgroundColor: isPlaying
                ? `${accentColor}22`
                : THEME.cardBg,
              borderColor: isPlaying ? accentColor : THEME.borderHairline,
              color: isPlaying ? accentColor : THEME.inkSecondary,
            }}>
            <MusicEqualizerIcon playing={isPlaying} size={compact ? 13 : 15} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                data-testid={`${testIdPrefix}-now-playing-title`}
                className={`${compact ? 'text-xs' : 'text-sm'} font-extrabold truncate leading-tight`}
                style={{color: THEME.inkPrimary}}>
                {currentTrack.title}
              </span>
              <span
                className="px-1.5 py-[1px] rounded text-[8.5px] font-mono font-bold uppercase tracking-wider shrink-0 border"
                style={{
                  backgroundColor: THEME.cardBg,
                  borderColor: isPlaying
                    ? `${accentColor}66`
                    : THEME.borderHairline,
                  color: isPlaying ? accentColor : THEME.inkSecondary,
                }}>
                {currentTrack.tag}
              </span>
            </div>
            <p
              className="text-[10px] leading-snug truncate mt-0.5"
              style={{color: THEME.inkSecondary}}>
              {currentTrack.subtitle}
            </p>
            {audioErrorTrackId === currentTrack.id && (
              <p
                className="text-[9.5px] font-mono font-semibold mt-0.5"
                style={{color: THEME.gold}}>
                Audio stream unavailable — tap Next or Play to retry.
              </p>
            )}
          </div>
        </div>

        <span
          className="text-[9.5px] font-mono font-bold tabular-nums px-1.5 py-0.5 rounded border shrink-0"
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: THEME.borderHairline,
            color: THEME.inkMuted,
          }}>
          {currentTrackIndex + 1}/{tracks.length}
        </span>
      </div>

      {/* 2. Transport Controls Row: Shuffle | Prev | Play/Pause | Next | Repeat */}
      <div
        data-testid={`${testIdPrefix}-transport`}
        className="grid grid-cols-[1fr_1fr_1.5fr_1fr_1fr] items-center gap-1">
        <button
          type="button"
          data-testid={`${testIdPrefix}-shuffle`}
          aria-pressed={shuffle}
          aria-label={shuffle ? 'Disable Shuffle' : 'Enable Shuffle'}
          title={shuffle ? 'Shuffle: On' : 'Shuffle: Off'}
          onClick={onToggleShuffle}
          className={`${compact ? 'min-h-[34px]' : 'min-h-[40px]'} rounded-lg border flex items-center justify-center transition-colors hover:bg-[#1E2E40]`}
          style={{
            backgroundColor: shuffle ? `${accentColor}24` : THEME.cardBg,
            borderColor: shuffle ? accentColor : THEME.borderHairline,
            color: shuffle ? accentColor : THEME.inkSecondary,
          }}>
          <ShuffleSvg size={compact ? 12 : 14} />
        </button>

        <button
          type="button"
          data-testid={`${testIdPrefix}-prev`}
          aria-label="Previous Track"
          title="Previous Track"
          onClick={onPrevTrack}
          className={`${compact ? 'min-h-[34px]' : 'min-h-[40px]'} rounded-lg border flex items-center justify-center transition-colors hover:bg-[#1E2E40] active:scale-95`}
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: THEME.borderStrong,
            color: THEME.inkPrimary,
          }}>
          <SkipPrevSvg size={compact ? 13 : 15} />
        </button>

        <button
          type="button"
          data-testid={`${testIdPrefix}-play-pause`}
          aria-pressed={isPlaying}
          aria-label={isPlaying ? 'Pause Music' : 'Play Music'}
          title={isPlaying ? 'Pause Music' : 'Play Music'}
          onClick={onTogglePlayPause}
          className={`${compact ? 'min-h-[34px] text-[11px]' : 'min-h-[40px] text-xs'} px-2 rounded-lg border font-extrabold flex items-center justify-center gap-1 transition-all active:scale-95`}
          style={{
            backgroundColor: isPlaying ? badgeBg : '#EDF4FC',
            borderColor: isPlaying ? accentColor : '#EDF4FC',
            color: isPlaying ? badgeContrast : '#0A1118',
          }}>
          {isPlaying ? (
            <>
              <Pause size={compact ? 12 : 14} fill="currentColor" />
              <span>Pause</span>
            </>
          ) : (
            <>
              <Play size={compact ? 12 : 14} fill="currentColor" />
              <span>Play</span>
            </>
          )}
        </button>

        <button
          type="button"
          data-testid={`${testIdPrefix}-next`}
          aria-label="Next Track"
          title="Next Track"
          onClick={onNextTrack}
          className={`${compact ? 'min-h-[34px]' : 'min-h-[40px]'} rounded-lg border flex items-center justify-center transition-colors hover:bg-[#1E2E40] active:scale-95`}
          style={{
            backgroundColor: THEME.cardBg,
            borderColor: THEME.borderStrong,
            color: THEME.inkPrimary,
          }}>
          <SkipNextSvg size={compact ? 13 : 15} />
        </button>

        <button
          type="button"
          data-testid={`${testIdPrefix}-repeat`}
          aria-pressed={repeatMode === 'ONE'}
          aria-label={
            repeatMode === 'ONE'
              ? 'Repeat One Active (tap for Repeat All)'
              : 'Repeat All Active (tap for Repeat One)'
          }
          title={
            repeatMode === 'ONE'
              ? 'Repeat: One Track'
              : 'Repeat: All Tracks'
          }
          onClick={onToggleRepeatMode}
          className={`${compact ? 'min-h-[34px]' : 'min-h-[40px]'} rounded-lg border flex items-center justify-center transition-colors hover:bg-[#1E2E40]`}
          style={{
            backgroundColor:
              repeatMode === 'ONE' ? THEME.goldSoft : THEME.cardBg,
            borderColor:
              repeatMode === 'ONE' ? THEME.goldBorder : THEME.borderHairline,
            color: repeatMode === 'ONE' ? THEME.gold : THEME.inkSecondary,
          }}>
          <RepeatSvg mode={repeatMode} size={compact ? 12 : 14} />
        </button>
      </div>

      {/* 3. Dedicated Music & SFX Volume Sliders */}
      <div
        className="pt-1.5 border-t space-y-2"
        style={{borderColor: THEME.borderHairline}}>
        {/* Music Volume Slider */}
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2 text-[10.5px]">
            <button
              type="button"
              data-testid={`${testIdPrefix}-music-mute`}
              onClick={onToggleMusicMute}
              aria-pressed={!musicMuted}
              className="inline-flex items-center gap-1.5 font-bold hover:opacity-90 transition-opacity"
              style={{
                color: !musicMuted ? accentColor : THEME.inkSecondary,
              }}>
              {musicMuted || musicPct === 0 ? (
                <VolumeX size={13} />
              ) : (
                <Volume2 size={13} />
              )}
              <span>Music Volume</span>
            </button>
            <span
              data-testid={`${testIdPrefix}-music-volume-value`}
              className="font-mono font-bold tabular-nums text-[10px]"
              style={{
                color: !musicMuted ? THEME.inkPrimary : THEME.inkMuted,
              }}>
              {musicMuted ? 'MUTED' : `${musicPct}%`}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={musicPct}
            aria-label="Music Volume"
            data-testid={`${testIdPrefix}-music-volume-slider`}
            onChange={(e) => onSetMusicVolume(Number(e.target.value) / 100)}
            className="w-full h-1.5 rounded-full cursor-pointer accent-[#10B981]"
            style={{
              accentColor,
            }}
          />
        </div>

        {/* SFX Volume Slider */}
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2 text-[10.5px]">
            <button
              type="button"
              data-testid={`${testIdPrefix}-sfx-mute`}
              onClick={onToggleSfxMute}
              aria-pressed={!sfxMuted}
              className="inline-flex items-center gap-1.5 font-bold hover:opacity-90 transition-opacity"
              style={{
                color: !sfxMuted ? THEME.emerald : THEME.inkSecondary,
              }}>
              {sfxMuted || sfxPct === 0 ? (
                <VolumeX size={13} />
              ) : (
                <Volume2 size={13} />
              )}
              <span>Baseball SFX</span>
            </button>
            <span
              data-testid={`${testIdPrefix}-sfx-volume-value`}
              className="font-mono font-bold tabular-nums text-[10px]"
              style={{
                color: !sfxMuted ? THEME.inkPrimary : THEME.inkMuted,
              }}>
              {sfxMuted ? 'MUTED' : `${sfxPct}%`}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={sfxPct}
            aria-label="Baseball SFX Volume"
            data-testid={`${testIdPrefix}-sfx-volume-slider`}
            onChange={(e) => onSetSfxVolume(Number(e.target.value) / 100)}
            className="w-full h-1.5 rounded-full cursor-pointer"
            style={{
              accentColor: THEME.emerald,
            }}
          />
        </div>

        {/* Crowd / Stadium Ambient & Reactions Volume Slider */}
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2 text-[10.5px]">
            <button
              type="button"
              data-testid={`${testIdPrefix}-crowd-mute`}
              onClick={handleToggleCrowdMute}
              aria-pressed={!sfxMuted && crowdPct > 0}
              className="inline-flex items-center gap-1.5 font-bold hover:opacity-90 transition-opacity"
              style={{
                color:
                  !sfxMuted && crowdPct > 0
                    ? THEME.infoText
                    : THEME.inkSecondary,
              }}>
              {sfxMuted || crowdPct === 0 ? (
                <VolumeX size={13} />
              ) : (
                <Volume2 size={13} />
              )}
              <span>Crowd / Stadium</span>
            </button>
            <span
              data-testid={`${testIdPrefix}-crowd-volume-value`}
              className="font-mono font-bold tabular-nums text-[10px]"
              style={{
                color:
                  !sfxMuted && crowdPct > 0
                    ? THEME.inkPrimary
                    : THEME.inkMuted,
              }}>
              {sfxMuted ? 'MUTED' : crowdPct === 0 ? 'OFF' : `${crowdPct}%`}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={crowdPct}
            aria-label="Crowd and Stadium Volume"
            data-testid={`${testIdPrefix}-crowd-volume-slider`}
            onChange={(e) =>
              handleSetCrowdVolume(Number(e.target.value) / 100)
            }
            className="w-full h-1.5 rounded-full cursor-pointer"
            style={{
              accentColor: THEME.infoText,
            }}
          />
        </div>
      </div>

      {/* 4. Clickable Playlist Track List */}
      <div
        className="pt-1.5 border-t"
        style={{borderColor: THEME.borderHairline}}>
        <button
          type="button"
          data-testid={`${testIdPrefix}-playlist-toggle`}
          aria-expanded={playlistExpanded}
          onClick={() => {
            gameAudio.playCrispClick();
            setPlaylistExpanded((prev) => !prev);
          }}
          className="w-full flex items-center justify-between gap-2 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider hover:text-white transition-colors"
          style={{color: THEME.inkSecondary}}>
          <span>Playlist ({tracks.length} Tracks)</span>
          <span className="flex items-center gap-1.5">
            <span className="text-[9px] font-normal opacity-80">
              {shuffle ? 'Shuffle' : 'Order'} ·{' '}
              {repeatMode === 'ONE' ? 'Repeat 1' : 'Repeat All'}
            </span>
            <span>{playlistExpanded ? '▾' : '▸'}</span>
          </span>
        </button>

        {playlistExpanded && (
          <div
            data-testid={`${testIdPrefix}-track-list`}
            className={`mt-1.5 space-y-1 ${compact ? 'max-h-40' : 'max-h-52'} overflow-y-auto touch-auto pr-0.5`}>
            {tracks.map((track, idx) => {
              const isSelected = track.id === currentTrack.id;
              return (
                <button
                  key={track.id}
                  type="button"
                  data-testid={`${testIdPrefix}-track-${track.id}`}
                  aria-current={isSelected ? 'true' : undefined}
                  onClick={() => onSelectTrack(track.id)}
                  className={`w-full text-left ${compact ? 'px-2 py-1.5 min-h-[32px]' : 'px-2.5 py-2 min-h-[38px]'} rounded-lg border flex items-center justify-between gap-2 transition-colors hover:bg-[#1B2B3C]`}
                  style={{
                    backgroundColor: isSelected
                      ? `${accentColor}1E`
                      : THEME.cardBg,
                    borderColor: isSelected
                      ? `${accentColor}88`
                      : THEME.borderHairline,
                    boxShadow: isSelected
                      ? `inset 3px 0 0 ${accentColor}`
                      : undefined,
                  }}>
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span
                      className="text-[10px] font-mono font-bold tabular-nums w-4 text-center shrink-0"
                      style={{
                        color: isSelected ? accentColor : THEME.inkMuted,
                      }}>
                      {isSelected && isPlaying ? '♪' : `${idx + 1}`}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div
                        className={`${compact ? 'text-[11px]' : 'text-xs'} font-bold truncate leading-tight`}
                        style={{
                          color: isSelected
                            ? THEME.inkPrimary
                            : THEME.inkSecondary,
                        }}>
                        {track.title}
                      </div>
                      {!compact && (
                        <div
                          className="text-[9.5px] truncate leading-tight mt-0.5"
                          style={{color: THEME.inkMuted}}>
                          {track.subtitle}
                        </div>
                      )}
                    </div>
                  </div>
                  <span
                    className="text-[8.5px] font-mono font-bold uppercase px-1.5 py-0.5 rounded shrink-0"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      color: isSelected ? accentColor : THEME.inkMuted,
                    }}>
                    {isSelected && isPlaying ? 'PLAYING' : track.tag}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// FLOATING AUDIO & PLAYLIST POPOVER MODAL (GAME DAY & SEASON QUICK ACCESS)
// ============================================================================

export function AudioPlayerModal({
  controller,
  accentColor = THEME.emerald,
  badgeBg = THEME.emerald,
  onClose,
}: {
  controller: MusicPlaylistController;
  accentColor?: string;
  badgeBg?: string;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Audio Settings & Music Playlist"
      data-playground-modal="true"
      data-testid="audio-player-modal"
      className="fixed inset-0 z-[70] flex items-center justify-center p-2 sm:p-4 bg-black/70 backdrop-blur-[2px]"
      onClick={onClose}>
      <div
        className="w-[calc(100vw-1rem)] max-w-md max-h-[calc(100dvh-16px)] flex flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderStrong,
          color: THEME.inkPrimary,
        }}
        onClick={(e) => e.stopPropagation()}>
        {/* Sticky Header */}
        <div
          className="px-3.5 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <div className="flex items-center gap-2 min-w-0">
            <MusicEqualizerIcon
              playing={controller.isPlaying}
              size={15}
              color={controller.isPlaying ? accentColor : THEME.inkSecondary}
            />
            <h3
              className="text-lg font-extrabold uppercase tracking-tight leading-none truncate"
              style={{fontFamily: THEME.fontDisplay}}>
              Audio &amp; Music Playlist
            </h3>
            <span
              className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase border shrink-0"
              style={{
                backgroundColor: controller.isPlaying
                  ? THEME.emeraldSoft
                  : THEME.surfaceRecessed,
                borderColor: controller.isPlaying
                  ? THEME.emeraldBorder
                  : THEME.borderHairline,
                color: controller.isPlaying ? THEME.emerald : THEME.inkMuted,
              }}>
              {controller.isPlaying ? 'Playing' : 'Paused'}
            </span>
          </div>
          <button
            type="button"
            data-testid="audio-player-modal-close"
            onClick={onClose}
            aria-label="Close Audio Player"
            className="min-w-[38px] min-h-[38px] rounded-xl border flex items-center justify-center hover:bg-[#1C2C3D] shrink-0"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
              color: THEME.inkPrimary,
            }}>
            <X size={17} />
          </button>
        </div>

        {/* Scrollable Body (Safe on 800x360 short landscape & 360x800 portrait) */}
        <div className="flex-1 min-h-0 overflow-y-auto touch-auto p-3 sm:p-3.5">
          <MusicPlayerPanel
            controller={controller}
            accentColor={accentColor}
            badgeBg={badgeBg}
            compact={false}
            testIdPrefix="modal-audio"
          />
        </div>
      </div>
    </div>
  );
}
