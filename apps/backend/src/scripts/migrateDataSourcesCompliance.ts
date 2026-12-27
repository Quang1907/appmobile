import { executeSql, queryRows } from '../db/pool.js';

interface SourceComplianceSeed {
  code: string;
  copyrightHolder: string | null;
  licenseVersion: string;
  licenseUrl: string;
  repositoryUrl: string | null;
  dataScopeVi: string;
  isModified: boolean;
  modificationDescription: string;
  verificationStatus: 'VERIFIED' | 'PENDING_VERIFICATION' | 'RESTRICTED';
  obligations: {
    requiresAttribution: boolean;
    requiresAuthorCredit: boolean;
    requiresLicenseNotice: boolean;
    requiresShareAlike: boolean;
    requiresChangeNotice: boolean;
    allowsCommercialUse: boolean | null;
    allowsModification: boolean | null;
    allowsRedistribution: boolean | null;
    obligationNotes: string;
  };
  noticeContent: string;
}

const COMPLIANCE_SEEDS: SourceComplianceSeed[] = [
  {
    code: 'jmdict',
    copyrightHolder: 'Electronic Dictionary Research and Development Group (EDRDG)',
    licenseVersion: '4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    repositoryUrl: 'https://www.edrdg.org/jmdict/j_jmdict.html',
    dataScopeVi: 'Từ vựng tiếng Nhật (Kanji, Hiragana/Katakana, từ loại, nhóm động từ, nhiều nghĩa tiếng Anh).',
    isModified: true,
    modificationDescription: 'Chuẩn hóa cấu trúc bảng quan hệ MySQL, tách senses, bổ sung romaji và ánh xạ nghĩa tiếng Việt.',
    verificationStatus: 'VERIFIED',
    obligations: {
      requiresAttribution: true,
      requiresAuthorCredit: true,
      requiresLicenseNotice: true,
      requiresShareAlike: true,
      requiresChangeNotice: true,
      allowsCommercialUse: true,
      allowsModification: true,
      allowsRedistribution: true,
      obligationNotes: 'CC BY-SA 4.0: Bắt buộc ghi công EDRDG, dẫn link giấy phép, giữ thông báo bản quyền, thông báo thay đổi và áp dụng ShareAlike nếu phân phối Adapted Material.',
    },
    noticeContent: 'This application uses the JMdict/EDICT dictionary files. These files are the property of the Electronic Dictionary Research and Development Group, and are used in conformance with the Group\'s licence (CC BY-SA 4.0).',
  },
  {
    code: 'kanjidic2',
    copyrightHolder: 'Electronic Dictionary Research and Development Group (EDRDG)',
    licenseVersion: '4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    repositoryUrl: 'https://www.edrdg.org/wiki/index.php/KANJIDIC_Project',
    dataScopeVi: 'Thông tin chữ Hán Kanji (Onyomi, Kunyomi, số nét, cấp độ JLPT, bộ thủ chính, nghĩa tiếng Anh).',
    isModified: true,
    modificationDescription: 'Chuẩn hóa theo bảng kanji & kanji_readings, kết hợp âm Hán Việt từ Unihan/KanjiDictVN.',
    verificationStatus: 'VERIFIED',
    obligations: {
      requiresAttribution: true,
      requiresAuthorCredit: true,
      requiresLicenseNotice: true,
      requiresShareAlike: true,
      requiresChangeNotice: true,
      allowsCommercialUse: true,
      allowsModification: true,
      allowsRedistribution: true,
      obligationNotes: 'CC BY-SA 4.0: Ghi công EDRDG, dẫn link giấy phép, thông báo thay đổi và đánh giá ShareAlike khi phân phối dữ liệu phái sinh.',
    },
    noticeContent: 'This application uses the KANJIDIC2 dictionary files, property of the Electronic Dictionary Research and Development Group (EDRDG), licensed under CC BY-SA 4.0.',
  },
  {
    code: 'kanjivg',
    copyrightHolder: 'Ulrich Apel & KanjiVG Contributors',
    licenseVersion: '3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    repositoryUrl: 'https://github.com/KanjiVG/kanjivg',
    dataScopeVi: 'Dữ liệu vector SVG thứ tự nét viết Kanji (25.206 nét) và cấu trúc vị trí bộ thủ (kvg:element, kvg:position).',
    isModified: true,
    modificationDescription: 'Trích xuất tọa độ đường dẫn SVG, tọa độ điểm bắt đầu và phân tích vị trí bộ thủ vào bảng kanji_strokes & kanji_radicals.',
    verificationStatus: 'VERIFIED',
    obligations: {
      requiresAttribution: true,
      requiresAuthorCredit: true,
      requiresLicenseNotice: true,
      requiresShareAlike: true,
      requiresChangeNotice: true,
      allowsCommercialUse: true,
      allowsModification: true,
      allowsRedistribution: true,
      obligationNotes: 'CC BY-SA 3.0: Bắt buộc ghi công Ulrich Apel / KanjiVG, dẫn link giấy phép, thông báo thay đổi và áp dụng ShareAlike cho dữ liệu nét viết phái sinh.',
    },
    noticeContent: 'Kanji stroke order diagrams and component structure are derived from KanjiVG (Copyright © 2009-2026 Ulrich Apel), licensed under Creative Commons Attribution-ShareAlike 3.0.',
  },
  {
    code: 'tatoeba',
    copyrightHolder: 'Tatoeba Contributors (Individual Sentence Authors)',
    licenseVersion: '2.0 FR',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/fr/',
    repositoryUrl: 'https://tatoeba.org/en/downloads',
    dataScopeVi: 'Câu ví dụ tiếng Nhật thực tế và bản dịch đối chiếu có liên kết với từ vựng/ngữ pháp.',
    isModified: true,
    modificationDescription: 'Tách token câu học tập, bổ sung cách đọc Hiragana/Romaji và kiểm duyệt chất lượng qua AI Validation Engine.',
    verificationStatus: 'VERIFIED',
    obligations: {
      requiresAttribution: true,
      requiresAuthorCredit: true,
      requiresLicenseNotice: true,
      requiresShareAlike: false,
      requiresChangeNotice: true,
      allowsCommercialUse: true,
      allowsModification: true,
      allowsRedistribution: true,
      obligationNotes: 'CC BY 2.0 FR: Bắt buộc ghi công Tatoeba và tác giả từng câu (nếu có), dẫn link giấy phép, thông báo thay đổi và kiểm tra điều kiện riêng của từng câu.',
    },
    noticeContent: 'Example sentences include content from Tatoeba.org contributors, licensed under CC BY 2.0 FR. Individual sentence IDs and authorship are preserved where available.',
  },
  {
    code: 'openjlpt_vnjp',
    copyrightHolder: 'OpenJLPT / VNJP / Bunchaway / NihongoFree Community Contributors (Chưa xác minh đầy đủ từng nguồn con)',
    licenseVersion: '4.0 (Cần rà soát nguồn con)',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    repositoryUrl: 'https://github.com/openjlpt',
    dataScopeVi: 'Tổng hợp danh mục ngữ pháp & từ vựng tham chiếu JLPT tiếng Việt.',
    isModified: true,
    modificationDescription: 'Chuẩn hóa cấu trúc bài học, quy tắc chia thể và biên tập giải thích tiếng Việt.',
    verificationStatus: 'PENDING_VERIFICATION',
    obligations: {
      requiresAttribution: true,
      requiresAuthorCredit: true,
      requiresLicenseNotice: true,
      requiresShareAlike: true,
      requiresChangeNotice: true,
      allowsCommercialUse: null,
      allowsModification: true,
      allowsRedistribution: null,
      obligationNotes: 'Chưa xác minh đầy đủ quyền phân phối thương mại của các nguồn cộng đồng tổng hợp (VNJP/Bunchaway/NihongoFree). Đang đánh dấu PENDING_VERIFICATION.',
    },
    noticeContent: 'Pending full upstream license verification for bundled community Vietnamese grammar notes (OpenJLPT / VNJP / Bunchaway / NihongoFree).',
  },
  {
    code: 'kradfile',
    copyrightHolder: 'Electronic Dictionary Research and Development Group (EDRDG)',
    licenseVersion: '4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    repositoryUrl: 'https://www.edrdg.org/krad/kradinf.html',
    dataScopeVi: 'Phân rã đầy đủ các bộ thủ cấu thành cho 2.389 chữ Kanji (10.907 liên kết kanji_radicals).',
    isModified: true,
    modificationDescription: 'Ánh xạ toàn bộ ký tự biến thể KRADFILE sang 214 bộ thủ Khang Hy chuẩn.',
    verificationStatus: 'VERIFIED',
    obligations: {
      requiresAttribution: true,
      requiresAuthorCredit: true,
      requiresLicenseNotice: true,
      requiresShareAlike: true,
      requiresChangeNotice: true,
      allowsCommercialUse: true,
      allowsModification: true,
      allowsRedistribution: true,
      obligationNotes: 'CC BY-SA 4.0: Ghi công EDRDG, dẫn link giấy phép, giữ thông báo bản quyền và thông báo thay đổi.',
    },
    noticeContent: 'Kanji radical decomposition uses KRADFILE/RADKFILE from EDRDG, licensed under CC BY-SA 4.0.',
  },
  {
    code: 'sakura_curated',
    copyrightHolder: 'Sakura Japanese Editorial Team',
    licenseVersion: '1.0.0 (Internal / Proprietary)',
    licenseUrl: 'https://sakurajapanese.app',
    repositoryUrl: null,
    dataScopeVi: 'Nội dung biên soạn nội bộ: quy tắc tương thích ngữ pháp, bài đọc hiểu, hội thoại, giải thích tiếng Việt.',
    isModified: false,
    modificationDescription: 'Nội dung biên soạn gốc của dự án (chưa cấp phép phân phối lại ra bên ngoài).',
    verificationStatus: 'PENDING_VERIFICATION',
    obligations: {
      requiresAttribution: true,
      requiresAuthorCredit: true,
      requiresLicenseNotice: true,
      requiresShareAlike: false,
      requiresChangeNotice: false,
      allowsCommercialUse: null,
      allowsModification: false,
      allowsRedistribution: false,
      obligationNotes: 'Proprietary: Không tự động cho phép sử dụng thương mại hoặc phân phối lại bởi bên thứ ba nếu chưa có văn bản xác nhận quyền sử dụng.',
    },
    noticeContent: 'Sakura Japanese Linguistic Editorial Dataset — Proprietary project content. All rights reserved unless explicitly stated.',
  },
  {
    code: 'unihan',
    copyrightHolder: 'Unicode, Inc.',
    licenseVersion: 'v3',
    licenseUrl: 'https://www.unicode.org/license.txt',
    repositoryUrl: 'https://www.unicode.org/Public/UCD/latest/ucd/Unihan.zip',
    dataScopeVi: 'Trường kVietnamese (âm Hán Việt chuẩn Unicode) cho các chữ Kanji.',
    isModified: true,
    modificationDescription: 'Trích xuất trường kVietnamese và chuẩn hóa chữ hoa Hán Việt cho từng chữ Kanji.',
    verificationStatus: 'VERIFIED',
    obligations: {
      requiresAttribution: true,
      requiresAuthorCredit: true,
      requiresLicenseNotice: true,
      requiresShareAlike: false,
      requiresChangeNotice: false,
      allowsCommercialUse: true,
      allowsModification: true,
      allowsRedistribution: true,
      obligationNotes: 'Unicode License v3: Giữ nguyên copyright notice & permission notice của Unicode, Inc.; tuân thủ hạn chế sử dụng tên/thương hiệu Unicode.',
    },
    noticeContent: 'Copyright © 1991-2026 Unicode, Inc. All rights reserved. Distributed under the Terms of Use in https://www.unicode.org/copyright.html (Unicode License v3).',
  },
  {
    code: 'viwiktionary',
    copyrightHolder: 'Wiktionary Contributors (via Kaikki / Wiktextract)',
    licenseVersion: '4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    repositoryUrl: 'https://kaikki.org/dictionary/Japanese/',
    dataScopeVi: 'Nghĩa tiếng Việt bổ sung cho từ vựng tiếng Nhật.',
    isModified: true,
    modificationDescription: 'Lọc và chuẩn hóa nghĩa tiếng Việt gọn theo từng từ loại.',
    verificationStatus: 'VERIFIED',
    obligations: {
      requiresAttribution: true,
      requiresAuthorCredit: true,
      requiresLicenseNotice: true,
      requiresShareAlike: true,
      requiresChangeNotice: true,
      allowsCommercialUse: true,
      allowsModification: true,
      allowsRedistribution: true,
      obligationNotes: 'CC BY-SA 4.0: Ghi công cộng đồng Wiktionary / Kaikki, dẫn link giấy phép, thông báo thay đổi và áp dụng ShareAlike.',
    },
    noticeContent: 'Vietnamese lexical definitions include material from Vietnamese Wiktionary (via Wiktextract/Kaikki), licensed under CC BY-SA 4.0.',
  },
  {
    code: 'kanjidic_vn',
    copyrightHolder: 'trungnt2910 & KanjiDictVN Contributors',
    licenseVersion: 'MIT',
    licenseUrl: 'https://opensource.org/licenses/MIT',
    repositoryUrl: 'https://github.com/trungnt2910/KanjiDictVN',
    dataScopeVi: 'Âm Hán Việt và định nghĩa tiếng Việt cho các chữ Kanji.',
    isModified: true,
    modificationDescription: 'Chuẩn hóa và hợp nhất với danh mục 2.389 Kanji của hệ thống.',
    verificationStatus: 'VERIFIED',
    obligations: {
      requiresAttribution: true,
      requiresAuthorCredit: true,
      requiresLicenseNotice: true,
      requiresShareAlike: false,
      requiresChangeNotice: false,
      allowsCommercialUse: true,
      allowsModification: true,
      allowsRedistribution: true,
      obligationNotes: 'MIT License: Bắt buộc giữ copyright notice và toàn văn giấy phép MIT trong phần thông báo bản quyền.',
    },
    noticeContent: 'KanjiDictVN — MIT License. Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files, subject to including the original copyright notice and permission notice.',
  },
  {
    code: 'jlpt_kanji_vi',
    copyrightHolder: 'orme-jp & JLPT Kanji Dataset Contributors',
    licenseVersion: '4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    repositoryUrl: 'https://github.com/orme-jp/jlpt-kanji',
    dataScopeVi: 'Phân cấp JLPT N5–N1 và nghĩa tiếng Việt cho chữ Kanji.',
    isModified: true,
    modificationDescription: 'Ánh xạ cấp độ JLPT và bổ sung nghĩa tiếng Việt cho các Kanji còn thiếu.',
    verificationStatus: 'VERIFIED',
    obligations: {
      requiresAttribution: true,
      requiresAuthorCredit: true,
      requiresLicenseNotice: true,
      requiresShareAlike: true,
      requiresChangeNotice: true,
      allowsCommercialUse: true,
      allowsModification: true,
      allowsRedistribution: true,
      obligationNotes: 'CC BY-SA 4.0: Ghi công tác giả, dẫn link giấy phép, thông báo thay đổi và ShareAlike.',
    },
    noticeContent: 'JLPT Kanji Multilingual Dataset (orme-jp), licensed under CC BY-SA 4.0.',
  },
  {
    code: 'ovdp_nhatviet',
    copyrightHolder: 'Hồ Ngọc Đức & OVDP Contributors',
    licenseVersion: '1.0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    repositoryUrl: 'https://github.com/catusf/tudien',
    dataScopeVi: 'Từ điển Nhật–Việt chuẩn hóa nghĩa tiếng Việt cho kho từ vựng.',
    isModified: true,
    modificationDescription: 'Lọc nghĩa chính và ánh xạ theo cặp (Kanji, Hiragana) của bảng vocabulary.',
    verificationStatus: 'VERIFIED',
    obligations: {
      requiresAttribution: false,
      requiresAuthorCredit: false,
      requiresLicenseNotice: false,
      requiresShareAlike: false,
      requiresChangeNotice: false,
      allowsCommercialUse: true,
      allowsModification: true,
      allowsRedistribution: true,
      obligationNotes: 'CC0 1.0 Public Domain Dedication: Không bắt buộc ghi công theo pháp lý, nhưng hệ thống vẫn ghi nguồn để đảm bảo tính minh bạch và truy xuất dữ liệu.',
    },
    noticeContent: 'OVDP / Hồ Ngọc Đức Japanese-Vietnamese Dictionary — Dedicated to the Public Domain under CC0 1.0.',
  },
  {
    code: 'openjlpt_cc',
    copyrightHolder: 'evanclan & OpenJLPT Contributors',
    licenseVersion: '4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    repositoryUrl: 'https://github.com/evanclan/OpenJLPT',
    dataScopeVi: 'Kho mẫu ngữ pháp JLPT N5–N1 (cấu trúc, công thức kết hợp, biên dịch tiếng Việt).',
    isModified: true,
    modificationDescription: 'Biên dịch giải thích tiếng Việt, chuẩn hóa quy tắc grammar_compatibility và gán bài học.',
    verificationStatus: 'VERIFIED',
    obligations: {
      requiresAttribution: true,
      requiresAuthorCredit: true,
      requiresLicenseNotice: true,
      requiresShareAlike: true,
      requiresChangeNotice: true,
      allowsCommercialUse: true,
      allowsModification: true,
      allowsRedistribution: true,
      obligationNotes: 'CC BY-SA 4.0: Ghi công OpenJLPT, dẫn link giấy phép, thông báo thay đổi và ShareAlike cho phần dữ liệu phái sinh.',
    },
    noticeContent: 'OpenJLPT Grammar Dataset (evanclan/OpenJLPT), compiled and translated for Vietnamese learners under CC BY-SA 4.0.',
  },
  {
    code: 'jlpt_grammar_cards_mit',
    copyrightHolder: 'panda-pig & JLPT Grammar Cards Contributors',
    licenseVersion: 'MIT',
    licenseUrl: 'https://opensource.org/licenses/MIT',
    repositoryUrl: 'https://github.com/panda-pig/jlpt-grammar-cards',
    dataScopeVi: 'Bộ thẻ ngữ pháp JLPT N5–N1 (mẫu câu, cấu trúc, ví dụ tham chiếu).',
    isModified: true,
    modificationDescription: 'Biên dịch tiếng Việt, chuẩn hóa grammar_patterns và đối chiếu trùng lặp.',
    verificationStatus: 'VERIFIED',
    obligations: {
      requiresAttribution: true,
      requiresAuthorCredit: true,
      requiresLicenseNotice: true,
      requiresShareAlike: false,
      requiresChangeNotice: false,
      allowsCommercialUse: true,
      allowsModification: true,
      allowsRedistribution: true,
      obligationNotes: 'MIT License: Bắt buộc giữ nguyên copyright notice và toàn văn giấy phép MIT.',
    },
    noticeContent: 'JLPT Grammar Cards (panda-pig/jlpt-grammar-cards) — MIT License. Original copyright and permission notice retained.',
  },
];

async function addColumnIfMissing(table: string, column: string, definition: string) {
  const existing = await queryRows(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  if (existing.length === 0) {
    await executeSql(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
  }
}

async function main() {
  // 1. Safely extend existing `data_sources` table without touching existing data
  await addColumnIfMissing('data_sources', 'copyright_holder', 'VARCHAR(255) NULL AFTER name');
  await addColumnIfMissing('data_sources', 'license_version', 'VARCHAR(64) NULL AFTER license_name');
  await addColumnIfMissing('data_sources', 'repository_url', 'VARCHAR(500) NULL AFTER source_url');
  await addColumnIfMissing('data_sources', 'data_scope_vi', 'TEXT NULL AFTER attribution_text');
  await addColumnIfMissing('data_sources', 'is_modified', 'TINYINT(1) NOT NULL DEFAULT 1 AFTER data_scope_vi');
  await addColumnIfMissing('data_sources', 'modification_description', 'TEXT NULL AFTER is_modified');
  await addColumnIfMissing('data_sources', 'import_date', 'DATETIME NULL AFTER version');
  await addColumnIfMissing(
    'data_sources',
    'verification_status',
    "ENUM('VERIFIED','PENDING_VERIFICATION','RESTRICTED') NOT NULL DEFAULT 'PENDING_VERIFICATION' AFTER is_official"
  );

  // 2. Create 3 additive compliance tables
  await executeSql(`
    CREATE TABLE IF NOT EXISTS data_source_obligations (
      id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      source_id INT UNSIGNED NOT NULL UNIQUE,
      requires_attribution TINYINT(1) NOT NULL DEFAULT 1,
      requires_author_credit TINYINT(1) NOT NULL DEFAULT 1,
      requires_license_notice TINYINT(1) NOT NULL DEFAULT 1,
      requires_share_alike TINYINT(1) NOT NULL DEFAULT 0,
      requires_change_notice TINYINT(1) NOT NULL DEFAULT 0,
      allows_commercial_use TINYINT(1) NULL,
      allows_modification TINYINT(1) NULL,
      allows_redistribution TINYINT(1) NULL,
      obligation_notes TEXT NOT NULL,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT fk_dso_source FOREIGN KEY (source_id) REFERENCES data_sources(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await executeSql(`
    CREATE TABLE IF NOT EXISTS data_source_notices (
      id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      source_id INT UNSIGNED NOT NULL,
      notice_type ENUM('copyright','license_text','attribution','trademark','disclaimer') NOT NULL DEFAULT 'attribution',
      notice_content TEXT NOT NULL,
      notice_language VARCHAR(16) NOT NULL DEFAULT 'en',
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_dsn_source_type (source_id, notice_type),
      CONSTRAINT fk_dsn_source FOREIGN KEY (source_id) REFERENCES data_sources(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await executeSql(`
    CREATE TABLE IF NOT EXISTS data_source_change_history (
      id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      source_id INT UNSIGNED NOT NULL,
      original_version VARCHAR(64) NULL,
      new_version VARCHAR(64) NOT NULL,
      change_description TEXT NOT NULL,
      changed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_dsch_source FOREIGN KEY (source_id) REFERENCES data_sources(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // 3. Populate compliance metadata for existing 14 sources (idempotent)
  const existingSources = await queryRows('SELECT id, code, version, created_at FROM data_sources');
  const idByCode = new Map(existingSources.map((r) => [String(r.code), { id: Number(r.id), version: String(r.version ?? ''), createdAt: r.created_at }]));

  let updatedCount = 0;
  for (const seed of COMPLIANCE_SEEDS) {
    const row = idByCode.get(seed.code);
    if (!row) continue;

    await executeSql(
      `UPDATE data_sources
       SET copyright_holder = ?, license_version = ?, license_url = COALESCE(NULLIF(license_url, ''), ?),
           repository_url = ?, data_scope_vi = ?, is_modified = ?, modification_description = ?,
           import_date = COALESCE(import_date, created_at), verification_status = ?
       WHERE id = ?`,
      [
        seed.copyrightHolder,
        seed.licenseVersion,
        seed.licenseUrl,
        seed.repositoryUrl,
        seed.dataScopeVi,
        seed.isModified ? 1 : 0,
        seed.modificationDescription,
        seed.verificationStatus,
        row.id,
      ]
    );

    const ob = seed.obligations;
    await executeSql(
      `INSERT INTO data_source_obligations
        (source_id, requires_attribution, requires_author_credit, requires_license_notice,
         requires_share_alike, requires_change_notice, allows_commercial_use,
         allows_modification, allows_redistribution, obligation_notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         requires_attribution = VALUES(requires_attribution),
         requires_author_credit = VALUES(requires_author_credit),
         requires_license_notice = VALUES(requires_license_notice),
         requires_share_alike = VALUES(requires_share_alike),
         requires_change_notice = VALUES(requires_change_notice),
         allows_commercial_use = VALUES(allows_commercial_use),
         allows_modification = VALUES(allows_modification),
         allows_redistribution = VALUES(allows_redistribution),
         obligation_notes = VALUES(obligation_notes)`,
      [
        row.id,
        ob.requiresAttribution ? 1 : 0,
        ob.requiresAuthorCredit ? 1 : 0,
        ob.requiresLicenseNotice ? 1 : 0,
        ob.requiresShareAlike ? 1 : 0,
        ob.requiresChangeNotice ? 1 : 0,
        ob.allowsCommercialUse === null ? null : ob.allowsCommercialUse ? 1 : 0,
        ob.allowsModification === null ? null : ob.allowsModification ? 1 : 0,
        ob.allowsRedistribution === null ? null : ob.allowsRedistribution ? 1 : 0,
        ob.obligationNotes,
      ]
    );

    await executeSql(
      `INSERT INTO data_source_notices (source_id, notice_type, notice_content, notice_language)
       VALUES (?, 'attribution', ?, 'en')
       ON DUPLICATE KEY UPDATE notice_content = VALUES(notice_content)`,
      [row.id, seed.noticeContent]
    );

    const hist = await queryRows(
      'SELECT id FROM data_source_change_history WHERE source_id = ? LIMIT 1',
      [row.id]
    );
    if (hist.length === 0) {
      await executeSql(
        `INSERT INTO data_source_change_history (source_id, original_version, new_version, change_description)
         VALUES (?, NULL, ?, ?)`,
        [row.id, row.version || seed.licenseVersion, seed.modificationDescription]
      );
    }

    updatedCount += 1;
  }

  console.log(JSON.stringify({ migrated: true, sourcesUpdated: updatedCount, totalSources: existingSources.length }, null, 2));
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
