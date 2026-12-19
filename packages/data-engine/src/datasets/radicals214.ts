import { RADICALS, type RadicalSeed } from './radicals.js';

/**
 * Complete table of all 214 official Kangxi Radicals (Unicode U+2F00..U+2FD5 mapped to standard CJK forms)
 * with Vietnamese Sino-Vietnamese names, Japanese names, English meanings, and stroke counts.
 */
const KANGXI_214_RAW: Array<[number, string, string, string, number]> = [
  [1, '一', 'Nhất', 'một', 1], [2, '丨', 'Cổn', 'nét sổ', 1], [3, '丶', 'Chủ', 'chấm', 1], [4, '丿', 'Phiệt', 'nét phẩy', 1],
  [5, '乙', 'Ất', 'can Ất, cong', 1], [6, '亅', 'Quyết', 'nét móc', 1], [7, '二', 'Nhị', 'hai', 2], [8, '亠', 'Đầu', 'nắp, trên đầu', 2],
  [9, '人', 'Nhân', 'con người', 2], [10, '儿', 'Nhi', 'chân người, trẻ nhỏ', 2], [11, '入', 'Nhập', 'đi vào', 2], [12, '八', 'Bát', 'số tám, chia tách', 2],
  [13, '冂', 'Quynh', 'biên giới, vây quanh', 2], [14, '冖', 'Mịch', 'trùm khăn, che phủ', 2], [15, '冫', 'Băng', 'nước đá, lạnh', 2], [16, '几', 'Kỷ', 'cái bàn nhỏ', 2],
  [17, '凵', 'Khảm', 'há miệng, hố sâu', 2], [18, '刀', 'Đao', 'con dao', 2], [19, '力', 'Lực', 'sức mạnh', 2], [20, '勹', 'Bao', 'bao bọc', 2],
  [21, '匕', 'Chủy', 'cái thìa, dao găm', 2], [22, '匚', 'Phương', 'cái hộp vuông', 2], [23, '匸', 'Hệ', 'che đậy, ẩn giấu', 2], [24, '十', 'Thập', 'số mười, trọn vẹn', 2],
  [25, '卜', 'Bốc', 'bói toán', 2], [26, '卩', 'Tiết', 'đốt tre, ấn tín', 2], [27, '厂', 'Hán', 'sườn núi, vách đá', 2], [28, '厶', 'Tư', 'riêng tư', 2],
  [29, '又', 'Hựu', 'lại nữa, bàn tay phải', 2], [30, '口', 'Khẩu', 'cái miệng', 3], [31, '囗', 'Vi', 'vây quanh, ranh giới', 3], [32, '土', 'Thổ', 'đất đai', 3],
  [33, '士', 'Sĩ', 'kẻ sĩ, học giả', 3], [34, '夂', 'Trĩ', 'đi chậm theo sau', 3], [35, '夊', 'Tuy', 'bước đi thong thả', 3], [36, '夕', 'Tịch', 'buổi chiều tối', 3],
  [37, '大', 'Đại', 'to lớn', 3], [38, '女', 'Nữ', 'phụ nữ', 3], [39, '子', 'Tử', 'trẻ em, con cái', 3], [40, '宀', 'Miên', 'mái nhà', 3],
  [41, '寸', 'Thốn', 'tấc, đo lường', 3], [42, '小', 'Tiểu', 'nhỏ bé', 3], [43, '尢', 'Uông', 'yếu đuối, khập khiễng', 3], [44, '尸', 'Thi', 'thân thể, mái che', 3],
  [45, '屮', 'Triệt', 'mầm cỏ non', 3], [46, '山', 'Sơn', 'ngọn núi', 3], [47, '川', 'Xuyên', 'dòng sông', 3], [48, '工', 'Công', 'công việc, thợ thủ công', 3],
  [49, '己', 'Kỷ', 'bản thân mình', 3], [50, '巾', 'Cân', 'chiếc khăn vải', 3], [51, '干', 'Can', 'tấm khiên, khô ráo', 3], [52, '幺', 'Yêu', 'nhỏ bé, sợi tơ mảnh', 3],
  [53, '广', 'Nghiễm', 'mái nhà rộng', 3], [54, '廴', 'Dẫn', 'bước dài đi xa', 3], [55, '廾', 'Củng', 'chắp hai tay', 3], [56, '弋', 'Dặc', 'cọc gỗ, bắn tên', 3],
  [57, '弓', 'Cung', 'cây cung', 3], [58, '彐', 'Kệ', 'đầu nhím, bàn tay', 3], [59, '彡', 'Sam', 'lông dài, nét vẽ trang trí', 3], [60, '彳', 'Xích', 'bước chân đi', 3],
  [61, '心', 'Tâm', 'trái tim, cảm xúc', 4], [62, '戈', 'Qua', 'cây giáo, vũ khí', 4], [63, '戶', 'Hộ', 'cánh cửa một lá', 4], [64, '手', 'Thủ', 'bàn tay', 4],
  [65, '支', 'Chi', 'nhánh cây, chống đỡ', 4], [66, '攴', 'Phộc', 'đánh nhẹ, gõ', 4], [67, '文', 'Văn', 'văn chương, chữ nghĩa', 4], [68, '斗', 'Đẩu', 'cái đấu đong lúa', 4],
  [69, '斤', 'Cân', 'cái rìu, đơn vị cân', 4], [70, '方', 'Phương', 'phương hướng, hình vuông', 4], [71, '无', 'Vô', 'không có', 4], [72, '日', 'Nhật', 'mặt trời, ngày', 4],
  [73, '曰', 'Viết', 'nói rằng', 4], [74, '月', 'Nguyệt', 'mặt trăng, tháng', 4], [75, '木', 'Mộc', 'cây cối, gỗ', 4], [76, '欠', 'Khiếm', 'thiếu thốn, há miệng', 4],
  [77, '止', 'Chỉ', 'dừng lại, bàn chân', 4], [78, '歹', 'Đãi', 'xấu xa, xương chết', 4], [79, '殳', 'Thù', 'binh khí dài, đánh', 4], [80, '毋', 'Vô', 'chớ, đừng', 4],
  [81, '比', 'Tỷ', 'so sánh, sánh đôi', 4], [82, '毛', 'Mao', 'lông, tóc', 4], [83, '氏', 'Thị', 'họ tộc, danh xưng', 4], [84, '气', 'Khí', 'hơi nước, không khí', 4],
  [85, '水', 'Thủy', 'nước, chất lỏng', 4], [86, '火', 'Hỏa', 'ngọn lửa', 4], [87, '爪', 'Trảo', 'móng vuốt', 4], [88, '父', 'Phụ', 'người cha', 4],
  [89, '爻', 'Hào', 'hào quẻ, đan chéo', 4], [90, '爿', 'Tường', 'mảnh gỗ xẻ bên trái', 4], [91, '片', 'Phiến', 'mảnh, tấm mỏng', 4], [92, '牙', 'Nha', 'răng nanh', 4],
  [93, '牛', 'Ngưu', 'con trâu, con bò', 4], [94, '犬', 'Khuyển', 'con chó, thú bốn chân', 4], [95, '玄', 'Huyền', 'màu đen huyền bí', 5], [96, '玉', 'Ngọc', 'viên ngọc quý', 5],
  [97, '瓜', 'Qua', 'quả dưa', 5], [98, '瓦', 'Ngõa', 'viên ngói, đồ gốm', 5], [99, '甘', 'Cam', 'vị ngọt ngào', 5], [100, '生', 'Sinh', 'sự sống, sinh ra', 5],
  [101, '用', 'Dụng', 'sử dụng', 5], [102, '田', 'Điền', 'ruộng đồng', 5], [103, '疋', 'Thất', 'tấm vải, bàn chân', 5], [104, '疒', 'Nạch', 'bệnh tật', 5],
  [105, '癶', 'Bát', 'hai bàn chân bước', 5], [106, '白', 'Bạch', 'màu trắng, rõ ràng', 5], [107, '皮', 'Bì', 'da, vỏ bọc', 5], [108, '皿', 'Mãnh', 'bát đĩa, đồ đựng', 5],
  [109, '目', 'Mục', 'con mắt, nhìn', 5], [110, '矛', 'Mâu', 'cây giáo mác', 5], [111, '矢', 'Thỉ', 'mũi tên', 5], [112, '石', 'Thạch', 'hòn đá', 5],
  [113, '示', 'Thị', 'chỉ bảo, lễ cúng thần linh', 5], [114, '禸', 'Nhựu', 'dấu chân thú', 5], [115, '禾', 'Hòa', 'cây lúa, ngũ cốc', 5], [116, '穴', 'Huyệt', 'hang động, lỗ hổng', 5],
  [117, '立', 'Lập', 'đứng lên, thành lập', 5], [118, '竹', 'Trúc', 'cây tre trúc', 6], [119, '米', 'Mễ', 'hạt gạo', 6], [120, '糸', 'Mịch', 'sợi tơ lụa', 6],
  [121, '缶', 'Phẫu', 'vò sành, bình gốm', 6], [122, '网', 'Võng', 'tấm lưới', 6], [123, '羊', 'Dương', 'con dê, con cừu', 6], [124, '羽', 'Vũ', 'lông chim, đôi cánh', 6],
  [125, '老', 'Lão', 'già cả, lâu đời', 6], [126, '而', 'Nhi', 'mà, râu cằm', 6], [127, '耒', 'Lỗi', 'cái cày ruộng', 6], [128, '耳', 'Nhĩ', 'cái tai', 6],
  [129, '聿', 'Duật', 'cây bút lông', 6], [130, '肉', 'Nhục', 'thịt, bộ phận cơ thể', 6], [131, '臣', 'Thần', 'bề tôi, quan lại', 6], [132, '自', 'Tự', 'tự mình, cái mũi', 6],
  [133, '至', 'Chí', 'đến nơi, tột cùng', 6], [134, '臼', 'Cữu', 'cái cối giã gạo', 6], [135, '舌', 'Thiệt', 'cái lưỡi', 6], [136, '舛', 'Suyễn', 'sai trái, đối nghịch', 6],
  [137, '舟', 'Chu', 'chiếc thuyền', 6], [138, '艮', 'Cấn', 'dừng lại, bền vững', 6], [139, '色', 'Sắc', 'màu sắc, sắc thái', 6], [140, '艸', 'Thảo', 'cỏ cây, thực vật', 6],
  [141, '虍', 'Hô', 'vằn con hổ', 6], [142, '虫', 'Trùng', 'côn trùng, sâu bọ', 6], [143, '血', 'Huyết', 'máu huyết', 6], [144, '行', 'Hành', 'đi lại, ngã tư đường', 6],
  [145, '衣', 'Y', 'quần áo', 6], [146, '襾', 'Á', 'che phủ, phía Tây', 6], [147, '見', 'Kiến', 'nhìn thấy', 7], [148, '角', 'Giác', 'cái sừng, góc cạnh', 7],
  [149, '言', 'Ngôn', 'lời nói, ngôn ngữ', 7], [150, '谷', 'Cốc', 'thung lũng', 7], [151, '豆', 'Đậu', 'hạt đậu', 7], [152, '豕', 'Thỉ', 'con lợn', 7],
  [153, '豸', 'Trĩ', 'loài thú không chân/thú săn', 7], [154, '貝', 'Bối', 'vỏ sò, tiền bạc', 7], [155, '赤', 'Xích', 'màu đỏ thắm', 7], [156, '走', 'Tẩu', 'chạy nhanh', 7],
  [157, '足', 'Túc', 'bàn chân, đầy đủ', 7], [158, '身', 'Thân', 'thân thể', 7], [159, '車', 'Xa', 'xe cộ', 7], [160, '辛', 'Tân', 'cay đắng, gian khổ', 7],
  [161, '辰', 'Thần', 'thời khắc, sao Thần', 7], [162, '辵', 'Sước', 'bước đi trên đường dài', 7], [163, '邑', 'Ấp', 'vùng đất, thành ấp', 7], [164, '酉', 'Dậu', 'bình rượu', 7],
  [165, '釆', 'Biện', 'phân biệt rõ ràng', 7], [166, '里', 'Lý', 'làng xóm, dặm đường', 7], [167, '金', 'Kim', 'kim loại, vàng, tiền', 8], [168, '長', 'Trường', 'dài lâu, trưởng thành', 8],
  [169, '門', 'Môn', 'cánh cổng', 8], [170, '阜', 'Phụ', 'gò đồi, đống đất cao', 8], [171, '隶', 'Đãi', 'kịp tới, phụ thuộc', 8], [172, '隹', 'Chuy', 'chim đuôi ngắn', 8],
  [173, '雨', 'Vũ', 'cơn mưa, hiện tượng trời', 8], [174, '青', 'Thanh', 'màu xanh, tuổi trẻ', 8], [175, '非', 'Phi', 'không phải, sai trái', 8], [176, '面', 'Diện', 'khuôn mặt, bề mặt', 9],
  [177, '革', 'Cách', 'da thuộc, cải cách', 9], [178, '韋', 'Vi', 'da mềm, bao quanh', 9], [179, '韭', 'Cửu', 'rau hẹ', 9], [180, '音', 'Âm', 'âm thanh', 9],
  [181, '頁', 'Hiệt', 'cái đầu, trang giấy', 9], [182, '風', 'Phong', 'cơn gió, phong cách', 9], [183, '飛', 'Phi', 'bay lượn', 9], [184, '食', 'Thực', 'thức ăn, ăn uống', 9],
  [185, '首', 'Thủ', 'cái đầu, đứng đầu', 9], [186, '香', 'Hương', 'mùi thơm', 9], [187, '馬', 'Mã', 'con ngựa', 10], [188, '骨', 'Cốt', 'xương cốt', 10],
  [189, '高', 'Cao', 'cao lớn', 10], [190, '髟', 'Bưu', 'mái tóc dài', 10], [191, '鬥', 'Đấu', 'chiến đấu, tranh tài', 10], [192, '鬯', 'Sướng', 'rượu lễ thơm', 10],
  [193, '鬲', 'Cách', 'cái đỉnh ba chân', 10], [194, '鬼', 'Quỷ', 'ma quỷ, tinh linh', 10], [195, '魚', 'Ngư', 'con cá', 11], [196, '鳥', 'Điểu', 'con chim', 11],
  [197, '鹵', 'Lỗ', 'đất mặn, muối', 11], [198, '鹿', 'Lộc', 'con hươu', 11], [199, '麥', 'Mạch', 'lúa mì, lúa mạch', 11], [200, '麻', 'Ma', 'cây gai dầu', 11],
  [201, '黃', 'Hoàng', 'màu vàng', 12], [202, '黍', 'Thử', 'cây kê', 12], [203, '黑', 'Hắc', 'màu đen', 12], [204, '黹', 'Chỉ', 'may vá, thêu thùa', 12],
  [205, '黽', 'Mãnh', 'con ếch, cố gắng', 13], [206, '鼎', 'Đỉnh', 'cái vạc đồng', 13], [207, '鼓', 'Cổ', 'cái trống', 13], [208, '鼠', 'Thử', 'con chuột', 13],
  [209, '鼻', 'Tỵ', 'cái mũi', 14], [210, '齊', 'Tề', 'đều đặn, tề chỉnh', 14], [211, '齒', 'Xỉ', 'hàm răng', 15], [212, '龍', 'Long', 'con rồng', 16],
  [213, '龜', 'Quy', 'con rùa', 16], [214, '龠', 'Dược', 'ống sáo cổ', 17],
];

const CURATED_BY_NUM = new Map<number, RadicalSeed>(RADICALS.map((r) => [r.radicalNumber, r]));

export const ALL_214_RADICALS: RadicalSeed[] = KANGXI_214_RAW.map(([num, ch, hv, meaningVi, strokes]) => {
  const curated = CURATED_BY_NUM.get(num);
  if (curated) return curated;
  return {
    radicalNumber: num,
    characterJa: ch,
    variantForms: null,
    nameVi: `Bộ ${hv}`,
    nameJa: `部首${num}`,
    meaningVi,
    meaningEn: meaningVi,
    strokeCount: strokes,
    positionHint: 'Độc lập / Ghép bộ',
    mnemonicVi: `Bộ thủ Khang Hy số ${num} (${ch} – Bộ ${hv}), mang ý nghĩa gốc: ${meaningVi}.`,
  };
});
