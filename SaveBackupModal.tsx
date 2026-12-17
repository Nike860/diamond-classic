import {Check, Clock, Copy, Shield, Sparkles, X} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import type {SeasonState} from '../baseballTypes';
import {THEME} from '../constants';
import {
  BROWSER_QUICK_SLOT_IDS,
  BrowserSaveSlotMeta,
  BrowserStorageEstimate,
  CompressedBackupResult,
  copyTextToClipboard,
  CorruptedSlotMap,
  decompressBackupPayload,
  defaultSaveNameForClub,
  exportBrowserSlotRawJson,
  formatBackupByteSize,
  formatLastSavedTimestamp,
  formatStorageQuotaBytes,
  getBrowserStorageEstimate,
  getUtf8ByteLength,
  importSaveSlotFromJson,
  listIndexedDBSlots,
  loadSeasonSlotSafeAsync,
  loadSlotFromIndexedDB,
  sanitizeSaveName,
  SAVE_SLOT_IDS,
  SaveSlotId,
  SaveSlotIndex,
  saveSlotToIndexedDB,
  SCHEMA_VERSION,
  serializeCompressedBackup,
  serializeFullSchemaV12SaveJson,
} from '../saveSlotsStorage';
import {gameAudio} from '../utils/helper';

const BLOB_REVOKE_DELAY_MS = 10_000;

function isShareAbortError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as {name?: unknown}).name;
  return name === 'AbortError';
}

function DownloadSvg({size = 15}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

function UploadSvg({size = 15}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  );
}

function DatabaseSvg({size = 14}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0">
      <ellipse cx="12" cy="5" rx="9" ry="3" />
      <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
      <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
    </svg>
  );
}

function ChevronSvg({
  size = 14,
  expanded = false,
}: {
  size?: number;
  expanded?: boolean;
}) {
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
      className={`shrink-0 transition-transform duration-150 ${
        expanded ? 'rotate-180' : ''
      }`}>
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

export function SaveDiskSvg({size = 15}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0">
      <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
      <polyline points="17 21 17 13 7 13 7 21" />
      <polyline points="7 3 7 8 15 8" />
    </svg>
  );
}

export function TransferArrowsSvg({size = 15}: {size?: number}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0">
      <path d="M12 3v12" />
      <path d="m8 11 4 4 4-4" />
      <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
    </svg>
  );
}

export type BackupModalTab = 'EXPORT' | 'IMPORT' | 'SLOTS';

export interface SaveBackupModalProps {
  initialTab: BackupModalTab;
  slotIndex: SaveSlotIndex;
  corruptedSlots: CorruptedSlotMap;
  exportSeason: SeasonState | null;
  exportSaveName: string;
  exportSlotId: SaveSlotId | null;
  defaultImportSlotId?: SaveSlotId;
  onImportComplete: (payload: {
    slotId: SaveSlotId;
    season: SeasonState;
    saveName: string;
    migrated: boolean;
  }) =>
    | {ok: boolean; errorMessage?: string}
    | Promise<{ok: boolean; errorMessage?: string}>;
  onLoadFromBrowserSlot?: (payload: {
    slotId: SaveSlotId;
    season: SeasonState;
    saveName: string;
    migrated: boolean;
    backend: 'indexeddb' | 'localstorage';
    updatedAt?: string;
  }) => void;
  onSavedToBrowserSlot?: (payload: {
    slotId: SaveSlotId;
    saveName: string;
    backend: 'indexeddb' | 'localstorage';
    localIndex?: SaveSlotIndex;
    updatedAt: string;
  }) => void;
  onNotify: (message: string, tone: 'success' | 'info' | 'error') => void;
  onClose: () => void;
}

interface ExportHelperNotice {
  tone: 'info' | 'amber' | 'emerald';
  text: string;
}

export function SaveBackupModal({
  initialTab,
  slotIndex,
  corruptedSlots,
  exportSeason,
  exportSaveName,
  exportSlotId,
  defaultImportSlotId,
  onImportComplete,
  onLoadFromBrowserSlot,
  onSavedToBrowserSlot,
  onNotify,
  onClose,
}: SaveBackupModalProps) {
  const populatedSlotIds = useMemo(
    () =>
      SAVE_SLOT_IDS.filter(
        (id) => slotIndex[id] !== null && !corruptedSlots[id],
      ),
    [slotIndex, corruptedSlots],
  );

  const [activeTab, setActiveTab] = useState<BackupModalTab>(() => {
    if (
      initialTab === 'EXPORT' &&
      !exportSeason &&
      populatedSlotIds.length === 0
    ) {
      return 'IMPORT';
    }
    return initialTab;
  });

  // --- EXPORT STATE ---
  const [selectedExportSlotId, setSelectedExportSlotId] =
    useState<SaveSlotId | null>(
      () => exportSlotId ?? populatedSlotIds[0] ?? null,
    );
  const [compactBackupEnabled, setCompactBackupEnabled] = useState(false);
  const [compressedBundles, setCompressedBundles] = useState<{
    full: CompressedBackupResult;
    compact: CompressedBackupResult;
  } | null>(null);
  const [isCompressing, setIsCompressing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportHelperNotice, setExportHelperNotice] =
    useState<ExportHelperNotice | null>(null);
  const [copiedExportJson, setCopiedExportJson] = useState(false);
  const exportCopyTimerRef = useRef<number | null>(null);
  const [showRawJsonViewer, setShowRawJsonViewer] = useState(false);
  const [rawJsonText, setRawJsonText] = useState<string | null>(null);
  const [rawJsonSelectedFlash, setRawJsonSelectedFlash] = useState(false);
  const rawJsonSelectTimerRef = useRef<number | null>(null);
  const rawJsonTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // --- IMPORT STATE (SINGLE .JSON FILE PICKER) ---
  const [targetSlotId, setTargetSlotId] = useState<SaveSlotId>(() => {
    if (defaultImportSlotId) return defaultImportSlotId;
    const firstEmpty = SAVE_SLOT_IDS.find(
      (id) => slotIndex[id] === null && !corruptedSlots[id],
    );
    if (firstEmpty) return firstEmpty;
    const firstCorrupted = SAVE_SLOT_IDS.find((id) => corruptedSlots[id]);
    return firstCorrupted ?? exportSlotId ?? 1;
  });
  const [importCustomName, setImportCustomName] = useState('');
  const [importFileName, setImportFileName] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // --- INDEXEDDB BROWSER SAVE SLOTS STATE ---
  const [browserSlots, setBrowserSlots] = useState<
    Record<SaveSlotId, BrowserSaveSlotMeta | null>
  >({
    1: null,
    2: null,
    3: null,
    4: null,
    5: null,
  });
  const [indexedDBAvailable, setIndexedDBAvailable] = useState<boolean>(true);
  const [isLoadingBrowserSlots, setIsLoadingBrowserSlots] = useState(false);
  const [busyBrowserSlotId, setBusyBrowserSlotId] = useState<SaveSlotId | null>(
    null,
  );
  const [copyingBrowserSlotId, setCopyingBrowserSlotId] =
    useState<SaveSlotId | null>(null);
  const [copiedBrowserSlots, setCopiedBrowserSlots] = useState<
    Partial<Record<SaveSlotId, boolean>>
  >({});
  const browserSlotCopyTimersRef = useRef<Partial<Record<SaveSlotId, number>>>(
    {},
  );
  const [browserSlotNotice, setBrowserSlotNotice] = useState<{
    tone: 'emerald' | 'amber' | 'crimson';
    text: string;
  } | null>(null);
  const [storageEstimate, setStorageEstimate] =
    useState<BrowserStorageEstimate | null>(null);

  const refreshStorageEstimate = useCallback(async () => {
    const est = await getBrowserStorageEstimate();
    setStorageEstimate(est.supported ? est : null);
  }, []);

  useEffect(() => {
    void refreshStorageEstimate();
  }, [refreshStorageEstimate, slotIndex]);

  useEffect(() => {
    return () => {
      if (exportCopyTimerRef.current !== null) {
        window.clearTimeout(exportCopyTimerRef.current);
        exportCopyTimerRef.current = null;
      }
      if (rawJsonSelectTimerRef.current !== null) {
        window.clearTimeout(rawJsonSelectTimerRef.current);
        rawJsonSelectTimerRef.current = null;
      }
      for (const timerId of Object.values(browserSlotCopyTimersRef.current)) {
        if (typeof timerId === 'number') {
          window.clearTimeout(timerId);
        }
      }
      browserSlotCopyTimersRef.current = {};
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const refreshBrowserSlots = useCallback(async () => {
    setIsLoadingBrowserSlots(true);
    try {
      const res = await listIndexedDBSlots(BROWSER_QUICK_SLOT_IDS);
      setBrowserSlots(res.slots);
      setIndexedDBAvailable(res.indexedDBAvailable);
    } catch {
      setIndexedDBAvailable(false);
    } finally {
      setIsLoadingBrowserSlots(false);
    }
  }, []);

  useEffect(() => {
    void refreshBrowserSlots();
  }, [refreshBrowserSlots, slotIndex]);

  const [loadedExportSource, setLoadedExportSource] = useState<{
    season: SeasonState;
    saveName: string;
    slotId: SaveSlotId | null;
  } | null>(() =>
    exportSeason &&
    (selectedExportSlotId === exportSlotId || selectedExportSlotId === null)
      ? {
          season: exportSeason,
          saveName: exportSaveName,
          slotId: exportSlotId,
        }
      : null,
  );
  const [isLoadingExportSource, setIsLoadingExportSource] = useState(false);

  useEffect(() => {
    if (
      exportSeason &&
      (selectedExportSlotId === exportSlotId || selectedExportSlotId === null)
    ) {
      setLoadedExportSource({
        season: exportSeason,
        saveName: exportSaveName,
        slotId: exportSlotId,
      });
      setIsLoadingExportSource(false);
      return;
    }

    if (selectedExportSlotId === null) {
      setLoadedExportSource(null);
      setIsLoadingExportSource(false);
      return;
    }

    let cancelled = false;
    setIsLoadingExportSource(true);
    const targetId = selectedExportSlotId;

    void (async () => {
      const loaded = await loadSeasonSlotSafeAsync(targetId);
      if (cancelled) return;
      if (loaded.ok && loaded.season) {
        const meta = slotIndex[targetId];
        setLoadedExportSource({
          season: loaded.season,
          saveName: meta?.saveName ?? `Franchise Slot ${targetId}`,
          slotId: targetId,
        });
      } else {
        setLoadedExportSource(null);
      }
      setIsLoadingExportSource(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [
    exportSeason,
    exportSaveName,
    exportSlotId,
    selectedExportSlotId,
    slotIndex,
  ]);

  const resolvedExportSource = loadedExportSource;

  // Pre-compute full & compact DLZ1 compressed .json backups asynchronously
  useEffect(() => {
    if (activeTab !== 'EXPORT' || !resolvedExportSource) {
      setCompressedBundles(null);
      setIsCompressing(false);
      return;
    }

    let cancelled = false;
    setIsCompressing(true);

    const run = async () => {
      try {
        const [full, compact] = await Promise.all([
          serializeCompressedBackup(
            resolvedExportSource.season,
            resolvedExportSource.saveName,
            {compact: false},
          ),
          serializeCompressedBackup(
            resolvedExportSource.season,
            resolvedExportSource.saveName,
            {compact: true},
          ),
        ]);
        if (!cancelled) {
          setCompressedBundles({full, compact});
          setIsCompressing(false);
        }
      } catch {
        if (!cancelled) {
          setCompressedBundles(null);
          setIsCompressing(false);
        }
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [activeTab, resolvedExportSource]);

  useEffect(() => {
    setExportHelperNotice(null);
  }, [compactBackupEnabled, selectedExportSlotId]);

  useEffect(() => {
    setRawJsonText(null);
    setShowRawJsonViewer(false);
    setCopiedExportJson(false);
    setRawJsonSelectedFlash(false);
    if (exportCopyTimerRef.current !== null) {
      window.clearTimeout(exportCopyTimerRef.current);
      exportCopyTimerRef.current = null;
    }
  }, [resolvedExportSource]);

  const activeBundle = compressedBundles
    ? compactBackupEnabled
      ? compressedBundles.compact
      : compressedBundles.full
    : null;

  const activeDownloadByteSize =
    activeBundle?.downloadByteSize ?? activeBundle?.compressedByteSize ?? 0;
  const activeFormattedSize =
    activeBundle?.downloadFormattedSize ??
    activeBundle?.compressedFormattedSize ??
    formatBackupByteSize(activeDownloadByteSize);
  const activeRawByteSize = activeBundle?.rawByteSize ?? 0;
  const activeRawFormattedSize =
    activeBundle?.rawFormattedSize ?? formatBackupByteSize(activeRawByteSize);
  const activeFilename =
    activeBundle?.filename ?? `Diamond_Ledger_v${SCHEMA_VERSION}.json`;
  const compressionSavedPct =
    activeBundle?.isCompressed && activeRawByteSize > 0
      ? Math.max(
          0,
          Math.round(
            ((activeRawByteSize - activeDownloadByteSize) / activeRawByteSize) *
              100,
          ),
        )
      : 0;

  const fullDownloadByteSize =
    compressedBundles?.full.downloadByteSize ??
    compressedBundles?.full.compressedByteSize ??
    0;
  const compactDownloadByteSize =
    compressedBundles?.compact.downloadByteSize ??
    compressedBundles?.compact.compressedByteSize ??
    0;
  const compactSavedBytes = Math.max(
    0,
    fullDownloadByteSize - compactDownloadByteSize,
  );
  const compactSavedPct =
    fullDownloadByteSize > 0
      ? Math.round((compactSavedBytes / fullDownloadByteSize) * 100)
      : 0;

  // --- SINGLE-FILE .JSON EXPORT HANDLER (Mobile Share Sheet -> Desktop Hidden <a download>) ---

  const handleDownloadOrShareJson = async () => {
    if (
      isCompressing ||
      isExporting ||
      !activeBundle?.ok ||
      !activeBundle.downloadJson
    ) {
      gameAudio.playErrorBuzz();
      onNotify(
        activeBundle?.errorMessage ??
          'Backup is still preparing — try again in a moment.',
        'error',
      );
      return;
    }

    setIsExporting(true);
    const wrapperJson = activeBundle.downloadJson;
    const filename = activeFilename;

    try {
      // 1. Mobile Native Share Sheet first (Save to Files / Google Drive / Email without leaving iframe)
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        typeof File !== 'undefined'
      ) {
        try {
          const saveFile = new File([wrapperJson], filename, {
            type: 'application/json',
          });
          if (navigator.canShare({files: [saveFile]})) {
            await navigator.share({
              files: [saveFile],
              title: filename,
            });
            setExportHelperNotice({
              tone: 'emerald',
              text: `Shared ${filename} (${activeFormattedSize}) via your device share sheet.`,
            });
            gameAudio.playConfirmSelect();
            onNotify(`Shared backup (${filename})`, 'success');
            return;
          }
        } catch (err) {
          if (isShareAbortError(err)) {
            return;
          }
          // Fall through cleanly to hidden <a download> fallback
        }
      }

      // 2. Desktop / fallback: Hidden <a download> (NEVER opens blob: URLs in a new tab/window)
      const blob = new Blob([wrapperJson], {type: 'application/json'});
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = filename;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => {
        try {
          URL.revokeObjectURL(objectUrl);
        } catch {
          // Ignore revoke failure
        }
      }, BLOB_REVOKE_DELAY_MS);

      setExportHelperNotice({
        tone: 'emerald',
        text: `Downloaded ${filename} (${activeFormattedSize}). Keep this .json file safe to restore on any device.`,
      });
      gameAudio.playConfirmSelect();
      onNotify(
        `Exported ${compactBackupEnabled ? 'compact ' : ''}save (${filename} · ${activeFormattedSize})`,
        'success',
      );
    } catch {
      gameAudio.playErrorBuzz();
      onNotify(
        'Could not export save file in this browser. Try saving to Browser Slots (IndexedDB) instead.',
        'error',
      );
    } finally {
      setIsExporting(false);
    }
  };

  // --- COPY FULL SCHEMA V12 JSON & RAW JSON VIEWER HANDLERS ---

  const getOrBuildExportRawJson = useCallback((): string | null => {
    if (!resolvedExportSource) return null;
    if (rawJsonText !== null) return rawJsonText;
    const serialized = serializeFullSchemaV12SaveJson(
      resolvedExportSource.season,
      resolvedExportSource.saveName,
    );
    setRawJsonText(serialized);
    return serialized;
  }, [resolvedExportSource, rawJsonText]);

  const handleCopyExportJson = async () => {
    const json = getOrBuildExportRawJson();
    if (!json) {
      gameAudio.playErrorBuzz();
      onNotify('No franchise save selected to copy.', 'error');
      return;
    }

    const copied = await copyTextToClipboard(json);
    if (copied) {
      if (exportCopyTimerRef.current !== null) {
        window.clearTimeout(exportCopyTimerRef.current);
      }
      setCopiedExportJson(true);
      exportCopyTimerRef.current = window.setTimeout(() => {
        setCopiedExportJson(false);
        exportCopyTimerRef.current = null;
      }, 2000);
      const sizeLabel = formatBackupByteSize(getUtf8ByteLength(json));
      setExportHelperNotice({
        tone: 'emerald',
        text: `Copied full Schema v${SCHEMA_VERSION} JSON (${sizeLabel}) to your clipboard.`,
      });
      gameAudio.playConfirmSelect();
      onNotify(`Copied Schema v${SCHEMA_VERSION} JSON (${sizeLabel})`, 'success');
    } else {
      setShowRawJsonViewer(true);
      setExportHelperNotice({
        tone: 'amber',
        text: 'Clipboard access was blocked by this browser. The Raw JSON viewer below has been opened — tap Select All and copy manually.',
      });
      gameAudio.playErrorBuzz();
      onNotify(
        'Clipboard blocked — use Select All in Raw JSON below.',
        'info',
      );
    }
  };

  const handleToggleRawJsonViewer = () => {
    gameAudio.playCrispClick();
    if (!showRawJsonViewer) {
      getOrBuildExportRawJson();
      setShowRawJsonViewer(true);
    } else {
      setShowRawJsonViewer(false);
    }
  };

  const handleSelectAllRawJson = () => {
    const el = rawJsonTextareaRef.current;
    if (!el) return;
    el.focus();
    el.select();
    el.setSelectionRange(0, el.value.length);
    gameAudio.playCrispClick();
    if (rawJsonSelectTimerRef.current !== null) {
      window.clearTimeout(rawJsonSelectTimerRef.current);
    }
    setRawJsonSelectedFlash(true);
    rawJsonSelectTimerRef.current = window.setTimeout(() => {
      setRawJsonSelectedFlash(false);
      rawJsonSelectTimerRef.current = null;
    }, 1500);
  };

  // --- SINGLE-FILE .JSON IMPORT HANDLER (READ -> DECOMPRESS -> HYDRATE -> LOAD IMMEDIATELY) ---

  const handleFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || isImporting) return;

    setImportError(null);
    setImportFileName(file.name);
    setIsImporting(true);

    try {
      const rawText =
        typeof file.text === 'function'
          ? await file.text()
          : await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () =>
                resolve(typeof reader.result === 'string' ? reader.result : '');
              reader.onerror = () =>
                reject(new Error('Could not read the selected save file.'));
              reader.readAsText(file);
            });

      const decompressedJson = await decompressBackupPayload(rawText);
      const parsed = importSaveSlotFromJson(decompressedJson);

      if (!parsed.season) {
        const msg =
          parsed.errorMessage ??
          'Invalid save file. Choose a valid Diamond Ledger .json franchise backup.';
        setImportError(msg);
        gameAudio.playErrorBuzz();
        onNotify(msg, 'error');
        return;
      }

      const team = parsed.season.teams[parsed.season.userTeamId];
      const fallbackName = team
        ? defaultSaveNameForClub(team.city, team.mascot)
        : `Franchise Slot ${targetSlotId}`;
      const finalName = sanitizeSaveName(
        importCustomName.trim() || parsed.extractedSaveName || fallbackName,
        fallbackName,
      );

      const res = await onImportComplete({
        slotId: targetSlotId,
        season: parsed.season,
        saveName: finalName,
        migrated: parsed.migrated,
      });

      if (!res.ok) {
        const errMsg =
          res.errorMessage ??
          'Failed to save imported franchise into browser storage.';
        setImportError(errMsg);
        gameAudio.playErrorBuzz();
        return;
      }

      onClose();
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Could not read or decompress the selected .json save file.';
      setImportError(msg);
      gameAudio.playErrorBuzz();
      onNotify(msg, 'error');
    } finally {
      setIsImporting(false);
    }
  };

  // --- BROWSER SAVE SLOTS (INDEXEDDB) HANDLERS ---

  const handleSaveToBrowserSlot = async (slotId: SaveSlotId) => {
    if (!exportSeason || busyBrowserSlotId !== null) return;
    setBusyBrowserSlotId(slotId);
    setBrowserSlotNotice(null);

    try {
      const club =
        exportSeason.teams[exportSeason.userTeamId] ??
        Object.values(exportSeason.teams)[0];
      const saveLabel = sanitizeSaveName(
        exportSaveName,
        club
          ? defaultSaveNameForClub(club.city, club.mascot)
          : `Franchise Slot ${slotId}`,
      );
      const res = await saveSlotToIndexedDB(slotId, exportSeason, saveLabel);
      if (res.ok && res.meta) {
        setBrowserSlots((prev) => ({
          ...prev,
          [slotId]: res.meta!,
        }));
        const backendLabel =
          res.backend === 'indexeddb' ? 'IndexedDB' : 'localStorage fallback';
        const msg = `Saved "${res.meta.saveName}" to Browser Slot #${slotId} (${backendLabel} · ${formatBackupByteSize(res.meta.sizeBytes)})!`;
        setBrowserSlotNotice({tone: 'emerald', text: msg});
        gameAudio.playConfirmSelect();
        onSavedToBrowserSlot?.({
          slotId,
          saveName: res.meta.saveName,
          backend: res.backend,
          localIndex: res.localIndex,
          updatedAt: res.meta.updatedAt,
        });
        onNotify(`Saved to Browser Slot #${slotId} (${backendLabel})`, 'success');
        void refreshStorageEstimate();
      } else {
        const errMsg =
          res.errorMessage ??
          `Could not save to Browser Slot #${slotId}. Use Download / Share Save (.json) instead.`;
        setBrowserSlotNotice({tone: 'crimson', text: errMsg});
        gameAudio.playErrorBuzz();
        onNotify(errMsg, 'error');
      }
    } finally {
      setBusyBrowserSlotId(null);
    }
  };

  const handleLoadFromBrowserSlotClick = async (slotId: SaveSlotId) => {
    if (busyBrowserSlotId !== null) return;
    setBusyBrowserSlotId(slotId);
    setBrowserSlotNotice(null);

    try {
      const res = await loadSlotFromIndexedDB(slotId);
      if (!res.ok || !res.season) {
        const errMsg =
          res.errorMessage ?? `Browser Slot #${slotId} could not be loaded.`;
        setBrowserSlotNotice({tone: 'crimson', text: errMsg});
        gameAudio.playErrorBuzz();
        onNotify(errMsg, 'error');
        return;
      }

      const team = res.season.teams[res.season.userTeamId];
      const fallbackName = team
        ? defaultSaveNameForClub(team.city, team.mascot)
        : `Franchise Slot ${slotId}`;
      const finalName = sanitizeSaveName(
        res.saveName || fallbackName,
        fallbackName,
      );

      if (onLoadFromBrowserSlot) {
        onLoadFromBrowserSlot({
          slotId,
          season: res.season,
          saveName: finalName,
          migrated: res.migrated,
          backend: res.backend ?? 'indexeddb',
          updatedAt: res.updatedAt,
        });
      } else {
        await onImportComplete({
          slotId,
          season: res.season,
          saveName: finalName,
          migrated: res.migrated,
        });
      }
      onClose();
    } finally {
      setBusyBrowserSlotId(null);
    }
  };

  const handleCopyBrowserSlotJson = async (slotId: SaveSlotId) => {
    if (busyBrowserSlotId !== null || copyingBrowserSlotId !== null) return;
    setCopyingBrowserSlotId(slotId);
    setBrowserSlotNotice(null);

    try {
      const rawJson = await exportBrowserSlotRawJson(slotId);
      if (!rawJson) {
        const errMsg = `Browser Slot #${slotId} could not be read for JSON copy.`;
        setBrowserSlotNotice({tone: 'crimson', text: errMsg});
        gameAudio.playErrorBuzz();
        onNotify(errMsg, 'error');
        return;
      }

      const copied = await copyTextToClipboard(rawJson);
      if (copied) {
        const prevTimer = browserSlotCopyTimersRef.current[slotId];
        if (typeof prevTimer === 'number') {
          window.clearTimeout(prevTimer);
        }
        setCopiedBrowserSlots((prev) => ({...prev, [slotId]: true}));
        browserSlotCopyTimersRef.current[slotId] = window.setTimeout(() => {
          setCopiedBrowserSlots((prev) => ({...prev, [slotId]: false}));
          delete browserSlotCopyTimersRef.current[slotId];
        }, 2000);

        const sizeLabel = formatBackupByteSize(getUtf8ByteLength(rawJson));
        const msg = `Copied full Schema v${SCHEMA_VERSION} JSON from Browser Slot #${slotId} (${sizeLabel}) — active session untouched.`;
        setBrowserSlotNotice({tone: 'emerald', text: msg});
        gameAudio.playConfirmSelect();
        onNotify(
          `Copied Slot #${slotId} Schema v${SCHEMA_VERSION} JSON (${sizeLabel})`,
          'success',
        );
      } else {
        const errMsg = `Clipboard access was blocked for Slot #${slotId}. Use the Export tab's View / Select Raw JSON box to copy manually.`;
        setBrowserSlotNotice({tone: 'amber', text: errMsg});
        gameAudio.playErrorBuzz();
        onNotify(
          'Clipboard blocked — try View / Select Raw JSON in Export tab.',
          'info',
        );
      }
    } catch {
      const errMsg = `Could not serialize Browser Slot #${slotId} JSON.`;
      setBrowserSlotNotice({tone: 'crimson', text: errMsg});
      gameAudio.playErrorBuzz();
      onNotify(errMsg, 'error');
    } finally {
      setCopyingBrowserSlotId(null);
    }
  };

  // --- DERIVED DISPLAY VALUES ---

  const selectedSlotMeta = slotIndex[targetSlotId];
  const selectedSlotCorrupted = corruptedSlots[targetSlotId];

  const exportClubFallback = resolvedExportSource
    ? (() => {
        const st = resolvedExportSource.season;
        const team = st.teams[st.userTeamId] ?? Object.values(st.teams)[0];
        return {
          name:
            resolvedExportSource.saveName ||
            (team
              ? defaultSaveNameForClub(team.city, team.mascot)
              : 'Diamond Ledger Save'),
          clubName: team ? `${team.city} ${team.mascot}` : 'PLB Franchise',
          year: st.year,
          record: team ? `${team.wins}-${team.losses}` : '0-0',
        };
      })()
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Export and Import Franchise Save"
      data-playground-modal="true"
      data-testid="save-backup-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-[2px]"
      onClick={onClose}>
      <div
        className="w-[calc(100vw-1rem)] max-w-2xl max-h-[calc(100dvh-16px)] flex flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: THEME.cardBg,
          borderColor: THEME.borderStrong,
          color: THEME.inkPrimary,
        }}
        onClick={(e) => e.stopPropagation()}>
        {/* Non-Scrolling Header */}
        <div
          className="px-3.5 sm:px-5 py-2.5 sm:py-3 [@media(max-height:450px)]:py-2 border-b flex items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-8 h-8 rounded-xl border flex items-center justify-center shrink-0"
              style={{
                backgroundColor: THEME.infoBg,
                borderColor: THEME.infoBorder,
                color: THEME.infoText,
              }}>
              <TransferArrowsSvg size={16} />
            </div>
            <div className="min-w-0">
              <h2
                className="text-base sm:text-xl font-extrabold uppercase tracking-tight leading-tight truncate"
                style={{fontFamily: THEME.fontDisplay}}>
                Export &amp; Import Franchise Save
              </h2>
              <p
                className="text-[11px] font-mono truncate [@media(max-height:450px)]:hidden"
                style={{color: THEME.inkSecondary}}>
                Single-File .json Backup · IndexedDB Browser Slots · Schema v
                {SCHEMA_VERSION}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="backup-modal-close-btn"
            onClick={onClose}
            aria-label="Close Save Backup Modal"
            className="min-w-[38px] min-h-[38px] rounded-xl border flex items-center justify-center hover:bg-[#1C2C3D] shrink-0"
            style={{
              backgroundColor: THEME.surfaceRecessed,
              borderColor: THEME.borderHairline,
              color: THEME.inkPrimary,
            }}>
            <X size={18} />
          </button>
        </div>

        {/* 3-Tab Mode Switcher: Export | Import | Browser Slots */}
        <div
          className="px-3 sm:px-5 py-2 [@media(max-height:450px)]:py-1.5 border-b grid grid-cols-3 gap-1.5 shrink-0"
          style={{
            backgroundColor: THEME.surfaceRecessed,
            borderColor: THEME.borderHairline,
          }}>
          <button
            type="button"
            data-testid="backup-tab-export"
            onClick={() => {
              gameAudio.playCrispClick();
              setActiveTab('EXPORT');
            }}
            className="min-h-[40px] px-2 sm:px-3 rounded-xl border text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            style={{
              backgroundColor:
                activeTab === 'EXPORT' ? THEME.emerald : THEME.cardBg,
              color: activeTab === 'EXPORT' ? '#0A1118' : THEME.inkSecondary,
              borderColor:
                activeTab === 'EXPORT' ? THEME.emerald : THEME.borderHairline,
            }}>
            <DownloadSvg size={13} />
            <span>Export</span>
          </button>

          <button
            type="button"
            data-testid="backup-tab-import"
            onClick={() => {
              gameAudio.playCrispClick();
              setActiveTab('IMPORT');
            }}
            className="min-h-[40px] px-2 sm:px-3 rounded-xl border text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            style={{
              backgroundColor:
                activeTab === 'IMPORT' ? '#38BDF8' : THEME.cardBg,
              color: activeTab === 'IMPORT' ? '#0A1118' : THEME.inkSecondary,
              borderColor:
                activeTab === 'IMPORT' ? '#38BDF8' : THEME.borderHairline,
            }}>
            <UploadSvg size={13} />
            <span>Import</span>
          </button>

          <button
            type="button"
            data-testid="backup-tab-slots"
            onClick={() => {
              gameAudio.playCrispClick();
              setActiveTab('SLOTS');
              void refreshBrowserSlots();
            }}
            className="min-h-[40px] px-2 sm:px-3 rounded-xl border text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            style={{
              backgroundColor:
                activeTab === 'SLOTS' ? THEME.gold : THEME.cardBg,
              color: activeTab === 'SLOTS' ? '#0A1118' : THEME.inkSecondary,
              borderColor:
                activeTab === 'SLOTS' ? THEME.gold : THEME.borderHairline,
            }}>
            <DatabaseSvg size={13} />
            <span>Browser Slots</span>
          </button>
        </div>

        {/* Scrollable Middle Body */}
        <div className="flex-1 min-h-0 overflow-y-auto touch-auto p-3.5 sm:p-5 [@media(max-height:450px)]:p-2.5 space-y-3 [@media(max-height:450px)]:space-y-2">
          {activeTab === 'EXPORT' ? (
            <>
              {/* Slot Picker when opened from Season Selector with multiple saves */}
              {!exportSeason && populatedSlotIds.length > 0 && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="export-slot-select"
                    className="text-[10px] font-mono font-bold uppercase tracking-widest"
                    style={{color: THEME.inkSecondary}}>
                    Select Save Slot to Export
                  </label>
                  <select
                    id="export-slot-select"
                    value={selectedExportSlotId ?? ''}
                    onChange={(e) => {
                      const val = Number(e.target.value) as SaveSlotId;
                      setSelectedExportSlotId(val);
                    }}
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border text-xs sm:text-sm font-semibold"
                    style={{
                      backgroundColor: THEME.paperBg,
                      borderColor: THEME.borderStrong,
                      color: THEME.inkPrimary,
                    }}>
                    {populatedSlotIds.map((id) => {
                      const m = slotIndex[id]!;
                      return (
                        <option key={id} value={id}>
                          Slot #{id} — {m.saveName} ({m.teamName}, {m.seasonYear}{' '}
                          · {m.wins}-{m.losses})
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}

              {resolvedExportSource && exportClubFallback ? (
                <>
                  {/* SLOT #X BACKUP READY Summary Card */}
                  <div
                    data-testid="backup-summary-card"
                    className="rounded-xl border p-3.5 space-y-2"
                    style={{
                      backgroundColor: THEME.surfaceRecessed,
                      borderColor: THEME.emeraldBorder,
                    }}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="text-[10px] font-mono font-bold uppercase tracking-widest"
                            style={{color: THEME.emerald}}>
                            {resolvedExportSource.slotId
                              ? `Slot #${resolvedExportSource.slotId} Backup Ready`
                              : 'Active Franchise Backup Ready'}
                          </span>
                          {activeBundle?.isCompressed && (
                            <span
                              data-testid="backup-dlz1-badge"
                              className="px-1.5 py-0.5 rounded font-mono text-[9px] font-extrabold uppercase tracking-wider border"
                              style={{
                                backgroundColor: THEME.emeraldSoft,
                                borderColor: THEME.emeraldBorder,
                                color: THEME.emerald,
                              }}>
                              DLZ1 Gzip
                            </span>
                          )}
                          {compactBackupEnabled && (
                            <span
                              data-testid="backup-compact-active-badge"
                              className="px-1.5 py-0.5 rounded font-mono text-[9px] font-extrabold uppercase tracking-wider border"
                              style={{
                                backgroundColor: THEME.infoBg,
                                borderColor: THEME.infoBorder,
                                color: THEME.infoText,
                              }}>
                              Compact
                            </span>
                          )}
                        </div>
                        <div
                          className="text-base sm:text-lg font-extrabold uppercase tracking-tight truncate mt-0.5"
                          style={{fontFamily: THEME.fontDisplay}}>
                          {activeBundle?.envelope?.slotMeta.name ??
                            exportClubFallback.name}
                        </div>
                      </div>
                      <span
                        data-testid="backup-live-size-badge"
                        className="px-2.5 py-1 rounded-lg border font-mono text-[11px] font-bold tabular-nums shrink-0"
                        style={{
                          backgroundColor: THEME.cardBg,
                          borderColor: THEME.borderHairline,
                          color: THEME.inkPrimary,
                        }}>
                        {isCompressing
                          ? `v${SCHEMA_VERSION} · Compressing…`
                          : `v${activeBundle?.envelope?.schemaVersion ?? SCHEMA_VERSION} · ${activeFormattedSize}`}
                      </span>
                    </div>

                    <div
                      className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-mono tabular-nums"
                      style={{color: THEME.inkSecondary}}>
                      <span style={{color: THEME.inkPrimary}}>
                        {activeBundle?.envelope?.slotMeta.clubName ??
                          exportClubFallback.clubName}
                      </span>
                      <span>·</span>
                      <span>
                        Year{' '}
                        {activeBundle?.envelope?.slotMeta.year ??
                          exportClubFallback.year}
                      </span>
                      <span>·</span>
                      <span>
                        {activeBundle?.envelope?.slotMeta.record ??
                          exportClubFallback.record}
                      </span>
                      {!isCompressing && activeBundle?.isCompressed && (
                        <>
                          <span>·</span>
                          <span style={{color: THEME.emerald}}>
                            {activeFormattedSize} from {activeRawFormattedSize}
                            {compressionSavedPct > 0
                              ? ` (−${compressionSavedPct}%)`
                              : ''}
                          </span>
                        </>
                      )}
                    </div>

                    {/* Generated .json Filename Readout */}
                    <div
                      data-testid="backup-filename-readout"
                      className="rounded-lg border px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums"
                      style={{
                        backgroundColor: THEME.paperBg,
                        borderColor: THEME.borderHairline,
                      }}>
                      <span
                        className="truncate"
                        style={{color: THEME.inkPrimary}}>
                        {isCompressing ? 'Preparing file…' : activeFilename}
                      </span>
                      <span
                        className="shrink-0 font-bold"
                        style={{color: THEME.emerald}}>
                        {isCompressing ? '…' : activeFormattedSize}
                      </span>
                    </div>
                  </div>

                  {/* Primary Export Actions: Download / Share Save (.json) + Copy JSON */}
                  <div className="space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2">
                      <button
                        type="button"
                        data-testid="backup-download-json-btn"
                        disabled={
                          isCompressing || isExporting || !activeBundle?.ok
                        }
                        onClick={() => void handleDownloadOrShareJson()}
                        className="w-full min-h-[56px] px-4 py-2.5 rounded-xl font-extrabold text-sm sm:text-base flex flex-col items-center justify-center gap-0.5 transition-all hover:brightness-105 active:scale-[0.99] disabled:opacity-50 shadow-lg"
                        style={{
                          backgroundColor: THEME.emerald,
                          color: '#0A1118',
                        }}>
                        <span className="flex items-center justify-center gap-2">
                          <DownloadSvg size={17} />
                          <span>
                            {isCompressing
                              ? 'Compressing Save (.json)…'
                              : isExporting
                                ? 'Opening Share / Download…'
                                : 'Download / Share Save (.json)'}
                          </span>
                        </span>
                        {!isCompressing && activeBundle?.ok && (
                          <span className="text-[11px] font-mono font-bold opacity-85 tabular-nums truncate max-w-full">
                            {activeFilename} · {activeFormattedSize}
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        data-testid="backup-copy-json-btn"
                        onClick={() => void handleCopyExportJson()}
                        className={`w-full sm:w-auto sm:min-w-[162px] min-h-[50px] sm:min-h-[56px] px-4 py-2.5 rounded-xl border font-extrabold uppercase tracking-wide text-sm flex flex-col items-center justify-center gap-0.5 transition-all active:scale-[0.99] whitespace-nowrap ${
                          copiedExportJson
                            ? 'text-emerald-400 border-emerald-500/40 bg-emerald-500/15'
                            : 'hover:brightness-110'
                        }`}
                        style={
                          copiedExportJson
                            ? {fontFamily: THEME.fontDisplay}
                            : {
                                backgroundColor: THEME.surfaceRecessed,
                                borderColor: THEME.borderHairline,
                                color: THEME.inkPrimary,
                                fontFamily: THEME.fontDisplay,
                              }
                        }>
                        <span className="flex items-center justify-center gap-1.5 text-[15px] leading-none">
                          {copiedExportJson ? (
                            <Check size={16} className="shrink-0 text-emerald-400" />
                          ) : (
                            <Copy size={15} className="shrink-0" />
                          )}
                          <span>
                            {copiedExportJson ? 'Copied JSON!' : 'Copy JSON'}
                          </span>
                        </span>
                        <span
                          className="text-[10px] font-mono font-bold normal-case tracking-normal opacity-80"
                          style={{
                            color: copiedExportJson
                              ? '#34D399'
                              : THEME.inkSecondary,
                          }}>
                          Full Schema v{SCHEMA_VERSION}
                        </span>
                      </button>
                    </div>

                    <p
                      className="text-[11px] text-center leading-snug [@media(max-height:450px)]:hidden"
                      style={{color: THEME.inkSecondary}}>
                      On mobile, opens your device Share Sheet (Save to Files,
                      Drive, Email). On desktop, downloads the compressed{' '}
                      <code className="font-mono">.json</code> file directly — or
                      copy the full Schema v{SCHEMA_VERSION} JSON to clipboard.
                    </p>
                  </div>

                  {exportHelperNotice && (
                    <div
                      role="status"
                      data-testid="backup-export-helper-note"
                      className="rounded-xl border px-3 py-2 text-xs leading-snug font-semibold"
                      style={{
                        backgroundColor:
                          exportHelperNotice.tone === 'emerald'
                            ? THEME.emeraldSoft
                            : exportHelperNotice.tone === 'amber'
                              ? THEME.goldSoft
                              : THEME.infoBg,
                        borderColor:
                          exportHelperNotice.tone === 'emerald'
                            ? THEME.emeraldBorder
                            : exportHelperNotice.tone === 'amber'
                              ? THEME.goldBorder
                              : THEME.infoBorder,
                        color:
                          exportHelperNotice.tone === 'emerald'
                            ? THEME.emerald
                            : exportHelperNotice.tone === 'amber'
                              ? THEME.gold
                              : THEME.infoText,
                      }}>
                      {exportHelperNotice.text}
                    </div>
                  )}

                  {/* Expandable Raw JSON Viewer (Collapsed by Default) */}
                  <div
                    className="rounded-xl border overflow-hidden"
                    style={{
                      backgroundColor: THEME.headerBg,
                      borderColor: showRawJsonViewer
                        ? THEME.borderStrong
                        : THEME.borderHairline,
                    }}>
                    <button
                      type="button"
                      data-testid="backup-raw-json-toggle"
                      aria-expanded={showRawJsonViewer}
                      onClick={handleToggleRawJsonViewer}
                      className="w-full min-h-[42px] px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-white/[0.03] transition-colors">
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="text-xs sm:text-sm font-extrabold uppercase tracking-wide truncate"
                          style={{
                            fontFamily: THEME.fontDisplay,
                            color: THEME.inkPrimary,
                          }}>
                          View / Select Raw JSON
                        </span>
                        <span
                          className="text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded border shrink-0"
                          style={{
                            backgroundColor: THEME.surfaceRecessed,
                            borderColor: THEME.borderHairline,
                            color: THEME.inkSecondary,
                          }}>
                          {rawJsonText !== null
                            ? `v${SCHEMA_VERSION} · ${formatBackupByteSize(getUtf8ByteLength(rawJsonText))}`
                            : `Schema v${SCHEMA_VERSION}`}
                        </span>
                      </span>
                      <span
                        className="flex items-center gap-1 text-[10px] font-mono font-bold uppercase shrink-0"
                        style={{color: THEME.inkSecondary}}>
                        <span>{showRawJsonViewer ? 'Hide' : 'Expand'}</span>
                        <ChevronSvg size={14} expanded={showRawJsonViewer} />
                      </span>
                    </button>

                    {showRawJsonViewer && (
                      <div
                        data-testid="backup-raw-json-panel"
                        className="px-3 pb-3 pt-2 border-t space-y-2"
                        style={{borderColor: THEME.borderHairline}}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className="text-[10px] font-mono"
                            style={{color: THEME.inkSecondary}}>
                            Manual mobile fallback — tap Select All, then Copy.
                          </span>
                          <button
                            type="button"
                            data-testid="backup-raw-json-select-all-btn"
                            onClick={handleSelectAllRawJson}
                            className={`min-h-[34px] px-3 py-1 rounded-lg border text-[11px] font-extrabold uppercase tracking-wide flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                              rawJsonSelectedFlash
                                ? 'text-emerald-400 border-emerald-500/40 bg-emerald-500/15'
                                : 'hover:brightness-110'
                            }`}
                            style={
                              rawJsonSelectedFlash
                                ? undefined
                                : {
                                    backgroundColor: THEME.surfaceRecessed,
                                    borderColor: THEME.borderStrong,
                                    color: THEME.inkPrimary,
                                  }
                            }>
                            {rawJsonSelectedFlash && (
                              <Check size={12} className="shrink-0 text-emerald-400" />
                            )}
                            <span>
                              {rawJsonSelectedFlash ? 'Selected!' : 'Select All'}
                            </span>
                          </button>
                        </div>

                        <textarea
                          ref={rawJsonTextareaRef}
                          data-testid="backup-raw-json-textarea"
                          aria-label="Raw Schema v12 Franchise Save JSON"
                          value={rawJsonText ?? ''}
                          readOnly
                          spellCheck={false}
                          className="w-full h-36 max-h-44 p-2.5 rounded-lg border font-mono text-[11px] leading-relaxed resize-none select-text focus:outline-none focus:ring-1 focus:ring-emerald-400/50"
                          style={{
                            backgroundColor: '#0A1118',
                            borderColor: '#223142',
                            color: '#CBD5E1',
                          }}
                        />
                      </div>
                    )}
                  </div>

                  {/* Optional Compact Backup Toggle Card (Schema v12 Compatible) */}
                  <div
                    className="rounded-xl border p-3 flex items-start justify-between gap-3"
                    style={{
                      backgroundColor: compactBackupEnabled
                        ? 'rgba(56, 189, 248, 0.08)'
                        : THEME.headerBg,
                      borderColor: compactBackupEnabled
                        ? THEME.infoBorder
                        : THEME.borderHairline,
                    }}>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="text-xs sm:text-sm font-extrabold tracking-tight"
                          style={{color: THEME.inkPrimary}}>
                          Compact Backup
                        </span>
                        {!isCompressing && compressedBundles && (
                          <span
                            data-testid="backup-size-comparison"
                            className="text-[10px] sm:text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded border"
                            style={{
                              backgroundColor: THEME.surfaceRecessed,
                              borderColor: THEME.borderHairline,
                              color: THEME.inkSecondary,
                            }}>
                            Full {formatBackupByteSize(fullDownloadByteSize)}{' '}
                            &rarr; Compact{' '}
                            {formatBackupByteSize(compactDownloadByteSize)}
                          </span>
                        )}
                        {!isCompressing && compactSavedBytes > 0 && (
                          <span
                            className="text-[10px] font-mono font-bold tabular-nums px-1.5 py-0.5 rounded border"
                            style={{
                              backgroundColor: THEME.emeraldSoft,
                              borderColor: THEME.emeraldBorder,
                              color: THEME.emerald,
                            }}>
                            −{compactSavedPct}% smaller
                          </span>
                        )}
                      </div>
                      <p
                        className="text-[11px] leading-snug"
                        style={{color: THEME.inkSecondary}}>
                        Trims archived box scores &amp; older news/inbox logs
                        while keeping 100% of clubs, rosters, minors, stats,
                        contracts, staff, ballpark, finances, standings,
                        schedule, draft, GM career, history &amp; records
                        (Schema v{SCHEMA_VERSION}).
                      </p>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={compactBackupEnabled}
                      aria-label="Toggle Compact Backup"
                      data-testid="backup-compact-toggle"
                      onClick={() => {
                        gameAudio.playCrispClick();
                        setCompactBackupEnabled((prev) => !prev);
                      }}
                      className="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors mt-0.5 focus:outline-none"
                      style={{
                        backgroundColor: compactBackupEnabled
                          ? THEME.emerald
                          : THEME.surfaceRecessed,
                        borderColor: compactBackupEnabled
                          ? THEME.emerald
                          : THEME.borderStrong,
                      }}>
                      <span
                        aria-hidden="true"
                        className="inline-block h-5 w-5 rounded-full shadow transition-transform"
                        style={{
                          backgroundColor: compactBackupEnabled
                            ? '#0A1118'
                            : THEME.inkSecondary,
                          transform: compactBackupEnabled
                            ? 'translateX(22px)'
                            : 'translateX(3px)',
                        }}
                      />
                    </button>
                  </div>
                </>
              ) : isLoadingExportSource ? (
                <div
                  className="rounded-xl border p-5 text-center space-y-2"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderHairline,
                  }}>
                  <div
                    className="text-sm font-bold font-mono"
                    style={{color: THEME.inkSecondary}}>
                    Loading Save Slot #{selectedExportSlotId} from IndexedDB…
                  </div>
                </div>
              ) : (
                <div
                  className="rounded-xl border p-5 text-center space-y-2"
                  style={{
                    backgroundColor: THEME.surfaceRecessed,
                    borderColor: THEME.borderHairline,
                  }}>
                  <div
                    className="text-sm font-bold"
                    style={{color: THEME.inkPrimary}}>
                    No Saved Franchise Selected to Export
                  </div>
                  <p className="text-xs" style={{color: THEME.inkSecondary}}>
                    Start a season, load one from Browser Slots, or switch to
                    the Import tab to restore a{' '}
                    <code className="font-mono">.json</code> backup.
                  </p>
                </div>
              )}
            </>
          ) : activeTab === 'IMPORT' ? (
            <>
              {/* 1. Target Slot Selection (Slots 1 - 5) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="text-[10px] font-mono font-bold uppercase tracking-widest"
                    style={{color: THEME.inkSecondary}}>
                    1. Choose Target Save Slot (Slots 1–5)
                  </span>
                  <span
                    className="text-[10px] font-mono"
                    style={{color: THEME.inkMuted}}>
                    Auto-upgrades to Schema v{SCHEMA_VERSION}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-5 gap-1.5">
                  {SAVE_SLOT_IDS.map((id) => {
                    const meta = slotIndex[id];
                    const isCorrupted = corruptedSlots[id];
                    const active = targetSlotId === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        data-testid={`import-target-slot-${id}`}
                        onClick={() => {
                          gameAudio.playCrispClick();
                          setTargetSlotId(id);
                          setImportError(null);
                        }}
                        className="p-2 min-h-[50px] rounded-xl border text-left transition-colors flex flex-col justify-between"
                        style={{
                          backgroundColor: active
                            ? THEME.infoBg
                            : isCorrupted
                              ? THEME.crimsonSoft
                              : THEME.surfaceRecessed,
                          borderColor: active
                            ? THEME.infoText
                            : isCorrupted
                              ? THEME.crimsonBorder
                              : THEME.borderHairline,
                        }}>
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className="text-[11px] font-mono font-extrabold"
                            style={{
                              color: active
                                ? THEME.infoText
                                : isCorrupted
                                  ? THEME.crimson
                                  : THEME.inkPrimary,
                            }}>
                            Slot #{id}
                          </span>
                          <span
                            className="text-[9px] font-mono font-bold uppercase"
                            style={{
                              color: isCorrupted
                                ? THEME.crimson
                                : meta
                                  ? THEME.gold
                                  : THEME.emerald,
                            }}>
                            {isCorrupted
                              ? 'Corrupt'
                              : meta
                                ? meta.teamAbbr
                                : 'Empty'}
                          </span>
                        </div>
                        <div
                          className="text-[10px] truncate mt-0.5"
                          style={{color: THEME.inkSecondary}}>
                          {isCorrupted
                            ? 'Unreadable'
                            : meta
                              ? meta.saveName
                              : 'Open Slot'}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {selectedSlotMeta && !selectedSlotCorrupted && (
                  <div
                    className="rounded-xl border px-3 py-2 text-[11px] font-semibold flex items-center gap-2"
                    style={{
                      backgroundColor: THEME.goldSoft,
                      borderColor: THEME.goldBorder,
                      color: THEME.gold,
                    }}>
                    <Shield size={14} className="shrink-0" />
                    <span>
                      Overwrite Notice: Importing into Slot #{targetSlotId} will
                      replace &ldquo;{selectedSlotMeta.saveName}&rdquo; (
                      {selectedSlotMeta.teamName}, {selectedSlotMeta.wins}-
                      {selectedSlotMeta.losses}).
                    </span>
                  </div>
                )}
              </div>

              {/* 2. Optional Custom Save Name (applied immediately when file is picked) */}
              <div className="space-y-1">
                <label
                  htmlFor="import-save-name-input"
                  className="text-[10px] font-mono font-bold uppercase tracking-widest"
                  style={{color: THEME.inkSecondary}}>
                  2. Save Name (Optional — defaults to backup name)
                </label>
                <input
                  id="import-save-name-input"
                  data-testid="backup-import-name-input"
                  type="text"
                  maxLength={42}
                  value={importCustomName}
                  onChange={(e) => setImportCustomName(e.target.value)}
                  placeholder="Leave blank to keep original franchise name..."
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border text-xs sm:text-sm font-semibold focus:outline-none"
                  style={{
                    backgroundColor: THEME.paperBg,
                    borderColor: THEME.borderStrong,
                    color: THEME.inkPrimary,
                  }}
                />
              </div>

              {/* 3. Single .json Save File Picker Card */}
              <div className="space-y-2">
                <span
                  className="text-[10px] font-mono font-bold uppercase tracking-widest block"
                  style={{color: THEME.inkSecondary}}>
                  3. Select Franchise Save File (.json)
                </span>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={(e) => void handleFileSelected(e)}
                  className="hidden"
                  data-testid="backup-file-input"
                />

                <button
                  type="button"
                  data-testid="backup-upload-file-btn"
                  disabled={isImporting}
                  onClick={() => {
                    gameAudio.playCrispClick();
                    fileInputRef.current?.click();
                  }}
                  className="w-full rounded-2xl border-2 border-dashed p-5 sm:p-6 flex flex-col items-center justify-center gap-2.5 text-center transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-55"
                  style={{
                    backgroundColor: THEME.headerBg,
                    borderColor: '#38BDF8',
                  }}>
                  <div
                    className="w-12 h-12 rounded-2xl flex items-center justify-center shadow-md"
                    style={{
                      backgroundColor: '#38BDF8',
                      color: '#0A1118',
                    }}>
                    <UploadSvg size={22} />
                  </div>
                  <div className="space-y-1">
                    <div
                      className="text-base sm:text-lg font-extrabold uppercase tracking-tight"
                      style={{
                        fontFamily: THEME.fontDisplay,
                        color: THEME.inkPrimary,
                      }}>
                      {isImporting
                        ? 'Decompressing & Loading Save…'
                        : 'Select Save File (.json)'}
                    </div>
                    <p
                      className="text-xs max-w-md leading-snug"
                      style={{color: THEME.inkSecondary}}>
                      Pick your exported{' '}
                      <code className="font-mono">.json</code> file to restore
                      into Slot #{targetSlotId} and load your franchise
                      immediately.
                    </p>
                  </div>
                  <span
                    className="mt-1 px-4 py-2 min-h-[40px] rounded-xl font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2"
                    style={{
                      backgroundColor: '#38BDF8',
                      color: '#0A1118',
                    }}>
                    <UploadSvg size={15} />
                    <span>
                      {isImporting
                        ? 'Loading Franchise…'
                        : 'Select Save File (.json)'}
                    </span>
                  </span>
                  <div
                    className="text-[10px] font-mono flex flex-wrap items-center justify-center gap-1.5 pt-0.5"
                    style={{color: THEME.inkMuted}}>
                    <Sparkles size={11} />
                    <span>
                      Supports DLZ1 compressed .json &amp; legacy uncompressed
                      .json saves
                    </span>
                  </div>
                </button>

                {importFileName && !importError && isImporting && (
                  <div
                    role="status"
                    data-testid="backup-import-loading-status"
                    className="rounded-xl border px-3 py-2 text-xs font-mono font-semibold flex items-center gap-2"
                    style={{
                      backgroundColor: THEME.infoBg,
                      borderColor: THEME.infoBorder,
                      color: THEME.infoText,
                    }}>
                    <Sparkles size={13} className="shrink-0" />
                    <span className="truncate">
                      Loading {importFileName} into Slot #{targetSlotId}…
                    </span>
                  </div>
                )}

                {importError && (
                  <div
                    role="alert"
                    data-testid="backup-import-error"
                    className="rounded-xl border px-3 py-2.5 text-xs font-semibold leading-snug"
                    style={{
                      backgroundColor: THEME.crimsonSoft,
                      borderColor: THEME.crimsonBorder,
                      color: THEME.crimson,
                    }}>
                    {importError}
                  </div>
                )}
              </div>
            </>
          ) : (
            /* BROWSER SAVE SLOTS (INDEXEDDB PREFERRED + LOCALSTORAGE FALLBACK) */
            <div data-testid="browser-save-slots-panel" className="space-y-3">
              {/* Header Info Banner */}
              <div
                className="rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2"
                style={{
                  backgroundColor: THEME.headerBg,
                  borderColor: indexedDBAvailable
                    ? THEME.emeraldBorder
                    : THEME.goldBorder,
                }}>
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="text-xs sm:text-sm font-extrabold uppercase tracking-wide"
                      style={{
                        fontFamily: THEME.fontDisplay,
                        color: THEME.inkPrimary,
                      }}>
                      Browser Save Slots (IndexedDB)
                    </span>
                    <span
                      data-testid="browser-slots-backend-badge"
                      className="px-2 py-0.5 rounded-md border text-[10px] font-mono font-extrabold uppercase"
                      style={{
                        backgroundColor: indexedDBAvailable
                          ? THEME.emeraldSoft
                          : THEME.goldSoft,
                        borderColor: indexedDBAvailable
                          ? THEME.emeraldBorder
                          : THEME.goldBorder,
                        color: indexedDBAvailable ? THEME.emerald : THEME.gold,
                      }}>
                      {indexedDBAvailable
                        ? 'IndexedDB Active'
                        : 'localStorage Fallback'}
                    </span>
                  </div>
                  <p
                    className="text-[11px] leading-snug"
                    style={{color: THEME.inkSecondary}}>
                    Direct in-browser multi-slot saves with no file download
                    needed — bypasses the ~5 MB localStorage quota.
                  </p>
                </div>
              </div>

              {browserSlotNotice && (
                <div
                  role={
                    browserSlotNotice.tone === 'crimson' ? 'alert' : 'status'
                  }
                  data-testid="browser-slot-status-notice"
                  className="rounded-xl border px-3 py-2 text-xs font-semibold leading-snug"
                  style={{
                    backgroundColor:
                      browserSlotNotice.tone === 'emerald'
                        ? THEME.emeraldSoft
                        : browserSlotNotice.tone === 'amber'
                          ? THEME.goldSoft
                          : THEME.crimsonSoft,
                    borderColor:
                      browserSlotNotice.tone === 'emerald'
                        ? THEME.emeraldBorder
                        : browserSlotNotice.tone === 'amber'
                          ? THEME.goldBorder
                          : THEME.crimsonBorder,
                    color:
                      browserSlotNotice.tone === 'emerald'
                        ? THEME.emerald
                        : browserSlotNotice.tone === 'amber'
                          ? THEME.gold
                          : THEME.crimson,
                  }}>
                  {browserSlotNotice.text}
                </div>
              )}

              {/* Slot #1, Slot #2, Slot #3 Cards */}
              <div className="space-y-2">
                {BROWSER_QUICK_SLOT_IDS.map((slotId) => {
                  const meta = browserSlots[slotId];
                  const isBusy = busyBrowserSlotId === slotId;

                  return (
                    <div
                      key={slotId}
                      data-testid={`browser-slot-card-${slotId}`}
                      className="rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
                      style={{
                        backgroundColor: THEME.surfaceRecessed,
                        borderColor: meta
                          ? THEME.borderStrong
                          : THEME.borderHairline,
                      }}>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="px-2 py-0.5 rounded-md border text-[10px] font-mono font-extrabold"
                            style={{
                              backgroundColor: THEME.cardBg,
                              borderColor: THEME.borderStrong,
                              color: meta ? THEME.gold : THEME.inkMuted,
                            }}>
                            Slot #{slotId}
                          </span>
                          <span
                            className="text-sm sm:text-base font-extrabold uppercase tracking-tight truncate"
                            style={{
                              fontFamily: THEME.fontDisplay,
                              color: meta
                                ? THEME.inkPrimary
                                : THEME.inkSecondary,
                            }}>
                            {isLoadingBrowserSlots && !meta
                              ? 'Checking Slot…'
                              : meta
                                ? meta.saveName
                                : 'Empty Slot'}
                          </span>
                          {meta && (
                            <span
                              className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase border"
                              style={{
                                backgroundColor:
                                  meta.storageBackend === 'indexeddb'
                                    ? THEME.emeraldSoft
                                    : THEME.infoBg,
                                borderColor:
                                  meta.storageBackend === 'indexeddb'
                                    ? THEME.emeraldBorder
                                    : THEME.infoBorder,
                                color:
                                  meta.storageBackend === 'indexeddb'
                                    ? THEME.emerald
                                    : THEME.infoText,
                              }}>
                              {meta.storageBackend === 'indexeddb'
                                ? 'IndexedDB'
                                : 'localStorage'}
                            </span>
                          )}
                        </div>

                        {meta ? (
                          <div
                            className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums"
                            style={{color: THEME.inkSecondary}}>
                            <span
                              className="font-sans font-bold"
                              style={{color: THEME.inkPrimary}}>
                              {meta.teamName} ({meta.teamAbbr})
                            </span>
                            <span>·</span>
                            <span>Year {meta.seasonYear}</span>
                            <span>·</span>
                            <span>
                              Day {meta.currentDay} ({meta.currentDateLabel})
                            </span>
                            <span>·</span>
                            <span
                              className="font-bold"
                              style={{color: THEME.inkPrimary}}>
                              {meta.wins}–{meta.losses}
                            </span>
                            <span>·</span>
                            <span>{formatBackupByteSize(meta.sizeBytes)}</span>
                            <span>·</span>
                            <span style={{color: THEME.inkMuted}}>
                              {formatLastSavedTimestamp(meta.updatedAt)}
                            </span>
                          </div>
                        ) : (
                          <p
                            className="text-[11px] font-mono"
                            style={{color: THEME.inkMuted}}>
                            {exportSeason
                              ? 'Ready — tap Save to Slot to store your active franchise here.'
                              : 'No franchise saved in this browser slot yet.'}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {exportSeason && (
                          <button
                            type="button"
                            data-testid={`browser-slot-save-${slotId}`}
                            disabled={
                              busyBrowserSlotId !== null ||
                              copyingBrowserSlotId !== null
                            }
                            onClick={() => void handleSaveToBrowserSlot(slotId)}
                            className="flex-1 sm:flex-none min-h-[40px] px-3.5 rounded-xl font-extrabold text-xs flex items-center justify-center gap-1.5 transition-opacity hover:opacity-95 disabled:opacity-45 whitespace-nowrap"
                            style={{
                              backgroundColor: THEME.emerald,
                              color: '#0A1118',
                            }}>
                            <SaveDiskSvg size={13} />
                            <span>
                              {isBusy ? 'Saving…' : 'Save to Slot'}
                            </span>
                          </button>
                        )}

                        {meta && (
                          <button
                            type="button"
                            data-testid={`browser-slot-load-${slotId}`}
                            disabled={
                              busyBrowserSlotId !== null ||
                              copyingBrowserSlotId !== null
                            }
                            onClick={() =>
                              void handleLoadFromBrowserSlotClick(slotId)
                            }
                            className="flex-1 sm:flex-none min-h-[40px] px-3.5 rounded-xl border font-extrabold text-xs flex items-center justify-center gap-1.5 transition-colors hover:brightness-110 disabled:opacity-45 whitespace-nowrap"
                            style={{
                              backgroundColor: THEME.infoBg,
                              borderColor: THEME.infoBorder,
                              color: THEME.infoText,
                            }}>
                            <UploadSvg size={13} />
                            <span>{isBusy ? 'Loading…' : 'Load Slot'}</span>
                          </button>
                        )}

                        {meta && (() => {
                          const isCopiedSlot = Boolean(
                            copiedBrowserSlots[slotId],
                          );
                          const isCopyingSlot = copyingBrowserSlotId === slotId;
                          return (
                            <button
                              type="button"
                              data-testid={`browser-slot-copy-json-${slotId}`}
                              disabled={
                                busyBrowserSlotId !== null ||
                                copyingBrowserSlotId !== null
                              }
                              onClick={() =>
                                void handleCopyBrowserSlotJson(slotId)
                              }
                              className={`flex-1 sm:flex-none min-h-[40px] px-3 rounded-xl border font-extrabold text-xs flex items-center justify-center gap-1.5 transition-colors disabled:opacity-45 whitespace-nowrap ${
                                isCopiedSlot
                                  ? 'text-emerald-400 border-emerald-500/40 bg-emerald-500/15'
                                  : 'hover:brightness-110'
                              }`}
                              style={
                                isCopiedSlot
                                  ? undefined
                                  : {
                                      backgroundColor: THEME.cardBg,
                                      borderColor: THEME.borderStrong,
                                      color: THEME.inkPrimary,
                                    }
                              }>
                              {isCopiedSlot ? (
                                <Check
                                  size={13}
                                  className="shrink-0 text-emerald-400"
                                />
                              ) : (
                                <Copy size={13} className="shrink-0" />
                              )}
                              <span>
                                {isCopyingSlot
                                  ? 'Copying…'
                                  : isCopiedSlot
                                    ? 'Copied!'
                                    : 'Copy JSON'}
                              </span>
                            </button>
                          );
                        })()}
                      </div>
                    </div>
                  );
                })}
              </div>

              {!exportSeason && (
                <p
                  className="text-[11px] font-mono text-center"
                  style={{color: THEME.inkMuted}}>
                  Open an active franchise to enable instant &ldquo;Save to
                  Slot&rdquo; buttons above.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Non-Scrolling Sticky Footer */}
        <div
          className="px-3.5 sm:px-5 py-2.5 [@media(max-height:450px)]:py-2 border-t flex flex-wrap items-center justify-between gap-2 shrink-0"
          style={{
            backgroundColor: THEME.headerBg,
            borderColor: THEME.borderHairline,
          }}>
          <div
            className="flex flex-wrap items-center gap-1.5 text-[10px] sm:text-[11px] font-mono tabular-nums min-w-0"
            style={{color: THEME.inkSecondary}}>
            {storageEstimate && storageEstimate.quotaBytes > 0 ? (
              <span
                data-testid="backup-storage-estimate-readout"
                className="inline-flex flex-wrap items-center gap-1.5">
                <DatabaseSvg size={12} />
                <span>
                  Storage: {formatStorageQuotaBytes(storageEstimate.usageBytes)}{' '}
                  / {formatStorageQuotaBytes(storageEstimate.quotaBytes)} (
                  {storageEstimate.usagePercent > 0 &&
                  storageEstimate.usagePercent < 0.05
                    ? '<0.1'
                    : storageEstimate.usagePercent.toFixed(1)}
                  %)
                </span>
                {storageEstimate.persisted === true && (
                  <span
                    data-testid="backup-storage-persistent-badge"
                    className="px-1.5 py-0.5 rounded border text-[9px] font-mono font-extrabold uppercase tracking-wider"
                    style={{
                      backgroundColor: THEME.emeraldSoft,
                      borderColor: THEME.emeraldBorder,
                      color: THEME.emerald,
                    }}>
                    Persistent
                  </span>
                )}
              </span>
            ) : (
              <span
                className="hidden sm:inline-flex items-center gap-1.5"
                style={{color: THEME.inkMuted}}>
                <Clock size={12} />
                <span>
                  Backups store rosters, stats, staff, ballpark &amp; history
                </span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-3.5 rounded-xl border text-xs sm:text-sm font-bold hover:bg-[#1C2C3D]"
              style={{
                backgroundColor: THEME.surfaceRecessed,
                borderColor: THEME.borderStrong,
                color: THEME.inkPrimary,
              }}>
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
