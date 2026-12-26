export type MinigameSectionId = 'learn' | 'review' | 'drill';
export type MinigameModeId = 'vocab_match' | 'conjugation' | 'kanji_match' | 'grammar_match';

export interface MinigameCardDef {
  id: string;
  mode: MinigameModeId;
  title: string;
  subtitle: string;
  emoji: string;
  accentColor: string;
}

export interface MinigameSectionDef {
  id: MinigameSectionId;
  title: string;
  badge: string;
  description: string;
  timerSeconds: number;
  speedLabel: string;
  showHints: boolean;
  basePoints: number;
  speedBonusMultiplier: number;
  color: string;
  games: MinigameCardDef[];
}

/**
 * Modular Section Registry cho Sakura Mini-Game.
 * Sau này chỉ cần thêm game mới vào mảng `games` của từng section (`learn`, `review`, `drill`).
 */
export const MINIGAME_SECTIONS: MinigameSectionDef[] = [
  {
    id: 'learn',
    title: 'Section 1 · Học (Làm quen)',
    badge: 'Dễ · 15 giây/câu',
    description: 'Tốc độ chậm rãi, có hiển thị cách đọc & gợi ý để ghi nhớ sâu kiến thức mới.',
    timerSeconds: 15,
    speedLabel: '🐢 Nhịp chậm (15s)',
    showHints: true,
    basePoints: 10,
    speedBonusMultiplier: 1,
    color: '#10B981',
    games: [
      {
        id: 'learn-vocab',
        mode: 'vocab_match',
        title: 'Ghép nghĩa Từ vựng',
        subtitle: 'Nhìn từ tiếng Nhật & cách đọc, chọn nghĩa tiếng Việt',
        emoji: '🌸',
        accentColor: '#EC4899',
      },
      {
        id: 'learn-kanji',
        mode: 'kanji_match',
        title: 'Nhận diện Kanji',
        subtitle: 'Học âm Hán Việt & nghĩa kèm gợi ý mẹo nhớ',
        emoji: '漢',
        accentColor: '#8B5CF6',
      },
      {
        id: 'learn-grammar',
        mode: 'grammar_match',
        title: 'Hiểu mẫu Ngữ pháp',
        subtitle: 'Ghép mẫu ngữ pháp với ý nghĩa & tóm tắt cách dùng',
        emoji: '📘',
        accentColor: '#3B82F6',
      },
      {
        id: 'learn-conj',
        mode: 'conjugation',
        title: 'Tập chia thể Động từ',
        subtitle: 'Làm quen các thể た, て, ない, Khả năng',
        emoji: '⚡',
        accentColor: '#F59E0B',
      },
    ],
  },
  {
    id: 'review',
    title: 'Section 2 · Ôn (Củng cố)',
    badge: 'Trung bình · 9 giây/câu',
    description: 'Tốc độ vừa phải, ẩn gợi ý mặc định để kiểm tra trí nhớ thực chất và giữ chuỗi combo.',
    timerSeconds: 9,
    speedLabel: '🚶 Nhịp vừa (9s)',
    showHints: false,
    basePoints: 15,
    speedBonusMultiplier: 2,
    color: '#F59E0B',
    games: [
      {
        id: 'review-vocab',
        mode: 'vocab_match',
        title: 'Ôn nhanh Từ vựng',
        subtitle: 'Nhớ nghĩa tức thì không cần gợi ý',
        emoji: '🎯',
        accentColor: '#EC4899',
      },
      {
        id: 'review-kanji',
        mode: 'kanji_match',
        title: 'Ôn tập Kanji',
        subtitle: 'Phân biệt mặt chữ Hán & âm Hán Việt chuẩn',
        emoji: '🈷️',
        accentColor: '#8B5CF6',
      },
      {
        id: 'review-grammar',
        mode: 'grammar_match',
        title: 'Ôn tập Ngữ pháp',
        subtitle: 'Nhận diện nhanh sắc thái & ý nghĩa ngữ pháp',
        emoji: '🧩',
        accentColor: '#3B82F6',
      },
      {
        id: 'review-conj',
        mode: 'conjugation',
        title: 'Ôn chia thể Động từ',
        subtitle: 'Chọn đúng dạng chia thể trong 9 giây',
        emoji: '🔄',
        accentColor: '#F59E0B',
      },
    ],
  },
  {
    id: 'drill',
    title: 'Section 3 · Luyện (Phản xạ tốc độ)',
    badge: 'Khó · 5 giây/câu',
    description: 'Thử thách phản xạ cực nhanh 5 giây/câu! Trả lời càng nhanh điểm Speed Bonus càng cao.',
    timerSeconds: 5,
    speedLabel: '⚡ Phản xạ nhanh (5s)',
    showHints: false,
    basePoints: 20,
    speedBonusMultiplier: 4,
    color: '#EF4444',
    games: [
      {
        id: 'drill-conj',
        mode: 'conjugation',
        title: 'Siêu tốc Chia thể',
        subtitle: 'Phản xạ chia thể động từ trong 5 giây',
        emoji: '🔥',
        accentColor: '#EF4444',
      },
      {
        id: 'drill-vocab',
        mode: 'vocab_match',
        title: 'Phản xạ Từ vựng',
        subtitle: 'Bật nghĩa tiếng Việt trong tích tắc',
        emoji: '⚡',
        accentColor: '#EC4899',
      },
      {
        id: 'drill-kanji',
        mode: 'kanji_match',
        title: 'Tốc độ Kanji',
        subtitle: 'Đọc vị Hán Việt & nghĩa siêu tốc',
        emoji: '⚔️',
        accentColor: '#8B5CF6',
      },
      {
        id: 'drill-grammar',
        mode: 'grammar_match',
        title: 'Phản xạ Ngữ pháp',
        subtitle: 'Chốt nhanh ý nghĩa mẫu ngữ pháp JLPT',
        emoji: '🚀',
        accentColor: '#3B82F6',
      },
    ],
  },
];
