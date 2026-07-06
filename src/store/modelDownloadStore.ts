import { create } from 'zustand';
import { getFreeDiskStorageAsync } from 'expo-file-system/legacy';
import {
  downloadModel, getModelInfo, getDownloadedModels,
} from '../services/transcription/models';
import {
  getSettings, setModelMirror, setWhisperModel, getMirrorBase,
  type WhisperModelName, type ModelMirror,
} from '../services/settings';
import { log } from '../utils/logger';

// ─── Global whisper-model download state ──────────────────────────────────────
// One download at a time, observable from anywhere (Home banner, Settings,
// the pre-transcription sheet). Mirror selection is automatic: probe the
// configured mirror first, fall back to the other one, and persist whichever
// works — mainland users never need to know what a "mirror" is.

export type ModelDownloadStatus = 'idle' | 'downloading' | 'done' | 'error';

interface ModelDownloadStore {
  model: WhisperModelName | null;
  status: ModelDownloadStatus;
  progress: number; // 0..1
  error: string | null;
  /**
   * Starts downloading a model. Resolves true on success. If the same model is
   * already downloading, returns the in-flight promise (so multiple callers
   * can await one download); a different model is rejected with false.
   */
  start: (model: WhisperModelName) => Promise<boolean>;
  retry: () => Promise<boolean>;
  dismiss: () => void;
}

// Extra headroom beyond the model itself: whisper decodes audio to 16 kHz WAV
// temp files, which need working space of their own.
const DISK_HEADROOM_BYTES = 150 * 1024 * 1024;

function otherMirror(m: ModelMirror): ModelMirror {
  return m === 'huggingface' ? 'hf-mirror' : 'huggingface';
}

async function probeUrl(url: string, timeoutMs: number): Promise<boolean> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method: 'HEAD', signal: ctrl.signal });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Picks a reachable mirror for the given model file. huggingface.co tends to
 * hang rather than fail fast in mainland China, so a bounded probe decides
 * before the real download starts. Persists a flip so the next download (and
 * the Settings advanced section) uses the working mirror.
 */
async function resolveWorkingMirror(model: WhisperModelName): Promise<ModelMirror | null> {
  const { modelMirror } = await getSettings();
  const fileName = getModelInfo(model).fileName;
  if (await probeUrl(`${getMirrorBase(modelMirror)}/${fileName}`, 6000)) return modelMirror;
  const fallback = otherMirror(modelMirror);
  if (await probeUrl(`${getMirrorBase(fallback)}/${fileName}`, 6000)) {
    log.info('models', `mirror ${modelMirror} unreachable, switching to ${fallback}`);
    await setModelMirror(fallback);
    return fallback;
  }
  return null;
}

let inFlight: Promise<boolean> | null = null;

export const useModelDownloadStore = create<ModelDownloadStore>((set, get) => {
  const run = async (model: WhisperModelName): Promise<boolean> => {
    set({ model, status: 'downloading', progress: 0, error: null });
    try {
      const info = getModelInfo(model);

      let free = Number.POSITIVE_INFINITY;
      try { free = await getFreeDiskStorageAsync(); } catch { /* API unavailable → skip check */ }
      if (free < info.sizeMB * 1024 * 1024 + DISK_HEADROOM_BYTES) {
        throw new Error(`手机存储空间不足(模型需约 ${info.sizeMB} MB,另需少量工作空间),请先清理空间再试。`);
      }

      const mirror = await resolveWorkingMirror(model);
      if (!mirror) throw new Error('无法连接下载服务器,请检查网络后重试。');

      const hadModels = (await getDownloadedModels()).length > 0;
      try {
        await downloadModel(model, f => set({ progress: f }));
      } catch (e) {
        // The probe passed but the transfer died — try the other mirror once.
        log.warn('models', `download via ${mirror} failed, retrying on the other mirror`, e);
        await setModelMirror(otherMirror(mirror));
        set({ progress: 0 });
        await downloadModel(model, f => set({ progress: f }));
      }

      // First model on the device becomes the active one automatically.
      if (!hadModels) await setWhisperModel(model);

      set({ status: 'done', progress: 1 });
      return true;
    } catch (e) {
      const message = e instanceof Error ? e.message : '下载失败,请检查网络后重试。';
      log.error('models', `model download failed: ${message}`);
      set({ status: 'error', error: message });
      return false;
    }
  };

  return {
    model: null,
    status: 'idle',
    progress: 0,
    error: null,

    start: (model) => {
      if (inFlight) {
        return get().model === model ? inFlight : Promise.resolve(false);
      }
      inFlight = run(model).finally(() => { inFlight = null; });
      return inFlight;
    },

    retry: () => {
      const model = get().model;
      if (!model) return Promise.resolve(false);
      return get().start(model);
    },

    dismiss: () => set({ model: null, status: 'idle', progress: 0, error: null }),
  };
});
