import { coreColor, coreAlpha } from '@/constants/coreTheme';
import { Modal } from '@/components/ui/CoreModal';
import React, { useState, useCallback } from 'react';
import { View, Text, Image, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator, ScrollView, Pressable } from 'react-native';
import { X, UploadCloud, CheckCircle, Sparkles, LayoutTemplate, Square } from 'lucide-react-native';
import { apiClient } from '../../../../core/config/apiClient';
import { uploadService } from '../../../../services/storage/uploadService';
import { useTemplateStore, DEFAULT_STARTER_TEMPLATE } from '../Stores/templateStore';
import { useLayerStore, type LayerData } from '../Stores/layerStore';
import { useQueryClient } from '@tanstack/react-query';
import {
  ALL_POSTER_DIMENSION_PRESETS,
  INSTAGRAM_POSTER_PRESETS,
  OTHER_POSTER_PRESETS,
  formatAspectRatio,
  resizeLayersForDimensions,
  validateCustomDimensions,
} from '../Utils/posterDimensions';
import { buildRoyalResultLayers } from '../Templates/royalResultTemplate';

const colors = {
  navy: coreColor('#0B1F3A', 'primaryHover'),
  blue: coreColor('#123B73', 'primary'),
  cyan: coreColor('#16B8D9', 'info'),
  teal: coreColor('#0F766E', 'primary'),
  green: coreColor('#22C55E', 'success'),
  bg: coreColor('#F3F8FB', 'background'),
  card: coreColor('#FFFFFF', 'surface'),
  border: `${coreColor('#DDEAF1', 'border')}`,
  text: coreColor('#0F172A', 'text'),
  muted: coreColor('#64748B', 'textMuted'),
  soft: coreColor('#EAF7FA', 'primarySoft'),
  red: coreColor('#EF4444', 'danger'),
  orange: coreColor('#F97316', 'warning'),
};

type Step = 'form' | 'uploading' | 'saving' | 'success';
type StarterLayoutKind = 'royal-result' | 'starter-minimal' | 'blank';

interface Props {
  visible: boolean;
  festivalId: string;
  tenantId: string;
  onClose: () => void;
  /** Called with the newly created template ID so the caller can switch to it */
  onCreated: (templateId: string) => void;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });
}

export default function CreateTemplateModal({
  visible,
  festivalId,
  tenantId,
  onClose,
  onCreated,
}: Props) {
  const queryClient = useQueryClient();
  const [step, setStep] = useState<Step>('form');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [starterLayout, setStarterLayout] = useState<StarterLayoutKind>('royal-result');
  const [dimensionPresetId, setDimensionPresetId] = useState<string>('ig-tall-3-4');
  const [customWidth, setCustomWidth] = useState('1080');
  const [customHeight, setCustomHeight] = useState('1440');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);

  const resolveDimensions = useCallback(() => {
    if (dimensionPresetId === 'custom') {
      const check = validateCustomDimensions(Number(customWidth), Number(customHeight));
      if (!check.valid) return { valid: false as const, error: check.error };
      return {
        valid: true as const,
        width: check.width,
        height: check.height,
        aspectRatio: formatAspectRatio(check.width, check.height),
      };
    }
    const preset =
      ALL_POSTER_DIMENSION_PRESETS.find((p) => p.id === dimensionPresetId) || INSTAGRAM_POSTER_PRESETS[0];
    return {
      valid: true as const,
      width: preset.width,
      height: preset.height,
      aspectRatio: preset.aspectRatio,
    };
  }, [dimensionPresetId, customWidth, customHeight]);

  const reset = () => {
    setStep('form');
    setUploadProgress(0);
    setError(null);
    setName('');
    setCategory('');
    setStarterLayout('royal-result');
    setDimensionPresetId('ig-tall-3-4');
    setCustomWidth('1080');
    setCustomHeight('1440');
    setSelectedFile(null);
    setPreviewUrl(null);
    setCreatedId(null);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const pickFile = () => {
    if (typeof window === 'undefined') return;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/jpeg,image/png,image/webp';
    input.onchange = (e: any) => {
      const file: File = e.target.files?.[0];
      if (!file) return;
      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
      setError(null);
    };
    input.click();
  };

  const buildStarterLayers = (width: number, height: number): LayerData[] => {
    if (starterLayout === 'blank') return [];
    if (starterLayout === 'royal-result') {
      return resizeLayersForDimensions(buildRoyalResultLayers(), 1080, 1440, width, height);
    }
    return resizeLayersForDimensions(
      DEFAULT_STARTER_TEMPLATE.layers.map((l) => ({ ...l })),
      1080,
      1080,
      width,
      height,
    );
  };

  const handleCreate = useCallback(async () => {
    setError(null);

    if (!name.trim()) {
      setError('Please enter a template name.');
      return;
    }

    const dims = resolveDimensions();
    if (!dims.valid) {
      setError(dims.error);
      return;
    }

    try {
      let bgUrl = '';
      if (selectedFile) {
        setStep('uploading');
        setUploadProgress(0);
        const ext = selectedFile.name.split('.').pop()?.toLowerCase() || 'jpg';
        try {
          const metadata = await uploadService.uploadTemplate(
            selectedFile,
            festivalId,
            tenantId,
            'background',
            ext,
            (p) => setUploadProgress(Math.round(p)),
          );
          bgUrl = `b2://${metadata.object_key}`;
        } catch {
          // Graceful fallback to embedded data URL if cloud storage is not configured
          bgUrl = await readFileAsDataUrl(selectedFile);
        }
        setUploadProgress(100);
      }

      setStep('saving');
      const templateId = crypto.randomUUID();
      const initialLayers = buildStarterLayers(dims.width, dims.height);

      const insertPayload = {
        id: templateId,
        tenant_id: tenantId,
        festival_id: festivalId,
        name: name.trim(),
        background_url: bgUrl,
        width: dims.width,
        height: dims.height,
        aspect_ratio: dims.aspectRatio,
        version: 1,
        field_mappings: {},
        layers: initialLayers,
        schema_version: '1.0',
        status: 'draft',
        is_active: true,
        ...(category.trim() ? { category: category.trim() } : {}),
      };

      const { error: dbError } = await apiClient
        .from('poster_templates')
        .insert(insertPayload);

      if (dbError) throw new Error(dbError.message);

      queryClient.invalidateQueries({ queryKey: ['poster-templates', festivalId] });

      useTemplateStore.getState().setActiveTemplate({
        id: templateId,
        name: name.trim(),
        background_url: bgUrl,
        width: dims.width,
        height: dims.height,
        aspect_ratio: dims.aspectRatio,
        layers: initialLayers,
        schema_version: '1.0',
        template_version: 1,
        status: 'draft',
        isLocal: false,
        isPublishable: true,
      });
      useLayerStore.getState().setLayers(initialLayers);

      setCreatedId(templateId);
      setStep('success');
    } catch (err: any) {
      setError(err.message || 'An unexpected error occurred.');
      setStep('form');
    }
  }, [name, selectedFile, resolveDimensions, starterLayout, category, festivalId, tenantId, queryClient]);

  const handleOpenInStudio = () => {
    if (createdId) onCreated(createdId);
    handleClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
    >
      <Pressable style={styles.backdrop} onPress={step === 'form' ? handleClose : undefined}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>

          {/* ── Header ── */}
          <View style={styles.header}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={styles.headerTitle}>Set Up New Poster Template</Text>
              <Text style={styles.headerSub}>
                Choose a layout & Instagram poster size — background image is optional
              </Text>
            </View>
            {step === 'form' && (
              <TouchableOpacity onPress={handleClose} style={styles.closeBtn}>
                <X size={18} color={colors.muted} />
              </TouchableOpacity>
            )}
          </View>

          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>

            {/* ── SUCCESS STATE ── */}
            {step === 'success' && (
              <View style={styles.successCard}>
                <CheckCircle size={52} color={colors.green} />
                <Text style={styles.successTitle}>Template Ready!</Text>
                <Text style={styles.successSub}>
                  <Text style={styles.bold}>{name}</Text> has been set up and saved to your festival templates.
                </Text>
                <View style={styles.idBox}>
                  <Text style={styles.idLabel}>Template ID</Text>
                  <Text style={styles.idValue} selectable>{createdId}</Text>
                </View>
                <TouchableOpacity style={styles.btnPrimary} onPress={handleOpenInStudio}>
                  <Text style={styles.btnPrimaryText}>Open in Poster Studio</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.btnGhost} onPress={reset}>
                  <Text style={styles.btnGhostText}>Set Up Another Template</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* ── UPLOADING / SAVING STATE ── */}
            {(step === 'uploading' || step === 'saving') && (
              <View style={styles.progressCard}>
                <ActivityIndicator size="large" color={coreColor(colors.teal, 'primaryText')} />
                <Text style={styles.progressTitle}>
                  {step === 'uploading'
                    ? `Uploading background image… ${uploadProgress}%`
                    : 'Saving template setup…'}
                </Text>
                {step === 'uploading' && (
                  <View style={styles.progressBarTrack}>
                    <View style={[styles.progressBarFill, { width: `${uploadProgress}%` as any }]} />
                  </View>
                )}
                <Text style={styles.progressSub}>
                  {step === 'uploading'
                    ? 'Preparing background media for Poster Studio'
                    : 'Creating template record and sizing all layers'}
                </Text>
              </View>
            )}

            {/* ── FORM STATE ── */}
            {step === 'form' && (
              <>
                {error && (
                  <View style={styles.errorBanner}>
                    <Text style={styles.errorText}>⚠ {error}</Text>
                  </View>
                )}

                {/* Template Name */}
                <Text style={styles.fieldLabel}>Template Name *</Text>
                <TextInput
                  style={styles.input}
                  value={name}
                  onChangeText={setName}
                  placeholder="e.g. Zhelanie Result Poster IG 3:4"
                  placeholderTextColor={colors.muted}
                  maxLength={100}
                />

                {/* Starting Layout */}
                <Text style={[styles.fieldLabel, { marginTop: 14 }]}>Starting Layout</Text>
                <View style={styles.layoutRow}>
                  {[
                    {
                      id: 'royal-result' as const,
                      title: 'Royal Result',
                      sub: 'Navy + Gold Editorial',
                      icon: Sparkles,
                      defaultPreset: 'ig-tall-3-4',
                    },
                    {
                      id: 'starter-minimal' as const,
                      title: 'Starter Minimal',
                      sub: 'Clean text layout',
                      icon: LayoutTemplate,
                      defaultPreset: 'ig-square-1-1',
                    },
                    {
                      id: 'blank' as const,
                      title: 'Blank Canvas',
                      sub: 'Build from scratch',
                      icon: Square,
                      defaultPreset: dimensionPresetId,
                    },
                  ].map((opt) => {
                    const active = starterLayout === opt.id;
                    const Icon = opt.icon;
                    return (
                      <TouchableOpacity
                        key={opt.id}
                        style={[styles.layoutCard, active && styles.aspectBtnActive]}
                        onPress={() => {
                          setStarterLayout(opt.id);
                          if (opt.id !== 'blank') setDimensionPresetId(opt.defaultPreset);
                        }}
                      >
                        <Icon size={16} color={active ? coreColor(colors.teal, 'primaryText') : colors.muted} />
                        <Text style={[styles.aspectBtnText, active && styles.aspectBtnTextActive]}>
                          {opt.title}
                        </Text>
                        <Text style={styles.aspectDims}>{opt.sub}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* Instagram Poster Dimensions */}
                <Text style={[styles.fieldLabel, { marginTop: 14 }]}>Instagram Poster Dimensions</Text>
                <View style={styles.aspectRow}>
                  {INSTAGRAM_POSTER_PRESETS.map((opt) => {
                    const active = dimensionPresetId === opt.id;
                    return (
                      <TouchableOpacity
                        key={opt.id}
                        style={[styles.aspectBtn, active && styles.aspectBtnActive]}
                        onPress={() => setDimensionPresetId(opt.id)}
                      >
                        <Text style={[styles.aspectBtnText, active && styles.aspectBtnTextActive]}>
                          {opt.shortLabel}
                        </Text>
                        <Text style={[styles.aspectDims, active && { color: coreColor(colors.teal, 'primaryText') }]}>
                          {opt.width}×{opt.height}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* Other & Custom Dimensions */}
                <Text style={[styles.fieldLabel, { marginTop: 12 }]}>Other & Custom Sizes</Text>
                <View style={styles.aspectRow}>
                  {OTHER_POSTER_PRESETS.map((opt) => {
                    const active = dimensionPresetId === opt.id;
                    return (
                      <TouchableOpacity
                        key={opt.id}
                        style={[styles.aspectBtn, active && styles.aspectBtnActive]}
                        onPress={() => setDimensionPresetId(opt.id)}
                      >
                        <Text style={[styles.aspectBtnText, active && styles.aspectBtnTextActive]}>
                          {opt.label}
                        </Text>
                        <Text style={[styles.aspectDims, active && { color: coreColor(colors.teal, 'primaryText') }]}>
                          {opt.width}×{opt.height}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                  <TouchableOpacity
                    style={[styles.aspectBtn, dimensionPresetId === 'custom' && styles.aspectBtnActive]}
                    onPress={() => setDimensionPresetId('custom')}
                  >
                    <Text style={[styles.aspectBtnText, dimensionPresetId === 'custom' && styles.aspectBtnTextActive]}>
                      Custom px
                    </Text>
                    <Text style={[styles.aspectDims, dimensionPresetId === 'custom' && { color: coreColor(colors.teal, 'primaryText') }]}>
                      W × H
                    </Text>
                  </TouchableOpacity>
                </View>

                {dimensionPresetId === 'custom' && (
                  <View style={styles.customSizeRow}>
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      value={customWidth}
                      onChangeText={setCustomWidth}
                      keyboardType="numeric"
                      placeholder="Width (px)"
                      placeholderTextColor={colors.muted}
                    />
                    <Text style={{ fontWeight: '700', color: colors.muted }}>×</Text>
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      value={customHeight}
                      onChangeText={setCustomHeight}
                      keyboardType="numeric"
                      placeholder="Height (px)"
                      placeholderTextColor={colors.muted}
                    />
                  </View>
                )}

                {/* Optional Background Image Picker */}
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 14 }}>
                  <Text style={styles.fieldLabel}>Background Image (optional)</Text>
                  {selectedFile && (
                    <TouchableOpacity onPress={() => { setSelectedFile(null); setPreviewUrl(null); }}>
                      <Text style={{ fontSize: 11, color: colors.red, fontWeight: '700' }}>Remove image</Text>
                    </TouchableOpacity>
                  )}
                </View>
                <TouchableOpacity style={styles.imagePickerBox} onPress={pickFile}>
                  {previewUrl ? (
                    <View style={styles.previewContainer}>
                      <Image
                        source={{ uri: previewUrl }}
                        accessibilityLabel="Selected background image preview"
                        style={{ width: '100%', height: '100%', resizeMode: 'cover', borderRadius: 10 }}
                      />
                      <View style={styles.previewOverlay}>
                        <Text style={styles.previewChangeText}>Tap to change background</Text>
                      </View>
                    </View>
                  ) : (
                    <View style={styles.imagePlaceholder}>
                      <UploadCloud size={26} color={colors.muted} />
                      <Text style={styles.imagePlaceholderText}>
                        Optional: upload a custom JPG / PNG / WEBP backdrop
                      </Text>
                      <Text style={styles.imagePlaceholderSub}>
                        Leave empty to use built-in editable colors & graphics
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
                {selectedFile && (
                  <Text style={styles.fileName}>📎 {selectedFile.name}</Text>
                )}

                {/* Category (optional) */}
                <Text style={[styles.fieldLabel, { marginTop: 14 }]}>Category Tag (optional)</Text>
                <TextInput
                  style={styles.input}
                  value={category}
                  onChangeText={setCategory}
                  placeholder="e.g. Sub Junior, Stage, General Results"
                  placeholderTextColor={colors.muted}
                  maxLength={60}
                />

                {/* Actions */}
                <TouchableOpacity style={styles.btnPrimary} onPress={handleCreate}>
                  <UploadCloud size={18} color={coreColor('#fff', 'onPrimary')} />
                  <Text style={[styles.btnPrimaryText, { marginLeft: 8 }]}>
                    Save & Open Template
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.btnGhost} onPress={handleClose}>
                  <Text style={styles.btnGhostText}>Cancel</Text>
                </TouchableOpacity>
              </>
            )}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: coreAlpha(coreColor('#0b1f3a', 'overlay'), 0.55),
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  sheet: {
    width: '100%',
    maxWidth: 560,
    backgroundColor: colors.card,
    borderRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.2,
    shadowRadius: 32,
    elevation: 20,
    maxHeight: '92%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    padding: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: coreColor(colors.navy, 'primaryText'),
    fontFamily: 'Outfit_700Bold',
  },
  headerSub: {
    fontSize: 12,
    color: colors.muted,
    marginTop: 2,
    fontFamily: 'Outfit_400Regular',
  },
  closeBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: colors.bg,
  },
  body: {
    padding: 20,
    paddingBottom: 32,
    gap: 4,
  },
  errorBanner: {
    backgroundColor: coreColor('#FEF2F2', 'dangerSoft'),
    borderWidth: 1,
    borderColor: coreColor('#FECACA', 'border'),
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  errorText: {
    fontSize: 13,
    color: colors.red,
    fontFamily: 'Outfit_400Regular',
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 6,
    fontFamily: 'Outfit_700Bold',
    letterSpacing: 0.2,
  },
  imagePickerBox: {
    height: 128,
    borderRadius: 12,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.border,
    backgroundColor: colors.bg,
    overflow: 'hidden',
  },
  previewContainer: {
    flex: 1,
    position: 'relative',
  },
  previewOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: coreAlpha(coreColor('#000000', 'overlay'), 0.45),
    padding: 8,
    alignItems: 'center',
  },
  previewChangeText: {
    color: coreColor('#fff', 'onPrimary'),
    fontSize: 12,
    fontFamily: 'Outfit_700Bold',
  },
  imagePlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 14,
  },
  imagePlaceholderText: {
    fontSize: 12,
    color: colors.muted,
    fontFamily: 'Outfit_400Regular',
    textAlign: 'center',
  },
  imagePlaceholderSub: {
    fontSize: 11,
    color: coreColor('#94A3B8', 'textSubtle'),
    fontFamily: 'Outfit_400Regular',
    textAlign: 'center',
  },
  fileName: {
    fontSize: 11,
    color: colors.muted,
    marginTop: 4,
    fontFamily: 'Outfit_400Regular',
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    height: 42,
    paddingHorizontal: 14,
    fontSize: 14,
    color: colors.text,
    backgroundColor: coreColor('#FFFFFF', 'surface'),
    fontFamily: 'Outfit_400Regular',
  },
  layoutRow: {
    flexDirection: 'row',
    gap: 8,
  },
  layoutCard: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: coreColor('#FFFFFF', 'surface'),
    alignItems: 'center',
    gap: 3,
  },
  aspectRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  aspectBtn: {
    flexGrow: 1,
    minWidth: 94,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: coreColor('#FFFFFF', 'surface'),
    alignItems: 'center',
  },
  aspectBtnActive: {
    borderColor: colors.teal,
    backgroundColor: `${coreAlpha(colors.teal, 0.08)}`,
  },
  aspectBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.muted,
    fontFamily: 'Outfit_700Bold',
  },
  aspectBtnTextActive: {
    color: coreColor(colors.teal, 'primaryText'),
  },
  aspectDims: {
    fontSize: 10,
    color: coreColor('#94A3B8', 'textSubtle'),
    fontFamily: 'Outfit_400Regular',
    marginTop: 1,
  },
  customSizeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  btnPrimary: {
    height: 46,
    borderRadius: 12,
    backgroundColor: colors.navy,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
  },
  btnPrimaryText: {
    color: coreColor('#FFFFFF', 'onPrimary'),
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'Outfit_700Bold',
  },
  btnGhost: {
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  btnGhostText: {
    color: colors.muted,
    fontSize: 13,
    fontFamily: 'Outfit_400Regular',
  },
  progressCard: {
    alignItems: 'center',
    paddingVertical: 40,
    gap: 16,
  },
  progressTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
    fontFamily: 'Outfit_700Bold',
    textAlign: 'center',
  },
  progressSub: {
    fontSize: 12,
    color: colors.muted,
    fontFamily: 'Outfit_400Regular',
    textAlign: 'center',
  },
  progressBarTrack: {
    width: '80%',
    height: 8,
    backgroundColor: colors.border,
    borderRadius: 99,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: colors.teal,
    borderRadius: 99,
  },
  successCard: {
    alignItems: 'center',
    paddingVertical: 24,
    gap: 12,
  },
  successTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: coreColor(colors.navy, 'primaryText'),
    fontFamily: 'Outfit_700Bold',
  },
  successSub: {
    fontSize: 13,
    color: colors.muted,
    fontFamily: 'Outfit_400Regular',
    textAlign: 'center',
    lineHeight: 20,
  },
  bold: {
    fontWeight: '700',
    color: colors.text,
  },
  idBox: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: 12,
    width: '100%',
    gap: 4,
  },
  idLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.muted,
    fontFamily: 'Outfit_700Bold',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  idValue: {
    fontSize: 11,
    color: coreColor(colors.teal, 'primaryText'),
    fontFamily: 'Outfit_400Regular',
    letterSpacing: 0.5,
  },
});
