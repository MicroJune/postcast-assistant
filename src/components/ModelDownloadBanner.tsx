import React, { useEffect, useMemo } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Palette } from '../constants/colors';
import { useTheme } from '../theme/ThemeProvider';
import { useModelDownloadStore } from '../store/modelDownloadStore';
import { useAudioFilesStore } from '../store/audioFilesStore';
import { transcribeAndSave } from '../services/transcription';

// ─── Model download status banner ─────────────────────────────────────────────
// Shown at the top of Home/Category while a whisper model downloads in the
// background, so the download never blocks browsing or importing. On success
// it offers to transcribe any files that piled up waiting.

export default function ModelDownloadBanner() {
  const c = useTheme();
  const styles = useMemo(() => makeStyles(c), [c]);
  const { status, progress, error, retry, dismiss } = useModelDownloadStore();
  const audioFiles = useAudioFilesStore(s => s.audioFiles);

  const pendingFiles = useMemo(
    () => audioFiles.filter(f => f.status === 'pending' && f.uri !== ''),
    [audioFiles]
  );

  // The success state lingers long enough to be seen, then gets out of the way.
  useEffect(() => {
    if (status !== 'done') return;
    const timer = setTimeout(dismiss, 10000);
    return () => clearTimeout(timer);
  }, [status, dismiss]);

  if (status === 'idle') return null;

  const handleTranscribePending = () => {
    const ids = pendingFiles.map(f => f.id);
    dismiss();
    // Sequential queue, same as CategoryScreen — whisper can't run in parallel.
    // Status is re-checked per file: another queue (e.g. the auto-resume after
    // the pre-transcription sheet) may already be working on some of them.
    void (async () => {
      for (const id of ids) {
        const f = useAudioFilesStore.getState().audioFiles.find(x => x.id === id);
        if (!f || !f.uri || f.status !== 'pending') continue;
        try {
          await transcribeAndSave(f.id, f.uri, { language: 'en' });
        } catch {
          // transcribeAndSave marks the file 'error'; the card shows it
        }
      }
    })();
  };

  if (status === 'downloading') {
    return (
      <View style={styles.banner}>
        <View style={styles.row}>
          <Ionicons name="cloud-download-outline" size={16} color={c.primary} />
          <Text style={styles.text}>正在准备离线转写模型… {Math.round(progress * 100)}%</Text>
        </View>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${Math.round(progress * 100)}%` }]} />
        </View>
      </View>
    );
  }

  if (status === 'done') {
    return (
      <View style={[styles.banner, { backgroundColor: c.success + '14' }]}>
        <View style={styles.row}>
          <Ionicons name="checkmark-circle" size={16} color={c.success} />
          <Text style={[styles.text, { color: c.success }]}>离线转写已就绪</Text>
          {pendingFiles.length > 0 && (
            <Pressable style={styles.actionBtn} onPress={handleTranscribePending}>
              <Text style={styles.actionBtnText}>转写 {pendingFiles.length} 个文件</Text>
            </Pressable>
          )}
          <Pressable onPress={dismiss} hitSlop={8}>
            <Ionicons name="close" size={16} color={c.textSecondary} />
          </Pressable>
        </View>
      </View>
    );
  }

  // status === 'error'
  return (
    <View style={[styles.banner, { backgroundColor: c.error + '14' }]}>
      <View style={styles.row}>
        <Ionicons name="alert-circle-outline" size={16} color={c.error} />
        <Text style={[styles.text, { color: c.error }]} numberOfLines={2}>
          模型下载中断:{error ?? '请检查网络'}
        </Text>
        <Pressable style={styles.actionBtn} onPress={() => void retry()}>
          <Text style={styles.actionBtnText}>重试</Text>
        </Pressable>
        <Pressable onPress={dismiss} hitSlop={8}>
          <Ionicons name="close" size={16} color={c.textSecondary} />
        </Pressable>
      </View>
    </View>
  );
}

function makeStyles(c: Palette) {
  return StyleSheet.create({
    banner:        { marginHorizontal: 16, marginTop: 10, backgroundColor: c.surface, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
    row:           { flexDirection: 'row', alignItems: 'center', gap: 8 },
    text:          { flex: 1, fontSize: 12, fontWeight: '600', color: c.text },
    track:         { height: 3, backgroundColor: c.border, borderRadius: 2, marginTop: 8 },
    fill:          { height: 3, backgroundColor: c.primary, borderRadius: 2 },
    actionBtn:     { backgroundColor: c.primary, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
    actionBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  });
}
