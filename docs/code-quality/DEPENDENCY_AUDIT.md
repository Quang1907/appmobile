# DEPENDENCY AUDIT – SAKURA JAPANESE

Ngày kiểm toán: 2026-12-24

## 1. Tổng quan theo Workspace

| Workspace | Tổng Dependencies | Không dùng (Confirmed) | Runtime/Peer (Giữ lại) | Circular Dependencies |
|---|---:|---:|---:|---:|
| `@sakura/shared` | 0 | 0 | 0 | **0** |
| `@sakura/data-engine` | 4 | 0 | 0 | **0** |
| `@sakura/backend` | 12 | 0 | 0 | **0** |
| `@sakura/mobile` | 26 | **2** (`expo-haptics`, `query-string`) | 7 (Expo/RN Web runtime) | **0** |

## 2. Chi tiết 2 Dependency `CONFIRMED_UNUSED` tại `@sakura/mobile`

1. **`query-string` (`^7.1.3`)**: Không được import ở bất kỳ file nào trong `apps/mobile`, `apps/backend`, hay `packages/*`. `apps/mobile/src/lib/api.ts` dùng trực tiếp `URLSearchParams` chuẩn của JS/RN. → **Gỡ bỏ**.
2. **`expo-haptics` (`~58.0.8`)**: Không được import ở bất kỳ file nào và không khai báo trong `app.json` plugins. → **Gỡ bỏ**.

## 3. Các Dependency `RUNTIME_ENTRY` tại `@sakura/mobile` (KHÔNG xóa)
- `@expo/metro-runtime`: HMR & runtime cho Metro Web.
- `expo-font`: Peer dependency của `@expo/vector-icons`.
- `expo-linking`: Peer dependency của `expo-router`.
- `expo-splash-screen`: Quản lý splash screen trong Expo runtime.
- `react-dom`, `react-native-web`: Bắt buộc để build Web/PWA (`npm run build:web`).
- `react-native-screens`: Peer dependency của `expo-router` / React Navigation.
