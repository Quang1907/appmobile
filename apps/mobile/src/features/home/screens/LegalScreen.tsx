import { useQuery } from '@tanstack/react-query';
import React from 'react';
import { Text } from 'react-native';
import { SakuraCard, SakuraScreen, SectionHeader } from '../../../components/SakuraPrimitives';
import { apiRequest } from '../../../lib/api';
import { useSakuraTheme } from '../../../theme/sakuraTheme';

const FALLBACK_PRIVACY = `1. Dữ liệu thu thập: Sakura Japanese chỉ lưu email, tên hiển thị và tiến độ học tập (từ vựng, Kanji, ngữ pháp, SRS, XP) nhằm đồng bộ giữa các thiết bị iOS, Android và Website của bạn.

2. Quyền Micro & Giọng nói: Âm thanh luyện phát âm chỉ phục vụ nhận diện tiếng Nhật trực tiếp trong phiên luyện nói và không được ghi âm hay chia sẻ cho bên thứ ba ngoài mục đích chấm phát âm.

3. Quyền xóa dữ liệu vĩnh viễn: Bạn có toàn quyền tự xóa tài khoản và toàn bộ lịch sử học tập bất kỳ lúc nào tại mục Cài đặt → Xóa tài khoản vĩnh viễn (tuân thủ Apple App Store Guideline 5.1.1(v) và Google Play Data Safety).`;

const FALLBACK_TERMS = `• Nội dung từ điển, nghĩa tiếng Việt và nét viết Kanji chuẩn hóa từ các nguồn mã nguồn mở có giấy phép hợp lệ: JMdict / KANJIDIC2 / KRADFILE (EDRDG – CC BY-SA 4.0), KanjiVG (Ulrich Apel – CC BY-SA 3.0), Unicode Unihan kVietnamese (Unicode License v3), KanjiDictVN (MIT), JLPT Kanji Multilingual VI (CC BY-SA 4.0), OVDP Nhật–Việt (CC0 1.0), Vietnamese Wiktionary (CC BY-SA 4.0), OpenJLPT (MIT) và Tatoeba (CC BY 2.0 FR).

• Câu ví dụ và giải thích do AI tạo luôn được gắn nhãn tách biệt với từ điển chính thức và dùng cho mục đích tham khảo học tập.

• Gói FREE cung cấp lộ trình học cơ bản + Offline N5; gói PRO mở rộng toàn bộ gói Offline N5–N1 và lượt AI Teacher nâng cao.`;

export default function LegalPrivacyScreen() {
  const theme = useSakuraTheme();
  const metaQuery = useQuery({
    queryKey: ['jlpt-metadata-legal'],
    queryFn: () => apiRequest<{ configs?: Record<string, string | null> }>('/jlpt/metadata'),
  });

  const privacyText = metaQuery.data?.configs?.legal_privacy_vi || FALLBACK_PRIVACY;
  const termsText = metaQuery.data?.configs?.legal_terms_vi || FALLBACK_TERMS;

  return (
    <SakuraScreen>
      <SectionHeader title="Chính sách Quyền riêng tư (Privacy Policy)" />
      <SakuraCard>
        <Text style={{ fontSize: 13.5, color: theme.text, lineHeight: 21 }}>{privacyText}</Text>
      </SakuraCard>

      <SectionHeader title="Điều khoản sử dụng & Bản quyền học liệu" />
      <SakuraCard>
        <Text style={{ fontSize: 13.5, color: theme.text, lineHeight: 21 }}>{termsText}</Text>
      </SakuraCard>
    </SakuraScreen>
  );
}
