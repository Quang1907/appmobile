import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSakuraTheme } from '../theme/sakuraTheme';

export interface SakuraSelectOption {
  value: string;
  label: string;
  sublabel?: string;
  badge?: string;
}

interface SakuraSelectProps {
  label?: string;
  value: string;
  options: SakuraSelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  searchable?: boolean;
  onChange: (value: string, option: SakuraSelectOption) => void;
}

export function SakuraSelect({
  label,
  value,
  options,
  placeholder = 'Chọn...',
  searchPlaceholder = 'Tìm nhanh...',
  searchable = true,
  onChange,
}: SakuraSelectProps) {
  const theme = useSakuraTheme();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const selected = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.sublabel && o.sublabel.toLowerCase().includes(q)) ||
        (o.badge && o.badge.toLowerCase().includes(q))
    );
  }, [options, query]);

  return (
    <View style={styles.wrap}>
      {label ? (
        <Text style={[styles.label, { color: theme.textMuted }]}>{label}</Text>
      ) : null}
      <Pressable
        onPress={() => {
          setQuery('');
          setOpen(true);
        }}
        style={[
          styles.trigger,
          { backgroundColor: theme.bg, borderColor: theme.border },
        ]}
      >
        <Text
          numberOfLines={1}
          style={[
            styles.triggerText,
            { color: selected ? theme.text : theme.textMuted },
          ]}
        >
          {selected ? selected.label : placeholder}
        </Text>
        <Ionicons name="chevron-down" size={16} color={theme.textMuted} />
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <Pressable
          style={styles.backdrop}
          onPress={() => setOpen(false)}
        >
          <Pressable
            style={[
              styles.sheet,
              { backgroundColor: theme.card, borderColor: theme.border },
            ]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: theme.text }]}>
                {label || placeholder}
              </Text>
              <Pressable onPress={() => setOpen(false)} style={styles.closeBtn}>
                <Ionicons name="close" size={20} color={theme.textSecondary} />
              </Pressable>
            </View>

            {searchable && options.length > 6 ? (
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder={searchPlaceholder}
                placeholderTextColor={theme.textMuted}
                style={[
                  styles.searchInput,
                  {
                    backgroundColor: theme.bg,
                    borderColor: theme.border,
                    color: theme.text,
                  },
                ]}
              />
            ) : null}

            <FlatList
              data={filtered}
              keyExtractor={(item) => item.value}
              style={styles.list}
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={
                <Text
                  style={{
                    textAlign: 'center',
                    paddingVertical: 20,
                    color: theme.textMuted,
                    fontSize: 13,
                  }}
                >
                  Không tìm thấy mục phù hợp.
                </Text>
              }
              renderItem={({ item }) => {
                const isActive = item.value === value;
                return (
                  <Pressable
                    onPress={() => {
                      onChange(item.value, item);
                      setOpen(false);
                    }}
                    style={[
                      styles.optionRow,
                      {
                        backgroundColor: isActive
                          ? theme.primarySoft
                          : 'transparent',
                        borderBottomColor: theme.border,
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          fontSize: 14,
                          fontWeight: isActive ? '800' : '600',
                          color: isActive ? theme.primary : theme.text,
                        }}
                      >
                        {item.label}
                      </Text>
                      {item.sublabel ? (
                        <Text
                          style={{
                            fontSize: 12,
                            color: theme.textSecondary,
                            marginTop: 2,
                          }}
                        >
                          {item.sublabel}
                        </Text>
                      ) : null}
                    </View>
                    {item.badge ? (
                      <Text
                        style={{
                          fontSize: 11.5,
                          fontWeight: '800',
                          color: theme.secondary,
                          marginLeft: 8,
                        }}
                      >
                        {item.badge}
                      </Text>
                    ) : null}
                    {isActive ? (
                      <Ionicons
                        name="checkmark"
                        size={18}
                        color={theme.primary}
                        style={{ marginLeft: 6 }}
                      />
                    ) : null}
                  </Pressable>
                );
              }}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, minWidth: 145 },
  label: { fontSize: 11.5, fontWeight: '800', marginBottom: 4 },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1.2,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 8,
  },
  triggerText: { fontSize: 13.5, fontWeight: '700', flex: 1 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  sheet: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '78%',
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sheetTitle: { fontSize: 15.5, fontWeight: '900' },
  closeBtn: { padding: 4 },
  searchInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13.5,
    marginBottom: 8,
  },
  list: { maxHeight: 360 },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
