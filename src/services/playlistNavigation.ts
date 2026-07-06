import type { AudioFile } from '../types';
import { useAudioFilesStore } from '../store/audioFilesStore';
import { sortFiles } from '../utils/fileSort';
import { getFileSortMode } from './settings';
import { getAudioFileSize } from './filePicker';

// Shared "playlist" ordering for a category, used by BOTH the in-app prev/next
// buttons (ContentViewScreen, while the screen is open) and the lock-screen /
// notification prev/next (services/audio.ts, which works even when only the
// MiniPlayerBar is showing). Keeping it here means the two paths can never drift
// into different orderings for the same feature.

/**
 * The ready files in the same category as `audioFileId`, ordered the way the
 * category screen displays them. Async because the sort mode is persisted.
 */
export async function orderedCategoryFiles(audioFileId: number): Promise<AudioFile[]> {
  const { audioFiles } = useAudioFilesStore.getState();
  const current = audioFiles.find(f => f.id === audioFileId);
  if (!current) return [];

  const cat = current.categoryId ?? null;
  const inCat = audioFiles.filter(
    f => (f.categoryId ?? null) === cat && f.status === 'ready'
  );

  const mode = await getFileSortMode();
  const sizes = new Map<number, number>();
  if (mode === 'size') {
    for (const f of inCat) {
      try { sizes.set(f.id, f.uri ? getAudioFileSize(f.uri) : 0); } catch { sizes.set(f.id, 0); }
    }
  }
  return sortFiles(inCat, mode, sizes);
}

/**
 * Resolves the previous (-1) / next (+1) file relative to `audioFileId`, wrapping
 * around the category (it's a loop). Returns null when navigation isn't possible
 * (file not found, fewer than two files, or it would land on the same file).
 */
export async function resolveAdjacentFile(
  audioFileId: number,
  dir: 1 | -1
): Promise<AudioFile | null> {
  const ordered = await orderedCategoryFiles(audioFileId);
  if (ordered.length <= 1) return null;
  const idx = ordered.findIndex(f => f.id === audioFileId);
  if (idx < 0) return null;
  const target = ordered[(idx + dir + ordered.length) % ordered.length];
  if (target.id === audioFileId) return null;
  return target;
}
