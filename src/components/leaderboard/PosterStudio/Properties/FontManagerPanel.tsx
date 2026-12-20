import { coreColor, coreAlpha } from '@/constants/coreTheme';
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { fontService, FontMetadata } from '../../../../services/fontService';
import { FILE_LIMITS } from '../../../../services/storage/uploadService';
import { useAuthStore } from '../../../../core/store/authStore';
import { useFestival } from '../../../../core/hooks/useFestival';
import { useLocalSearchParams } from 'expo-router';
import { Trash2, Upload, Check, X } from 'lucide-react';
import {
  notifyCustomFontsChanged,
  readLocalCustomFonts,
  removeLocalCustomFont,
  saveLocalCustomFont,
} from '../Utils/localCustomFonts';
import { loadFont } from '../Utils/fontLoader';

interface FontManagerPanelProps {
  onClose: () => void;
  onUploadSuccess: () => void;
  onSelectFont?: (family: string) => void;
}

interface InstalledFontRow {
  id: string;
  family: string;
  category: 'English' | 'Malayalam';
  source: 'cloud' | 'local';
  objectKey?: string;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the font file.'));
    reader.readAsDataURL(file);
  });
}

export default function FontManagerPanel({
  onClose,
  onUploadSuccess,
  onSelectFont,
}: FontManagerPanelProps) {
  const { tenant_id } = useAuthStore();
  const { useActiveFestival } = useFestival();
  const { data: activeFestival } = useActiveFestival();
  const { id } = useLocalSearchParams<{ id?: string | string[] }>();
  const paramFestivalId = Array.isArray(id) ? id[0] : id;
  const festivalId = activeFestival?.id || paramFestivalId || '';

  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadSummary, setUploadSummary] = useState('');
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadStatus, setUploadStatus] = useState('');
  const [customFamilyName, setCustomFamilyName] = useState('');
  const [fontCategory, setFontCategory] = useState<'English' | 'Malayalam'>('English');
  const [installedFonts, setInstalledFonts] = useState<InstalledFontRow[]>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadInstalledFonts = useCallback(async () => {
    const rows: InstalledFontRow[] = [];
    const seen = new Set<string>();

    if (tenant_id) {
      try {
        const cloudFonts = await fontService.getFonts(tenant_id, festivalId);
        cloudFonts.forEach((f: any) => {
          const meta = f.metadata as FontMetadata | null;
          if (!meta?.family) return;
          const key = meta.family.toLowerCase();
          if (seen.has(key)) return;
          seen.add(key);
          rows.push({
            id: String(f.id),
            family: meta.family,
            category: meta.category === 'Malayalam' ? 'Malayalam' : 'English',
            source: 'cloud',
            objectKey: typeof f.file_url === 'string' ? f.file_url.replace(/^(?:b2|r2):\/\//, '') : undefined,
          });
        });
      } catch {
        // Cloud fetch unavailable — show local fonts
      }
    }

    readLocalCustomFonts().forEach((localFont) => {
      const key = localFont.family.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      rows.push({
        id: localFont.id,
        family: localFont.family,
        category: localFont.category,
        source: 'local',
      });
    });

    setInstalledFonts(rows);
  }, [tenant_id, festivalId]);

  useEffect(() => {
    void loadInstalledFonts();
  }, [loadInstalledFonts]);

  const registerFontInBrowser = async (file: File, family: string, dataUrl: string) => {
    if (typeof FontFace === 'undefined') return;
    try {
      const face = new FontFace(family, `url("${dataUrl}")`);
      const loaded = await face.load();
      (document.fonts as any).add(loaded);
      await loadFont({ family, url: dataUrl, cacheKey: `local-font:${family}`, category: 'Custom Fonts' });
    } catch {
      throw new Error('The file content is not a valid font that this browser can load.');
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    try {
      setUploading(true);
      setError(null);
      setUploadSummary('');
      setUploadStatus('');
      setUploadProgress(0);
      const failures: string[] = [];
      let uploaded = 0;
      let lastLoadedFamily = '';

      for (let index = 0; index < files.length; index += 1) {
        const file = files[index];
        const nameParts = file.name.split('.');
        const ext = nameParts.pop()?.toLowerCase();
        if (!['ttf', 'otf', 'woff', 'woff2'].includes(ext || '')) {
          failures.push(`${file.name}: unsupported font format (use TTF, OTF, WOFF, or WOFF2).`);
          continue;
        }
        if (!file.size || file.size > FILE_LIMITS.font) {
          failures.push(`${file.name}: font files must not exceed ${FILE_LIMITS.font / 1024 / 1024} MB.`);
          continue;
        }

        const derivedFamily =
          files.length === 1 && customFamilyName.trim()
            ? customFamilyName.trim()
            : nameParts.join('.').replace(/[_-]+/g, ' ').trim() || file.name;

        const metadata: FontMetadata = {
          family: derivedFamily,
          category: fontCategory,
          scope: 'tenant',
        };

        try {
          setUploadStatus(`Loading ${index + 1}/${files.length}: ${derivedFamily}`);
          const dataUrl = await readFileAsDataUrl(file);
          await registerFontInBrowser(file, derivedFamily, dataUrl);

          let savedToCloud = false;
          if (tenant_id) {
            try {
              setUploadStatus(`Uploading ${index + 1}/${files.length}: ${derivedFamily}`);
              await fontService.uploadFont(
                file,
                festivalId || '',
                tenant_id,
                ext!,
                metadata,
                (progress) => {
                  setUploadProgress(Math.round(((index + progress / 100) / files.length) * 100));
                },
              );
              savedToCloud = true;
            } catch {
              // Fall back to local custom font storage so the font still works immediately
              savedToCloud = false;
            }
          }

          if (!savedToCloud) {
            saveLocalCustomFont({
              id: `local_font_${Date.now()}_${index}`,
              family: derivedFamily,
              category: fontCategory,
              dataUrl,
              fileName: file.name,
              addedAt: new Date().toISOString(),
            });
          } else {
            notifyCustomFontsChanged();
          }

          lastLoadedFamily = derivedFamily;
          uploaded += 1;
        } catch (fileError) {
          failures.push(`${file.name}: ${fileError instanceof Error ? fileError.message : 'upload failed.'}`);
        }
      }

      if (uploaded > 0) {
        setCustomFamilyName('');
        await loadInstalledFonts();
        onUploadSuccess();
        if (lastLoadedFamily && onSelectFont) {
          onSelectFont(lastLoadedFamily);
        }
      }
      setUploadSummary(
        uploaded > 0
          ? `${uploaded} custom font${uploaded === 1 ? '' : 's'} added and ready to use on your poster.`
          : '',
      );
      if (failures.length > 0) setError(failures.join(' '));
    } finally {
      setUploading(false);
      setUploadStatus('');
      setUploadProgress(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDeleteFont = async (font: InstalledFontRow) => {
    setError(null);
    try {
      if (font.source === 'cloud') {
        await fontService.deleteFont(font.id, font.objectKey || '');
      }
      removeLocalCustomFont(font.id);
      removeLocalCustomFont(font.family);
      notifyCustomFontsChanged();
      setConfirmDeleteId(null);
      await loadInstalledFonts();
      onUploadSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete font.');
    }
  };

  return (
    <div style={styles.backdrop} onClick={onClose} role="dialog" aria-modal="true" aria-label="Custom Font Manager">
      <div style={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div style={styles.headerRow}>
          <div>
            <h3 style={styles.title}>Custom Font Manager</h3>
            <p style={styles.subtitle}>
              Upload TTF, OTF, WOFF, or WOFF2 fonts to use in any poster headline, name, or Malayalam text.
            </p>
          </div>
          <button type="button" onClick={onClose} style={styles.iconCloseBtn} aria-label="Close font manager">
            <X size={16} />
          </button>
        </div>

        {error && <div role="alert" style={styles.error}>{error}</div>}
        {uploadSummary && <div role="status" style={styles.success}>{uploadSummary}</div>}

        <div style={styles.formRow}>
          <div style={{ flex: 1 }}>
            <label style={styles.fieldLabel}>Font Name (optional)</label>
            <input
              type="text"
              value={customFamilyName}
              onChange={(e) => setCustomFamilyName(e.target.value)}
              placeholder="Auto-detected from filename"
              style={styles.textInput}
            />
          </div>
          <div style={{ width: 120 }}>
            <label style={styles.fieldLabel}>Script</label>
            <select
              value={fontCategory}
              onChange={(e) => setFontCategory(e.target.value as 'English' | 'Malayalam')}
              style={styles.selectInput}
              aria-label="Font script category"
            >
              <option value="English">English</option>
              <option value="Malayalam">Malayalam</option>
            </select>
          </div>
        </div>

        <div style={styles.uploadBox}>
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleUpload}
            accept=".ttf,.otf,.woff,.woff2"
            multiple
            style={{ display: 'none' }}
            disabled={uploading}
            aria-label="Select custom font files"
          />
          <button
            type="button"
            style={styles.uploadBtn}
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
          >
            <Upload size={14} />
            <span>
              {uploading
                ? uploadStatus.startsWith('Uploading')
                  ? `${uploadStatus} ${uploadProgress ?? 0}%`
                  : uploadStatus || 'Loading font…'
                : 'Upload Custom Font (.ttf / .otf / .woff2)'}
            </span>
          </button>
          <span style={styles.hint}>
            Uploaded fonts immediately appear under Custom Fonts in every font picker.
          </span>
        </div>

        {/* Installed Custom Fonts List */}
        <div style={styles.listSection}>
          <div style={styles.listHeader}>Installed Custom Fonts ({installedFonts.length})</div>
          {installedFonts.length === 0 ? (
            <div style={styles.emptyList}>No custom fonts uploaded yet.</div>
          ) : (
            <div style={styles.fontList}>
              {installedFonts.map((font) => (
                <div key={`${font.source}-${font.id}`} style={styles.fontRow}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ ...styles.fontName, fontFamily: font.family }}>
                      {font.family}
                    </div>
                    <div style={styles.fontMeta}>
                      {font.category} · {font.source === 'cloud' ? 'Synced' : 'Local'}
                    </div>
                  </div>
                  <div style={styles.fontActions}>
                    {onSelectFont && (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectFont(font.family);
                          onClose();
                        }}
                        style={styles.applyBtn}
                      >
                        <Check size={12} /> Use
                      </button>
                    )}
                    {confirmDeleteId === font.id ? (
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button
                          type="button"
                          onClick={() => handleDeleteFont(font)}
                          style={styles.confirmDeleteBtn}
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          style={styles.cancelSmallBtn}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(font.id)}
                        style={styles.deleteIconBtn}
                        title={`Delete ${font.family}`}
                        aria-label={`Delete font ${font.family}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div style={styles.actions}>
          <button type="button" style={styles.closeBtn} onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  backdrop: {
    position: 'fixed',
    inset: 0,
    backgroundColor: coreAlpha(coreColor('#000000', 'surface'), 0.72),
    zIndex: 10000,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  modal: {
    backgroundColor: coreColor('#171717', 'surfaceStrong'),
    border: `1px solid ${coreColor('#2a2a2a', 'border')}`,
    borderRadius: 12,
    padding: 20,
    width: 460,
    maxWidth: '96%',
    maxHeight: '88vh',
    overflowY: 'auto',
    boxShadow: '0 16px 40px rgba(0,0,0,0.45)',
    fontFamily: 'Outfit_400Regular',
  },
  headerRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 14,
  },
  iconCloseBtn: {
    background: 'transparent',
    border: `1px solid ${coreColor('#334155', 'border')}`,
    borderRadius: 6,
    color: coreColor('#94A3B8', 'textSubtle'),
    width: 28,
    height: 28,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    flexShrink: 0,
  },
  title: {
    fontSize: 16,
    fontWeight: 700,
    color: coreColor('#E2E8F0', 'text'),
    margin: '0 0 4px 0',
  },
  subtitle: {
    fontSize: 12,
    color: coreColor('#94A3B8', 'textSubtle'),
    margin: 0,
    lineHeight: 1.4,
  },
  error: {
    backgroundColor: coreColor('#451a1a', 'surfaceStrong'),
    color: coreColor('#fca5a5', 'danger'),
    padding: '8px 12px',
    borderRadius: 6,
    fontSize: 12,
    marginBottom: 12,
    border: `1px solid ${coreColor('#7f1d1d', 'border')}`,
  },
  success: {
    backgroundColor: coreColor('#ecfdf5', 'successSoft'),
    color: coreColor('#047857', 'success'),
    padding: '8px 12px',
    borderRadius: 6,
    fontSize: 12,
    marginBottom: 12,
  },
  formRow: {
    display: 'flex',
    gap: 10,
    marginBottom: 12,
  },
  fieldLabel: {
    display: 'block',
    fontSize: 10,
    fontWeight: 700,
    textTransform: 'uppercase',
    color: coreColor('#94A3B8', 'textSubtle'),
    marginBottom: 4,
  },
  textInput: {
    width: '100%',
    height: 34,
    padding: '0 10px',
    borderRadius: 6,
    border: `1px solid ${coreColor('#334155', 'border')}`,
    backgroundColor: coreColor('#0F172A', 'surface'),
    color: coreColor('#E2E8F0', 'text'),
    fontSize: 12,
    outline: 'none',
    boxSizing: 'border-box',
  },
  selectInput: {
    width: '100%',
    height: 34,
    padding: '0 8px',
    borderRadius: 6,
    border: `1px solid ${coreColor('#334155', 'border')}`,
    backgroundColor: coreColor('#0F172A', 'surface'),
    color: coreColor('#E2E8F0', 'text'),
    fontSize: 12,
    outline: 'none',
  },
  uploadBox: {
    border: `1px dashed ${coreColor('#334155', 'border')}`,
    borderRadius: 8,
    padding: 20,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 10,
  },
  uploadBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '9px 16px',
    backgroundColor: coreColor('#38bdf8', 'infoAction'),
    color: coreColor('#0f172a', 'overlay'),
    fontWeight: 700,
    border: 'none',
    borderRadius: 6,
    cursor: 'pointer',
    fontSize: 12,
  },
  hint: {
    fontSize: 11,
    color: coreColor('#64748b', 'textMuted'),
    textAlign: 'center',
  },
  listSection: {
    marginTop: 16,
  },
  listHeader: {
    fontSize: 11,
    fontWeight: 700,
    textTransform: 'uppercase',
    color: coreColor('#94A3B8', 'textSubtle'),
    marginBottom: 8,
  },
  emptyList: {
    fontSize: 12,
    color: coreColor('#64748b', 'textMuted'),
    padding: '12px 0',
    textAlign: 'center',
  },
  fontList: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    maxHeight: 190,
    overflowY: 'auto',
  },
  fontRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    padding: '8px 10px',
    borderRadius: 8,
    border: `1px solid ${coreColor('#2a2a2a', 'border')}`,
    backgroundColor: coreColor('#0F172A', 'surface'),
  },
  fontName: {
    fontSize: 14,
    color: coreColor('#E2E8F0', 'text'),
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  fontMeta: {
    fontSize: 10,
    color: coreColor('#94A3B8', 'textSubtle'),
  },
  fontActions: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  applyBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: 4,
    padding: '4px 8px',
    borderRadius: 5,
    border: 'none',
    backgroundColor: '#0EA5E9',
    color: '#0F172A',
    fontSize: 11,
    fontWeight: 700,
    cursor: 'pointer',
  },
  deleteIconBtn: {
    background: 'transparent',
    border: 'none',
    color: '#EF4444',
    padding: 5,
    cursor: 'pointer',
    borderRadius: 4,
    display: 'flex',
    alignItems: 'center',
  },
  confirmDeleteBtn: {
    padding: '3px 7px',
    borderRadius: 4,
    border: 'none',
    backgroundColor: '#EF4444',
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: 700,
    cursor: 'pointer',
  },
  cancelSmallBtn: {
    padding: '3px 7px',
    borderRadius: 4,
    border: `1px solid ${coreColor('#334155', 'border')}`,
    backgroundColor: 'transparent',
    color: coreColor('#94A3B8', 'textSubtle'),
    fontSize: 10,
    cursor: 'pointer',
  },
  actions: {
    display: 'flex',
    justifyContent: 'flex-end',
    marginTop: 16,
  },
  closeBtn: {
    padding: '8px 16px',
    backgroundColor: 'transparent',
    color: coreColor('#E2E8F0', 'text'),
    fontWeight: 600,
    border: `1px solid ${coreColor('#334155', 'border')}`,
    borderRadius: 6,
    cursor: 'pointer',
    fontSize: 12,
  },
};
