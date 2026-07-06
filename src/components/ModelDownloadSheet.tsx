import React, { useMemo } from 'react';
import { View, Text, Pressable, Modal, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Palette } from '../constants/colors';
import { useTheme } from '../theme/ThemeProvider';

// ─── Pre-transcription bottom sheet ───────────────────────────────────────────
// Replaces the old dead-end Alert ("go find the download in Settings") when the
// user starts a transcription without a model: the download button is right
// here, and the caller resumes the transcription once the model lands.

interface Props {
  visible: boolean;
  sizeMB: number;
  onDownload: () => void;
  onUseCloud: () => void;
  onClose: () => void;
}

export default function ModelDownloadSheet({
  visible, sizeMB, onDownload, onUseCloud, onClose,
}: Props) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeStyles(c), [c]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        {/* Stop backdrop-press from bubbling out of the card itself */}
        <Pressable style={[styles.card, { paddingBottom: Math.max(insets.bottom, 16) }]} onPress={() => {}}>
          <View style={styles.iconWrap}>
            <Ionicons name="cloud-download-outline" size={26} color={c.primary} />
          </View>
          <Text style={styles.title}>还差一步:下载语音模型</Text>
          <Text style={styles.subtitle}>
            {sizeMB} MB,一次性下载。之后转写完全离线,不联网也能用。
          </Text>

          <Pressable style={styles.primaryBtn} onPress={onDownload}>
            <Text style={styles.primaryBtnText}>立即下载({sizeMB} MB),完成后自动转写</Text>
          </Pressable>

          <Pressable style={styles.secondaryBtn} onPress={onUseCloud}>
            <Text style={styles.secondaryBtnText}>改用云端转写(需 API Key)</Text>
          </Pressable>

          <Pressable style={styles.cancelBtn} onPress={onClose} hitSlop={8}>
            <Text style={styles.cancelText}>取消</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function makeStyles(c: Palette) {
  return StyleSheet.create({
    backdrop:         { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
    card:             { backgroundColor: c.background, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 24, alignItems: 'center' },
    iconWrap:         { width: 52, height: 52, borderRadius: 26, backgroundColor: c.primaryLight, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
    title:            { fontSize: 17, fontWeight: '700', color: c.text },
    subtitle:         { fontSize: 13, color: c.textSecondary, textAlign: 'center', marginTop: 6, lineHeight: 19 },
    primaryBtn:       { alignSelf: 'stretch', backgroundColor: c.primary, borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 18 },
    primaryBtnText:   { color: '#fff', fontSize: 15, fontWeight: '700' },
    secondaryBtn:     { alignSelf: 'stretch', borderWidth: 1, borderColor: c.border, borderRadius: 12, paddingVertical: 13, alignItems: 'center', marginTop: 10 },
    secondaryBtnText: { color: c.text, fontSize: 14, fontWeight: '600' },
    cancelBtn:        { paddingVertical: 12, marginTop: 4 },
    cancelText:       { color: c.textSecondary, fontSize: 14 },
  });
}
