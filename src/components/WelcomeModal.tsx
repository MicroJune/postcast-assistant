import React, { useMemo } from 'react';
import { View, Text, Pressable, Modal, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Palette } from '../constants/colors';
import { useTheme } from '../theme/ThemeProvider';

// ─── First-launch welcome card ────────────────────────────────────────────────
// One screen, one decision: start the (background) model download so the app
// is ready before the user's first transcription. Deliberately NOT a
// multi-page carousel — those get skipped. Shown once; every path out of it
// marks onboarding done, and the pre-transcription sheet remains the fallback.

interface Props {
  visible: boolean;
  /** Native whisper modules present (dev/prod build). False in Expo Go. */
  localSupported: boolean;
  sizeMB: number;
  onDownload: () => void;
  onLater: () => void;
  onCloudKey: () => void;
}

export default function WelcomeModal({
  visible, localSupported, sizeMB, onDownload, onLater, onCloudKey,
}: Props) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeStyles(c), [c]);

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onLater}>
      <View style={[styles.screen, { paddingTop: insets.top + 40, paddingBottom: Math.max(insets.bottom, 24) }]}>
        <View style={styles.hero}>
          <View style={styles.heroIcon}>
            <Ionicons name="headset" size={44} color={c.primary} />
          </View>
          <Text style={styles.appName}>Earmark</Text>
          <Text style={styles.tagline}>把听到的英语留住</Text>
          <Text style={styles.flow}>导入播客 → 转成文字 → 边听边存生词 → 复习</Text>
        </View>

        <View style={{ flex: 1 }} />

        {localSupported ? (
          <>
            <View style={styles.setupCard}>
              <Text style={styles.setupTitle}>只需一次准备:下载离线语音模型</Text>
              <Text style={styles.setupDesc}>
                {sizeMB} MB · 建议在 Wi-Fi 下载 · 之后转写完全离线、免费、不限时长
              </Text>
            </View>
            <Pressable style={styles.primaryBtn} onPress={onDownload}>
              <Text style={styles.primaryBtnText}>下载并开始使用({sizeMB} MB)</Text>
            </Pressable>
            <View style={styles.linkRow}>
              <Pressable onPress={onLater} hitSlop={8}>
                <Text style={styles.linkText}>稍后再说</Text>
              </Pressable>
              <Text style={styles.linkDivider}>·</Text>
              <Pressable onPress={onCloudKey} hitSlop={8}>
                <Text style={styles.linkText}>我有云端 API Key</Text>
              </Pressable>
            </View>
          </>
        ) : (
          <>
            <View style={styles.setupCard}>
              <Text style={styles.setupTitle}>当前是 Expo Go 预览环境</Text>
              <Text style={styles.setupDesc}>
                离线转写需要正式安装版 App。预览期间可先配置云端转写(需火山引擎 API Key)。
              </Text>
            </View>
            <Pressable style={styles.primaryBtn} onPress={onCloudKey}>
              <Text style={styles.primaryBtnText}>配置云端转写</Text>
            </Pressable>
            <View style={styles.linkRow}>
              <Pressable onPress={onLater} hitSlop={8}>
                <Text style={styles.linkText}>稍后再说</Text>
              </Pressable>
            </View>
          </>
        )}
      </View>
    </Modal>
  );
}

function makeStyles(c: Palette) {
  return StyleSheet.create({
    screen:         { flex: 1, backgroundColor: c.background, paddingHorizontal: 28 },
    hero:           { alignItems: 'center', marginTop: 24 },
    heroIcon:       { width: 88, height: 88, borderRadius: 44, backgroundColor: c.primaryLight, justifyContent: 'center', alignItems: 'center', marginBottom: 18 },
    appName:        { fontSize: 30, fontWeight: '800', color: c.text },
    tagline:        { fontSize: 15, color: c.textSecondary, marginTop: 6 },
    flow:           { fontSize: 13, color: c.textSecondary, marginTop: 18 },
    setupCard:      { backgroundColor: c.surface, borderRadius: 14, padding: 16, marginBottom: 16 },
    setupTitle:     { fontSize: 14, fontWeight: '700', color: c.text },
    setupDesc:      { fontSize: 12, color: c.textSecondary, marginTop: 6, lineHeight: 18 },
    primaryBtn:     { backgroundColor: c.primary, borderRadius: 12, paddingVertical: 15, alignItems: 'center' },
    primaryBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
    linkRow:        { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10, marginTop: 16 },
    linkText:       { fontSize: 13, color: c.textSecondary, padding: 4 },
    linkDivider:    { color: c.textSecondary },
  });
}
