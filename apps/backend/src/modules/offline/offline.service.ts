import { AppError } from '../../shared/errors/AppError.js';
import { offlineRepository } from './offline.repository.js';
import type { OfflineBundleDownloadDto, OfflinePackagesResponseDto, UserPlan } from './offline.types.js';

const VALID_JLPT_CODES = new Set(['N5', 'N4', 'N3', 'N2', 'N1']);

function groupByNumberKey<T extends Record<string, unknown>>(rows: T[], keyField: string): Map<number, T[]> {
  const map = new Map<number, T[]>();
  for (const row of rows) {
    const key = Number(row[keyField]);
    const list = map.get(key);
    if (list) list.push(row);
    else map.set(key, [row]);
  }
  return map;
}

export const offlineService = {
  async listPackages(userPlan: UserPlan): Promise<OfflinePackagesResponseDto> {
    const packages = await offlineRepository.findAllPackages();
    return {
      userPlan,
      packages: packages.map((p) => ({
        id: Number(p.id),
        packageCode: p.package_code,
        jlptCode: p.jlpt_code,
        titleVi: p.title_vi,
        version: p.version,
        vocabCount: Number(p.vocab_count),
        kanjiCount: Number(p.kanji_count),
        grammarCount: Number(p.grammar_count),
        sentenceCount: Number(p.sentence_count),
        sizeBytes: Number(p.size_bytes),
        checksumSha256: p.checksum_sha256,
        isProOnly: Boolean(p.is_pro_only),
        canDownload: !p.is_pro_only || userPlan === 'PRO',
        updatedAt: p.updated_at,
      })),
    };
  },

  async buildBundleForDownload(rawJlptCode: string, userPlan: UserPlan): Promise<OfflineBundleDownloadDto> {
    const jlptCode = rawJlptCode.toUpperCase();
    if (!VALID_JLPT_CODES.has(jlptCode)) {
      throw AppError.badRequest('INVALID_LEVEL', 'Cấp độ JLPT không hợp lệ.');
    }

    const pkg = await offlineRepository.findPackageByJlptCode(jlptCode);
    if (!pkg) {
      throw AppError.notFound('Không tìm thấy gói dữ liệu offline.');
    }

    if (pkg.is_pro_only && userPlan !== 'PRO') {
      throw AppError.forbidden(
        'PRO_REQUIRED',
        `Gói offline JLPT ${jlptCode} thuộc gói Sakura PRO. Nâng cấp PRO để tải trọn bộ N5–N1 học không cần mạng!`
      );
    }

    const jlptRow = await offlineRepository.findJlptLevelIdByCode(jlptCode);
    const jlptId = Number(jlptRow!.id);

    const { lessons, vocabulary, kanji, radicals, grammar, sentences, readingPassages } =
      await offlineRepository.findCoreEntitiesByJlptId(jlptId);

    const { vocabTags, kanjiReadings, kanjiStrokes, grammarPatterns, grammarRules, readingQuestions } =
      await offlineRepository.findChildRelations({
        vocabIds: vocabulary.map((v) => Number(v.id)),
        kanjiIds: kanji.map((k) => Number(k.id)),
        grammarIds: grammar.map((g) => Number(g.id)),
        passageIds: readingPassages.map((p) => Number(p.id)),
      });

    // O(N) Map indexing instead of O(N*M) nested Array.filter
    const vocabTagsMap = new Map<number, string[]>();
    for (const t of vocabTags) {
      const vid = Number(t.vocabulary_id);
      const list = vocabTagsMap.get(vid);
      if (list) list.push(String(t.tag));
      else vocabTagsMap.set(vid, [String(t.tag)]);
    }
    const kanjiReadingsMap = groupByNumberKey(kanjiReadings, 'kanji_id');
    const kanjiStrokesMap = groupByNumberKey(kanjiStrokes, 'kanji_id');
    const grammarPatternsMap = groupByNumberKey(grammarPatterns, 'grammar_id');
    const grammarRulesMap = groupByNumberKey(grammarRules, 'grammar_id');
    const readingQuestionsMap = groupByNumberKey(readingQuestions, 'passage_id');

    const bundle = {
      packageCode: pkg.package_code,
      jlptCode,
      version: pkg.version,
      checksumSha256: pkg.checksum_sha256,
      downloadedAt: new Date().toISOString(),
      lessons,
      vocabulary: vocabulary.map((v) => ({
        ...v,
        jlptCode,
        tags: vocabTagsMap.get(Number(v.id)) ?? [],
      })),
      kanji: kanji.map((k) => ({
        ...k,
        jlptCode,
        readings: kanjiReadingsMap.get(Number(k.id)) ?? [],
        strokes: kanjiStrokesMap.get(Number(k.id)) ?? [],
      })),
      radicals,
      grammar: grammar.map((g) => ({
        ...g,
        jlptCode,
        patterns: grammarPatternsMap.get(Number(g.id)) ?? [],
        compatibilityRules: grammarRulesMap.get(Number(g.id)) ?? [],
      })),
      sentences,
      readingPassages: readingPassages.map((p) => ({
        ...p,
        jlptCode,
        questions: readingQuestionsMap.get(Number(p.id)) ?? [],
      })),
    };

    const sizeBytes = Buffer.byteLength(JSON.stringify(bundle), 'utf-8');
    return { sizeBytes, bundle };
  },
};
