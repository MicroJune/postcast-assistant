import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { View, Text, FlatList, Pressable, Alert, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { HomeStackParamList, Category } from '../types';
import type { Palette } from '../constants/colors';
import { useTheme } from '../theme/ThemeProvider';
import { useAudioFilesStore } from '../store/audioFilesStore';
import { useModelDownloadStore } from '../store/modelDownloadStore';
import SettingsModal, { type SettingsPage } from '../components/SettingsModal';
import CategoryNameModal from '../components/CategoryNameModal';
import DraggableFab from '../components/DraggableFab';
import WelcomeModal from '../components/WelcomeModal';
import ModelDownloadBanner from '../components/ModelDownloadBanner';
import { getApiKeys } from '../services/config';
import { getOnboardingDone, setOnboardingDone, setTranscriptionEngine } from '../services/settings';
import { getDownloadedModels, getModelInfo } from '../services/transcription/models';
import { isLocalEngineSupported } from '../services/transcription/support';

const LOCAL_SUPPORTED = isLocalEngineSupported();
// The onboarding card offers exactly one model — no decision fatigue.
const ONBOARDING_MODEL = 'base.en' as const;

type Props = NativeStackScreenProps<HomeStackParamList, 'HomeScreen'>;

// ─── Category card ────────────────────────────────────────────────────────────

function CategoryCard({
  name,
  fileCount,
  isUncategorized,
  onPress,
  onLongPress,
}: {
  name: string;
  fileCount: number;
  isUncategorized?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  const c = useTheme();
  const styles = useMemo(() => makeStyles(c), [c]);
  return (
    <Pressable style={styles.card} onPress={onPress} onLongPress={onLongPress}>
      <View style={styles.cardIcon}>
        <Ionicons
          name={isUncategorized ? 'file-tray-outline' : 'folder-outline'}
          size={24}
          color={c.primary}
        />
      </View>
      <View style={styles.cardBody}>
        <Text style={styles.cardTitle} numberOfLines={1}>{name}</Text>
        <Text style={styles.cardCount}>
          {fileCount} file{fileCount === 1 ? '' : 's'}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={c.textSecondary} />
    </Pressable>
  );
}

// ─── HomeScreen (category overview) ───────────────────────────────────────────

export default function HomeScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const c = useTheme();
  const styles = useMemo(() => makeStyles(c), [c]);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [settingsPage, setSettingsPage] = useState<SettingsPage | undefined>(undefined);
  const [welcomeVisible, setWelcomeVisible] = useState(false);
  const [nameModal, setNameModal] = useState<{ mode: 'create' } | { mode: 'rename'; category: Category } | null>(null);
  const { audioFiles, categories, loadAudioFiles, loadCategories } = useAudioFilesStore();

  useEffect(() => {
    loadAudioFiles();
    loadCategories();
  }, []);

  // First-launch welcome card. Anyone with prior signs of use (a downloaded
  // model, a cloud key, imported files) is grandfathered in silently.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (await getOnboardingDone()) return;
      const [models, keys] = await Promise.all([getDownloadedModels(), getApiKeys()]);
      await useAudioFilesStore.getState().loadAudioFiles();
      const hasFiles = useAudioFilesStore.getState().audioFiles.length > 0;
      if (models.length > 0 || keys.volcApiKey !== '' || hasFiles) {
        await setOnboardingDone();
        return;
      }
      if (!cancelled) setWelcomeVisible(true);
    })();
    return () => { cancelled = true; };
  }, []);

  const closeWelcome = useCallback(() => {
    setWelcomeVisible(false);
    void setOnboardingDone();
  }, []);

  const handleWelcomeDownload = useCallback(() => {
    closeWelcome();
    // Fire-and-forget: the download banner takes over progress display.
    void useModelDownloadStore.getState().start(ONBOARDING_MODEL);
  }, [closeWelcome]);

  const handleWelcomeCloudKey = useCallback(() => {
    closeWelcome();
    // They declared they have a key — switch to cloud and land on the page
    // with the key input.
    void setTranscriptionEngine('cloud');
    setSettingsPage('engine');
    setSettingsVisible(true);
  }, [closeWelcome]);

  useEffect(() => {
    navigation.setOptions({
      headerTitle: 'Earmark',
      headerRight: () => (
        <Pressable onPress={() => setSettingsVisible(true)} style={{ padding: 4, marginRight: 4 }}>
          <Ionicons name="settings-outline" size={22} color={c.primary} />
        </Pressable>
      ),
    });
  }, [navigation, c]);

  const countFor = useCallback(
    (categoryId: number | null) => audioFiles.filter(f => f.categoryId === categoryId).length,
    [audioFiles]
  );

  const openCategory = useCallback((categoryId: number | null, categoryName: string) => {
    navigation.navigate('CategoryView', { categoryId, categoryName });
  }, [navigation]);

  const handleCategoryLongPress = useCallback((category: Category) => {
    Alert.alert(category.name, undefined, [
      { text: 'Rename', onPress: () => setNameModal({ mode: 'rename', category }) },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          const count = countFor(category.id);
          Alert.alert(
            `Delete "${category.name}"`,
            count > 0
              ? `Its ${count} file${count === 1 ? '' : 's'} will be moved to Uncategorized. No audio or saved phrases are deleted.`
              : 'This category is empty.',
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Delete',
                style: 'destructive',
                onPress: () => useAudioFilesStore.getState().removeCategory(category.id),
              },
            ]
          );
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }, [countFor]);

  const handleNameSubmit = useCallback(async (name: string) => {
    const store = useAudioFilesStore.getState();
    try {
      if (nameModal?.mode === 'rename') {
        await store.updateCategoryName(nameModal.category.id, name);
      } else {
        await store.addCategory(name);
      }
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Could not save category');
    }
  }, [nameModal]);

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom }]}>
      <ModelDownloadBanner />
      <FlatList
        data={categories}
        keyExtractor={item => String(item.id)}
        ListHeaderComponent={
          <CategoryCard
            name="Uncategorized"
            fileCount={countFor(null)}
            isUncategorized
            onPress={() => openCategory(null, 'Uncategorized')}
          />
        }
        renderItem={({ item }) => (
          <CategoryCard
            name={item.name}
            fileCount={countFor(item.id)}
            onPress={() => openCategory(item.id, item.name)}
            onLongPress={() => handleCategoryLongPress(item)}
          />
        )}
        contentContainerStyle={styles.list}
        ListFooterComponent={
          categories.length === 0 ? (
            <Text style={styles.hint}>
              Tap the folder button to create a category, then import or move podcasts into it.
            </Text>
          ) : null
        }
      />

      <DraggableFab
        style={styles.fab}
        bottomOffset={insets.bottom + 24}
        onPress={() => setNameModal({ mode: 'create' })}
      >
        <Ionicons name="folder-open" size={26} color="#fff" />
        <View style={styles.fabPlusBadge}>
          <Ionicons name="add" size={14} color="#fff" />
        </View>
      </DraggableFab>

      <SettingsModal
        visible={settingsVisible}
        initialPage={settingsPage}
        onClose={() => { setSettingsVisible(false); setSettingsPage(undefined); }}
      />
      <WelcomeModal
        visible={welcomeVisible}
        localSupported={LOCAL_SUPPORTED}
        sizeMB={getModelInfo(ONBOARDING_MODEL).sizeMB}
        onDownload={handleWelcomeDownload}
        onLater={closeWelcome}
        onCloudKey={handleWelcomeCloudKey}
      />
      <CategoryNameModal
        visible={nameModal !== null}
        title={nameModal?.mode === 'rename' ? 'Rename Category' : 'New Category'}
        initialName={nameModal?.mode === 'rename' ? nameModal.category.name : ''}
        existingNames={categories.map(c => c.name)}
        onSubmit={handleNameSubmit}
        onClose={() => setNameModal(null)}
      />
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

function makeStyles(c: Palette) {
  return StyleSheet.create({
  screen:       { flex: 1, backgroundColor: c.background },
  // paddingBottom clears the FAB's default spot so the last card stays readable
  list:         { padding: 16, paddingBottom: 96, flexGrow: 1 },

  card:         { flexDirection: 'row', alignItems: 'center', backgroundColor: c.surface, borderRadius: 12, padding: 14, marginBottom: 10 },
  cardIcon:     { width: 44, height: 44, borderRadius: 10, backgroundColor: c.primaryLight, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  cardBody:     { flex: 1 },
  cardTitle:    { fontSize: 15, fontWeight: '600', color: c.text, marginBottom: 2 },
  cardCount:    { fontSize: 12, color: c.textSecondary },

  hint:         { fontSize: 13, color: c.textSecondary, textAlign: 'center', marginTop: 24, paddingHorizontal: 32, lineHeight: 19 },

  fab:          { backgroundColor: c.primary, elevation: 6, shadowColor: c.primary, shadowOpacity: 0.4, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } },
  fabPlusBadge: { position: 'absolute', top: 10, right: 10, width: 18, height: 18, borderRadius: 9, backgroundColor: c.primary, borderWidth: 1.5, borderColor: '#fff', justifyContent: 'center', alignItems: 'center' },
  });
}
