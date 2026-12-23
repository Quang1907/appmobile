import { Ionicons } from '@expo/vector-icons';
import type { AdminEntitySearchKey, AdminFieldDef, AdminLookupKey, AdminResourceDef } from '@sakura/shared';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  searchAdminEntities,
  type AdminLookupOption,
  type AdminLookupsMap,
} from '../api/adminApi';
import { useSakuraTheme } from '../../../theme/sakuraTheme';
import { SakuraButton } from '../../../components/SakuraPrimitives';

interface Props {
  visible: boolean;
  resource: AdminResourceDef;
  mode: 'create' | 'edit' | 'view';
  initialData: Record<string, unknown> | null;
  lookups: AdminLookupsMap | null;
  saving: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>) => void;
}

type PickerState =
  | {
      kind: 'lookup';
      title: string;
      lookupKey: AdminLookupKey;
      currentVal: string;
      onSelect: (id: string, label?: string) => void;
    }
  | {
      kind: 'entity';
      title: string;
      entityKey: AdminEntitySearchKey;
      currentVal: string;
      onSelect: (id: string, label?: string) => void;
    };

function buildInitialForm(
  resource: AdminResourceDef,
  mode: 'create' | 'edit' | 'view',
  initialData: Record<string, unknown> | null
): Record<string, unknown> {
  const state: Record<string, unknown> = {};
  for (const f of resource.fields) {
    const raw = initialData ? initialData[f.key] : undefined;
    if (f.type === 'children') {
      const list = Array.isArray(raw) ? raw : [];
      state[f.key] = list.map((row) => {
        const mapped: Record<string, unknown> = {};
        for (const cf of f.children ?? []) {
          const val = (row as Record<string, unknown>)[cf.key];
          if (cf.type === 'bool') {
            mapped[cf.key] = Boolean(val);
          } else if (cf.type === 'json') {
            if (val === null || val === undefined) mapped[cf.key] = '';
            else if (typeof val === 'string') mapped[cf.key] = val;
            else mapped[cf.key] = JSON.stringify(val, null, 2);
          } else if (val === null || val === undefined) {
            mapped[cf.key] = cf.defaultValue !== undefined ? String(cf.defaultValue) : '';
          } else {
            mapped[cf.key] = String(val);
          }
        }
        return mapped;
      });
    } else if (f.type === 'tags') {
      state[f.key] = Array.isArray(raw) ? raw.map(String) : [];
    } else if (f.type === 'bool') {
      if (raw !== undefined && raw !== null) state[f.key] = Boolean(raw);
      else state[f.key] = f.defaultValue !== undefined ? Boolean(f.defaultValue) : false;
    } else if (f.type === 'json') {
      if (raw === null || raw === undefined) state[f.key] = '';
      else if (typeof raw === 'string') state[f.key] = raw;
      else state[f.key] = JSON.stringify(raw, null, 2);
    } else if (f.type === 'password') {
      state[f.key] = '';
    } else if (raw !== undefined && raw !== null) {
      state[f.key] = String(raw);
    } else if (mode === 'create' && f.defaultValue !== undefined) {
      state[f.key] = String(f.defaultValue);
    } else {
      state[f.key] = '';
    }
  }
  return state;
}

function coerceFieldValue(f: AdminFieldDef, raw: unknown): unknown {
  if (f.type === 'bool') return Boolean(raw);
  if (f.type === 'tags') return Array.isArray(raw) ? raw : [];
  if (f.type === 'children') {
    const rows = Array.isArray(raw) ? (raw as Array<Record<string, unknown>>) : [];
    return rows.map((row) => {
      const obj: Record<string, unknown> = {};
      for (const cf of f.children ?? []) {
        const val = coerceFieldValue(cf, row[cf.key]);
        if (val !== undefined) obj[cf.key] = val;
      }
      return obj;
    });
  }
  const str = typeof raw === 'string' ? raw.trim() : raw === null || raw === undefined ? '' : String(raw);
  if (str === '') {
    if (f.type === 'password') return undefined;
    if (
      f.type === 'int' ||
      f.type === 'fk' ||
      f.type === 'decimal' ||
      f.type === 'json' ||
      f.type === 'datetime' ||
      f.type === 'date'
    ) {
      return null;
    }
    if (f.type === 'enum') return undefined;
    return f.required ? '' : null;
  }
  if (f.type === 'int' || f.type === 'fk') {
    const n = parseInt(str, 10);
    return Number.isNaN(n) ? null : n;
  }
  if (f.type === 'decimal') {
    const n = parseFloat(str);
    return Number.isNaN(n) ? null : n;
  }
  if (f.type === 'json') {
    try {
      return JSON.parse(str);
    } catch (e) {
      throw new Error(`Trường "${f.label}" phải là JSON hợp lệ (${(e as Error).message})`);
    }
  }
  return str;
}

export function AdminResourceEditorModal({
  visible,
  resource,
  mode,
  initialData,
  lookups,
  saving,
  errorMessage,
  onClose,
  onSubmit,
}: Props) {
  const theme = useSakuraTheme();
  const [form, setForm] = useState<Record<string, unknown>>({});
  const [localError, setLocalError] = useState<string | null>(null);
  const [tagInput, setTagInput] = useState('');
  const [pickerState, setPickerState] = useState<PickerState | null>(null);
  const [pickerSearch, setPickerSearch] = useState('');
  const [entityResults, setEntityResults] = useState<AdminLookupOption[]>([]);
  const [entityLoading, setEntityLoading] = useState(false);
  const [entityLabels, setEntityLabels] = useState<Record<string, string>>({});

  useEffect(() => {
    if (visible) {
      const init = buildInitialForm(resource, mode, initialData);
      setForm(init);
      setLocalError(null);
      setTagInput('');

      // Pre-populate readable labels for existing entitySearch FKs
      const toResolve: Array<{ entity: AdminEntitySearchKey; id: string }> = [];
      const seen = new Set<string>();
      for (const f of resource.fields) {
        if (f.entitySearch && init[f.key]) {
          const idStr = String(init[f.key]).trim();
          const k = `${f.entitySearch}:${idStr}`;
          if (idStr && !seen.has(k)) {
            seen.add(k);
            toResolve.push({ entity: f.entitySearch, id: idStr });
          }
        }
        if (f.type === 'children' && Array.isArray(init[f.key])) {
          for (const row of init[f.key] as Array<Record<string, unknown>>) {
            for (const cf of f.children ?? []) {
              if (cf.entitySearch && row[cf.key]) {
                const idStr = String(row[cf.key]).trim();
                const k = `${cf.entitySearch}:${idStr}`;
                if (idStr && !seen.has(k)) {
                  seen.add(k);
                  toResolve.push({ entity: cf.entitySearch, id: idStr });
                }
              }
            }
          }
        }
      }

      if (toResolve.length > 0) {
        let cancelled = false;
        Promise.all(
          toResolve.slice(0, 20).map(async ({ entity, id }) => {
            try {
              const res = await searchAdminEntities(entity, { id });
              const hit = res.items[0];
              return hit ? [`${entity}:${id}`, hit.label] : null;
            } catch {
              return null;
            }
          })
        ).then((pairs) => {
          if (cancelled) return;
          const next: Record<string, string> = {};
          for (const p of pairs) {
            if (p) next[p[0]] = p[1];
          }
          if (Object.keys(next).length > 0) {
            setEntityLabels((prev) => ({ ...prev, ...next }));
          }
        });
        return () => {
          cancelled = true;
        };
      }
    }
  }, [visible, resource, mode, initialData]);

  // Live async search when entity picker is open
  useEffect(() => {
    if (!pickerState || pickerState.kind !== 'entity') return;
    let cancelled = false;
    setEntityLoading(true);
    const timer = setTimeout(() => {
      searchAdminEntities(pickerState.entityKey, { q: pickerSearch, limit: 35 })
        .then((res) => {
          if (!cancelled) setEntityResults(res.items);
        })
        .catch(() => {
          if (!cancelled) setEntityResults([]);
        })
        .finally(() => {
          if (!cancelled) setEntityLoading(false);
        });
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [pickerState, pickerSearch]);

  const isViewOnly = mode === 'view' || Boolean(resource.readOnly);

  const getLookupLabel = (lookupKey: AdminLookupKey | undefined, val: unknown): string => {
    if (!lookupKey || val === '' || val === null || val === undefined) return '— Chưa chọn —';
    const opts = lookups?.[lookupKey] ?? [];
    const found = opts.find((o) => String(o.id) === String(val));
    return found ? found.label : `#${val}`;
  };

  const getEntityLabel = (entityKey: AdminEntitySearchKey, val: unknown): string => {
    if (val === '' || val === null || val === undefined) return '— Nhấn để tìm & chọn —';
    const str = String(val).trim();
    if (!str) return '— Nhấn để tìm & chọn —';
    return entityLabels[`${entityKey}:${str}`] ?? `#${str}`;
  };

  const handleSave = () => {
    setLocalError(null);
    const payload: Record<string, unknown> = {};
    try {
      for (const f of resource.fields) {
        if (f.readOnly && !(mode === 'create' && f.createOnly)) continue;
        if (mode === 'edit' && f.createOnly) continue;

        const val = coerceFieldValue(f, form[f.key]);

        if (resource.name === 'users' && f.key === 'password' && mode === 'create') {
          if (!val || String(val).length < 8) {
            setLocalError('Vui lòng nhập mật khẩu tối thiểu 8 ký tự cho tài khoản mới.');
            return;
          }
        }

        if (f.required && (val === null || val === undefined || val === '')) {
          setLocalError(`Trường "${f.label}" là bắt buộc.`);
          return;
        }

        if (f.type === 'children' && Array.isArray(val)) {
          const rows = val as Array<Record<string, unknown>>;
          for (let i = 0; i < rows.length; i++) {
            const row = rows[i]!;
            for (const cf of f.children ?? []) {
              const cv = row[cf.key];
              if (cf.required && (cv === null || cv === undefined || cv === '')) {
                setLocalError(`Mục #${i + 1} trong "${f.label}": trường "${cf.label}" là bắt buộc.`);
                return;
              }
            }
          }
        }

        if (val !== undefined) {
          // For vocabulary conjugations: if empty and autoGenerateConjugations is ON, omit so backend regenerates
          if (
            resource.name === 'vocabulary' &&
            f.key === 'conjugations' &&
            Array.isArray(val) &&
            val.length === 0 &&
            Boolean(form.autoGenerateConjugations)
          ) {
            continue;
          }
          // For vocabulary kanjiLinks: if empty, omit so backend auto-links from kanji string
          if (resource.name === 'vocabulary' && f.key === 'kanjiLinks' && Array.isArray(val) && val.length === 0) {
            continue;
          }
          payload[f.key] = val;
        }
      }
    } catch (e) {
      setLocalError((e as Error).message);
      return;
    }
    onSubmit(payload);
  };

  const renderSingleField = (
    f: AdminFieldDef,
    value: unknown,
    onChange: (next: unknown) => void,
    disabled: boolean
  ) => {
    const strVal = value === null || value === undefined ? '' : String(value);

    if (f.type === 'bool') {
      return (
        <View style={[styles.switchRow, { borderColor: theme.border, backgroundColor: theme.bgSoft }]}>
          <Text style={{ fontSize: 13, fontWeight: '700', color: theme.text, flex: 1 }}>{f.label}</Text>
          <Switch
            value={Boolean(value)}
            disabled={disabled}
            onValueChange={(v) => onChange(v)}
            trackColor={{ false: theme.border, true: theme.primary }}
          />
        </View>
      );
    }

    if (f.type === 'enum') {
      return (
        <View style={styles.enumRow}>
          {!f.required && (
            <Pressable
              disabled={disabled}
              onPress={() => onChange('')}
              style={[
                styles.enumPill,
                {
                  backgroundColor: strVal === '' ? theme.secondary : theme.bgSoft,
                  borderColor: strVal === '' ? theme.secondary : theme.border,
                },
              ]}
            >
              <Text style={{ fontSize: 11.5, fontWeight: '800', color: strVal === '' ? '#FFF' : theme.textSecondary }}>
                Trống
              </Text>
            </Pressable>
          )}
          {(f.options ?? []).map((opt) => {
            const active = strVal === opt.value;
            return (
              <Pressable
                key={opt.value}
                disabled={disabled}
                onPress={() => onChange(opt.value)}
                style={[
                  styles.enumPill,
                  {
                    backgroundColor: active ? theme.primary : theme.bgSoft,
                    borderColor: active ? theme.primary : theme.border,
                  },
                ]}
              >
                <Text style={{ fontSize: 11.5, fontWeight: '800', color: active ? '#FFF' : theme.text }}>
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      );
    }

    if (f.type === 'fk' && f.lookup) {
      return (
        <Pressable
          disabled={disabled}
          onPress={() => {
            setPickerSearch('');
            setPickerState({
              kind: 'lookup',
              title: f.label,
              lookupKey: f.lookup!,
              currentVal: strVal,
              onSelect: (id) => onChange(id),
            });
          }}
          style={[
            styles.fkButton,
            { backgroundColor: theme.inputBg, borderColor: theme.borderStrong, opacity: disabled ? 0.65 : 1 },
          ]}
        >
          <Text style={{ fontSize: 13.5, color: strVal ? theme.text : theme.textMuted, flex: 1 }} numberOfLines={1}>
            {getLookupLabel(f.lookup, strVal)}
          </Text>
          <Ionicons name="chevron-down" size={16} color={theme.textSecondary} />
        </Pressable>
      );
    }

    if (f.type === 'fk' && f.entitySearch) {
      const entityKey = f.entitySearch;
      return (
        <Pressable
          disabled={disabled}
          onPress={() => {
            setPickerSearch('');
            setEntityResults([]);
            setPickerState({
              kind: 'entity',
              title: f.label,
              entityKey,
              currentVal: strVal,
              onSelect: (id, label) => {
                if (id && label) {
                  setEntityLabels((prev) => ({ ...prev, [`${entityKey}:${id}`]: label }));
                }
                onChange(id);
              },
            });
          }}
          style={[
            styles.fkButton,
            { backgroundColor: theme.inputBg, borderColor: theme.borderStrong, opacity: disabled ? 0.65 : 1 },
          ]}
        >
          <Ionicons name="search-outline" size={15} color={theme.primary} />
          <Text style={{ fontSize: 13.5, color: strVal ? theme.text : theme.textMuted, flex: 1 }} numberOfLines={1}>
            {getEntityLabel(entityKey, strVal)}
          </Text>
          <Ionicons name="chevron-down" size={16} color={theme.textSecondary} />
        </Pressable>
      );
    }

    if (f.type === 'tags') {
      const tags = Array.isArray(value) ? (value as string[]) : [];
      return (
        <View>
          <View style={styles.tagWrap}>
            {tags.map((t, idx) => (
              <View key={`${t}-${idx}`} style={[styles.tagChip, { backgroundColor: theme.primarySoft }]}>
                <Text style={{ fontSize: 12, fontWeight: '800', color: theme.primary }}>{t}</Text>
                {!disabled && (
                  <Pressable onPress={() => onChange(tags.filter((_, i) => i !== idx))} hitSlop={6}>
                    <Ionicons name="close-circle" size={14} color={theme.primary} />
                  </Pressable>
                )}
              </View>
            ))}
          </View>
          {!disabled && (
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
              <TextInput
                value={tagInput}
                onChangeText={setTagInput}
                placeholder="Nhập thẻ (vd: event_noun)..."
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { flex: 1, backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
              />
              <SakuraButton
                title="Thêm"
                variant="secondary"
                onPress={() => {
                  const trimmed = tagInput.trim();
                  if (trimmed && !tags.includes(trimmed)) onChange([...tags, trimmed]);
                  setTagInput('');
                }}
                style={{ paddingHorizontal: 14, paddingVertical: 8 }}
              />
            </View>
          )}
        </View>
      );
    }

    if (f.type === 'textarea' || f.type === 'json') {
      return (
        <TextInput
          value={strVal}
          editable={!disabled}
          multiline
          numberOfLines={f.type === 'json' ? 5 : 3}
          onChangeText={(txt) => onChange(txt)}
          placeholder={f.help || f.label}
          placeholderTextColor={theme.textMuted}
          style={[
            styles.input,
            styles.textarea,
            {
              backgroundColor: disabled ? theme.bgSoft : theme.inputBg,
              borderColor: theme.border,
              color: theme.text,
              fontFamily: f.type === 'json' ? 'monospace' : undefined,
            },
          ]}
        />
      );
    }

    return (
      <TextInput
        value={strVal}
        editable={!disabled}
        secureTextEntry={f.type === 'password'}
        keyboardType={f.type === 'int' || f.type === 'decimal' ? 'numeric' : 'default'}
        onChangeText={(txt) => onChange(txt)}
        placeholder={f.help || f.label}
        placeholderTextColor={theme.textMuted}
        style={[
          styles.input,
          {
            backgroundColor: disabled ? theme.bgSoft : theme.inputBg,
            borderColor: theme.border,
            color: theme.text,
          },
        ]}
      />
    );
  };

  const renderChildrenEditor = (f: AdminFieldDef) => {
    const rows = Array.isArray(form[f.key]) ? (form[f.key] as Array<Record<string, unknown>>) : [];
    const childFields = f.children ?? [];

    const addRow = () => {
      const blank: Record<string, unknown> = {};
      for (const cf of childFields) {
        if (cf.type === 'bool') blank[cf.key] = Boolean(cf.defaultValue ?? false);
        else if (cf.type === 'json') blank[cf.key] = cf.key === 'optionsJson' ? '["Đáp án A", "Đáp án B", "Đáp án C", "Đáp án D"]' : '[]';
        else if (cf.key.endsWith('Order') || cf.key === 'strokeNumber') blank[cf.key] = String(rows.length + 1);
        else blank[cf.key] = cf.defaultValue !== undefined ? String(cf.defaultValue) : '';
      }
      setForm((prev) => ({ ...prev, [f.key]: [...rows, blank] }));
    };

    const updateRow = (idx: number, key: string, nextVal: unknown) => {
      const updated = rows.map((r, i) => (i === idx ? { ...r, [key]: nextVal } : r));
      setForm((prev) => ({ ...prev, [f.key]: updated }));
    };

    const removeRow = (idx: number) => {
      setForm((prev) => ({ ...prev, [f.key]: rows.filter((_, i) => i !== idx) }));
    };

    return (
      <View style={[styles.childBox, { borderColor: theme.borderStrong, backgroundColor: theme.bgSoft }]}>
        <View style={styles.childHeader}>
          <Text style={{ fontSize: 13.5, fontWeight: '900', color: theme.secondary, flex: 1 }}>
            {f.label} ({rows.length})
          </Text>
          {!isViewOnly && resource.name === 'vocabulary' && f.key === 'conjugations' && rows.length > 0 && (
            <Pressable
              onPress={() =>
                setForm((prev) => ({ ...prev, conjugations: [], autoGenerateConjugations: true }))
              }
              style={[styles.addChildBtn, { backgroundColor: theme.primarySoft }]}
            >
              <Ionicons name="refresh" size={13} color={theme.primary} />
              <Text style={{ color: theme.primary, fontSize: 11, fontWeight: '800' }}>Tự sinh lại</Text>
            </Pressable>
          )}
          {!isViewOnly && (
            <Pressable onPress={addRow} style={[styles.addChildBtn, { backgroundColor: theme.secondary }]}>
              <Ionicons name="add" size={14} color="#FFF" />
              <Text style={{ color: '#FFF', fontSize: 11.5, fontWeight: '800' }}>Thêm mục</Text>
            </Pressable>
          )}
        </View>

        {rows.length === 0 ? (
          <Text style={{ fontSize: 12, color: theme.textMuted, fontStyle: 'italic' }}>
            Chưa có mục con nào. Nhấn &quot;Thêm mục&quot; để thêm chi tiết.
          </Text>
        ) : (
          rows.map((row, idx) => (
            <View key={idx} style={[styles.childItem, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <View style={styles.childItemTop}>
                <Text style={{ fontSize: 12, fontWeight: '900', color: theme.primary }}>#{idx + 1}</Text>
                {!isViewOnly && (
                  <Pressable onPress={() => removeRow(idx)} hitSlop={8}>
                    <Ionicons name="trash-outline" size={16} color={theme.danger} />
                  </Pressable>
                )}
              </View>
              {childFields.map((cf) => (
                <View key={cf.key} style={{ marginTop: 7 }}>
                  {cf.type !== 'bool' && (
                    <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>
                      {cf.label}
                      {cf.required ? ' *' : ''}
                    </Text>
                  )}
                  {renderSingleField(cf, row[cf.key], (nv) => updateRow(idx, cf.key, nv), isViewOnly)}
                  {cf.help && (
                    <Text style={{ fontSize: 10.5, color: theme.textMuted, marginTop: 2 }}>{cf.help}</Text>
                  )}
                </View>
              ))}
            </View>
          ))
        )}
      </View>
    );
  };

  const pickerOptions: AdminLookupOption[] =
    pickerState?.kind === 'lookup'
      ? (lookups?.[pickerState.lookupKey] ?? []).filter((o) =>
          o.label.toLowerCase().includes(pickerSearch.trim().toLowerCase())
        )
      : entityResults;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: theme.card, borderColor: theme.borderStrong }]}>
          <View style={[styles.sheetHeader, { borderBottomColor: theme.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 17, fontWeight: '900', color: theme.text }}>
                {mode === 'create'
                  ? `Thêm mới · ${resource.labelVi}`
                  : isViewOnly
                    ? `Chi tiết · ${resource.labelVi}`
                    : `Chỉnh sửa chi tiết · ${resource.labelVi}`}
              </Text>
              <Text style={{ fontSize: 12, color: theme.textMuted }} numberOfLines={1}>
                {resource.descriptionVi}
              </Text>
            </View>
            <Pressable onPress={onClose} style={[styles.closeBtn, { backgroundColor: theme.bgSoft }]}>
              <Ionicons name="close" size={20} color={theme.text} />
            </Pressable>
          </View>

          {(localError || errorMessage) && (
            <View style={[styles.errBanner, { backgroundColor: theme.dangerSoft, borderColor: theme.danger }]}>
              <Text style={{ color: theme.danger, fontSize: 12.5, fontWeight: '800' }}>
                ⚠️ {localError || errorMessage}
              </Text>
            </View>
          )}

          <ScrollView
            style={styles.sheetBody}
            contentContainerStyle={{ paddingBottom: 24 }}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
          >
            {resource.fields.map((f) => {
              if (mode === 'create' && f.readOnly && !f.createOnly) return null;
              const disabled = isViewOnly || Boolean(f.readOnly) || (mode === 'edit' && Boolean(f.createOnly));
              const showRequiredStar =
                Boolean(f.required) || (resource.name === 'users' && f.key === 'password' && mode === 'create');
              return (
                <View key={f.key} style={styles.fieldGroup}>
                  {f.type === 'children' ? (
                    renderChildrenEditor(f)
                  ) : (
                    <>
                      {f.type !== 'bool' && (
                        <Text style={[styles.fieldLabel, { color: theme.text }]}>
                          {f.label}
                          {showRequiredStar ? <Text style={{ color: theme.danger }}> *</Text> : null}
                        </Text>
                      )}
                      {renderSingleField(
                        f,
                        form[f.key],
                        (nv) => setForm((prev) => ({ ...prev, [f.key]: nv })),
                        disabled
                      )}
                      {f.help && (
                        <Text style={{ fontSize: 11, color: theme.textMuted, marginTop: 3 }}>{f.help}</Text>
                      )}
                    </>
                  )}
                </View>
              );
            })}
          </ScrollView>

          <View style={[styles.sheetFooter, { borderTopColor: theme.border }]}>
            <SakuraButton title="Đóng" variant="outline" onPress={onClose} style={{ flex: 1 }} />
            {!isViewOnly && (
              <SakuraButton
                title={mode === 'create' ? 'Tạo bản ghi' : 'Lưu thay đổi'}
                icon="checkmark-circle"
                loading={saving}
                onPress={handleSave}
                style={{ flex: 1.4 }}
              />
            )}
          </View>
        </View>
      </View>

      {/* Searchable Lookup / Live Entity Foreign-Key Picker Sub-Modal */}
      <Modal
        visible={Boolean(pickerState)}
        animationType="fade"
        transparent
        onRequestClose={() => setPickerState(null)}
      >
        <View style={styles.backdrop}>
          <View style={[styles.pickerSheet, { backgroundColor: theme.card, borderColor: theme.borderStrong }]}>
            <View style={[styles.sheetHeader, { borderBottomColor: theme.border }]}>
              <Text style={{ fontSize: 15.5, fontWeight: '900', color: theme.text, flex: 1 }}>
                Chọn: {pickerState?.title}
              </Text>
              <Pressable onPress={() => setPickerState(null)} style={[styles.closeBtn, { backgroundColor: theme.bgSoft }]}>
                <Ionicons name="close" size={18} color={theme.text} />
              </Pressable>
            </View>
            <View style={{ padding: 12 }}>
              <TextInput
                value={pickerSearch}
                onChangeText={setPickerSearch}
                placeholder={
                  pickerState?.kind === 'entity'
                    ? 'Nhập từ khóa, tên, email hoặc số ID để tìm trên máy chủ...'
                    : 'Tìm nhanh...'
                }
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
              />
            </View>
            <ScrollView style={{ maxHeight: 380, paddingHorizontal: 12 }}>
              <Pressable
                onPress={() => {
                  pickerState?.onSelect('');
                  setPickerState(null);
                }}
                style={[styles.pickerRow, { borderBottomColor: theme.border }]}
              >
                <Text style={{ fontSize: 13.5, color: theme.textMuted, fontStyle: 'italic' }}>
                  — Không chọn (Trống) —
                </Text>
              </Pressable>

              {pickerState?.kind === 'entity' && /^\d+$/.test(pickerSearch.trim()) && (
                <Pressable
                  onPress={() => {
                    const numId = pickerSearch.trim();
                    pickerState.onSelect(numId, `#${numId}`);
                    setPickerState(null);
                  }}
                  style={[styles.pickerRow, { borderBottomColor: theme.border, backgroundColor: theme.secondarySoft }]}
                >
                  <Text style={{ fontSize: 13, fontWeight: '800', color: theme.secondary }}>
                    Dùng trực tiếp ID #{pickerSearch.trim()}
                  </Text>
                </Pressable>
              )}

              {pickerState?.kind === 'entity' && entityLoading ? (
                <View style={{ paddingVertical: 24, alignItems: 'center' }}>
                  <ActivityIndicator color={theme.primary} />
                  <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 6 }}>Đang tìm kiếm dữ liệu...</Text>
                </View>
              ) : pickerOptions.length === 0 ? (
                <Text style={{ fontSize: 12.5, color: theme.textMuted, paddingVertical: 18, textAlign: 'center' }}>
                  Không tìm thấy mục phù hợp.
                </Text>
              ) : (
                pickerOptions.slice(0, 150).map((opt) => {
                  const active = String(opt.id) === pickerState?.currentVal;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => {
                        pickerState?.onSelect(String(opt.id), opt.label);
                        setPickerState(null);
                      }}
                      style={[
                        styles.pickerRow,
                        {
                          borderBottomColor: theme.border,
                          backgroundColor: active ? theme.primarySoft : 'transparent',
                        },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 13.5, fontWeight: active ? '900' : '700', color: theme.text }}>
                          {opt.label}
                        </Text>
                        {opt.sublabel ? (
                          <Text style={{ fontSize: 11.5, color: theme.textMuted, marginTop: 2 }} numberOfLines={1}>
                            {opt.sublabel}
                          </Text>
                        ) : null}
                      </View>
                      {active && <Ionicons name="checkmark-circle" size={17} color={theme.primary} />}
                    </Pressable>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(18, 12, 26, 0.56)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 12,
  },
  sheet: {
    width: '100%',
    maxWidth: 760,
    maxHeight: '92%',
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  pickerSheet: {
    width: '100%',
    maxWidth: 480,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    paddingBottom: 12,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderBottomWidth: 1,
    gap: 10,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errBanner: {
    marginHorizontal: 14,
    marginTop: 10,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  sheetBody: { paddingHorizontal: 14, paddingTop: 10 },
  sheetFooter: {
    flexDirection: 'row',
    gap: 10,
    padding: 14,
    borderTopWidth: 1,
  },
  fieldGroup: { marginBottom: 12 },
  fieldLabel: { fontSize: 12.5, fontWeight: '800', marginBottom: 5 },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 13.5,
  },
  textarea: { minHeight: 74, textAlignVertical: 'top' },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  enumRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  enumPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  fkButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 10,
    gap: 8,
  },
  tagWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tagChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  childBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    gap: 8,
  },
  childHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  addChildBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  childItem: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },
  childItemTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 8,
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
