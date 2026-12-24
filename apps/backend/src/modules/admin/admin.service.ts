import { ADMIN_RESOURCES, kanaToRomaji } from '@sakura/shared';
import { AppError } from '../../shared/errors/AppError.js';
import { sha256Hex } from '../../shared/utils/crypto.js';
import * as adminRepo from './admin.repository.js';
import type { PromoteAiGenerationInput } from './admin.types.js';
import { getResourceCatalog } from './generic.service.js';

export async function getAdminOverview() {
  const [[users, vocab, kanji, grammar, sentences, reading, aiLogs, provenance], resources] =
    await Promise.all([adminRepo.findOverviewCounts(), getResourceCatalog()]);

  return {
    stats: {
      users: Number(users?.c ?? 0),
      vocabulary: Number(vocab?.c ?? 0),
      kanji: Number(kanji?.c ?? 0),
      grammar: Number(grammar?.c ?? 0),
      sentences: Number(sentences?.c ?? 0),
      readingPassages: Number(reading?.c ?? 0),
      aiGenerations: Number(aiLogs?.c ?? 0),
      aiEstimatedCostUsd: Number(aiLogs?.total_cost ?? 0),
      provenanceRecords: Number(provenance?.c ?? 0),
      totalResources: ADMIN_RESOURCES.length,
    },
    resources,
  };
}

export async function getAdminLookups() {
  const [
    jlptLevels,
    wordTypes,
    verbGroups,
    textbooks,
    lessons,
    topics,
    radicals,
    grammar,
    dataSources,
  ] = await adminRepo.findAllAdminLookups();

  return {
    lookups: {
      jlptLevels: jlptLevels.map((r) => ({
        id: Number(r.id),
        label: `${r.code} – ${r.name_vi}`,
        code: String(r.code),
      })),
      wordTypes: wordTypes.map((r) => ({
        id: Number(r.id),
        label: `${r.name_vi} (${r.code})`,
        code: String(r.code),
        colorHex: String(r.color_hex),
      })),
      verbGroups: verbGroups.map((r) => ({
        id: Number(r.id),
        label: `${r.name_vi}`,
        code: String(r.code),
      })),
      textbooks: textbooks.map((r) => ({ id: Number(r.id), label: `${r.title} (${r.code})` })),
      lessons: lessons.map((r) => ({
        id: Number(r.id),
        label: `${r.jlpt_code} · Bài ${r.lesson_number}: ${r.title_vi}`,
        jlptCode: String(r.jlpt_code),
      })),
      topics: topics.map((r) => ({ id: Number(r.id), label: String(r.name_vi) })),
      radicals: radicals.map((r) => ({
        id: Number(r.id),
        label: `#${r.radical_number} ${r.character_ja} (${r.name_vi})`,
      })),
      grammar: grammar.map((r) => ({
        id: Number(r.id),
        label: `[${r.jlpt_code}] ${r.title_ja} – ${r.meaning_vi}`,
      })),
      dataSources: dataSources.map((r) => ({
        id: Number(r.id),
        label: `${r.name} (${r.license_name})`,
      })),
    },
  };
}

export async function searchEntityPicker(params: {
  entity: string;
  q: string;
  exactId: number | null;
  limit: number;
}) {
  const { entity, q, exactId, limit } = params;
  const like = `%${q}%`;
  const isNum = /^\d+$/.test(q);
  let items: Array<{ id: number; label: string; sublabel?: string }> = [];

  switch (entity) {
    case 'users': {
      const rows = await adminRepo.searchUsersPicker(exactId, q, like, isNum, limit);
      items = rows.map((r) => ({
        id: Number(r.id),
        label: `#${r.id} · ${r.display_name} (${String(r.role).toUpperCase()}/${r.plan})`,
        sublabel: String(r.email),
      }));
      break;
    }
    case 'vocabulary': {
      const rows = await adminRepo.searchVocabularyPicker(exactId, q, like, isNum, limit);
      items = rows.map((r) => ({
        id: Number(r.id),
        label: `#${r.id} · ${r.kanji ? `${r.kanji} (${r.hiragana})` : r.hiragana}`,
        sublabel: String(r.primary_meaning_vi),
      }));
      break;
    }
    case 'kanji': {
      const rows = await adminRepo.searchKanjiPicker(exactId, q, like, isNum, limit);
      items = rows.map((r) => ({
        id: Number(r.id),
        label: `#${r.id} · ${r.character_ja} (${r.han_viet})`,
        sublabel: String(r.meaning_vi),
      }));
      break;
    }
    case 'sentences': {
      const rows = await adminRepo.searchSentencesPicker(exactId, q, like, isNum, limit);
      items = rows.map((r) => ({
        id: Number(r.id),
        label: `#${r.id} · ${String(r.text_ja).slice(0, 50)}`,
        sublabel: String(r.meaning_vi).slice(0, 70),
      }));
      break;
    }
    case 'audioAssets': {
      const rows = await adminRepo.searchAudioAssetsPicker(exactId, q, like, isNum, limit);
      items = rows.map((r) => ({
        id: Number(r.id),
        label: `#${r.id} · ${r.asset_key} (${r.entity_type})`,
        sublabel: String(r.text_ja).slice(0, 60),
      }));
      break;
    }
    case 'imageAssets': {
      const rows = await adminRepo.searchImageAssetsPicker(exactId, q, like, isNum, limit);
      items = rows.map((r) => ({
        id: Number(r.id),
        label: `#${r.id} · ${r.title} (${r.category})`,
        sublabel: String(r.asset_key),
      }));
      break;
    }
    case 'quizQuestions': {
      const rows = await adminRepo.searchQuizQuestionsPicker(exactId, q, like, isNum, limit);
      items = rows.map((r) => ({
        id: Number(r.id),
        label: `#${r.id} · [${r.question_type}] ${String(r.prompt_ja).slice(0, 45)}`,
        sublabel: `Đáp án: ${r.correct_answer}`,
      }));
      break;
    }
    default:
      throw new AppError(
        400,
        'INVALID_ENTITY',
        `Loại thực thể tìm kiếm "${entity}" không hợp lệ.`
      );
  }

  return { entity, items };
}

export async function listRecentUsers() {
  const users = await adminRepo.findRecentUsers();
  return { users };
}

export async function updateUserPlan(userId: number, plan: 'FREE' | 'PRO') {
  await adminRepo.updateUserPlan(userId, plan);
  return { updated: true, userId, plan };
}

export async function rebuildOfflinePackage(id: number) {
  const pkg = await adminRepo.findOfflinePackageById(id);
  if (!pkg) {
    throw AppError.notFound('Không tìm thấy gói Offline.');
  }
  const jlptCode = String(pkg.jlpt_code);
  const lv = await adminRepo.findJlptLevelByCode(jlptCode);
  if (!lv) {
    throw new AppError(400, 'INVALID_JLPT', `Không tìm thấy cấp độ ${jlptCode}.`);
  }
  const levelId = Number(lv.id);
  const [vRow, kRow, gRow, sRow] = await adminRepo.countOfficialItemsByJlpt(levelId);
  const vocabCount = Number(vRow?.cnt ?? 0);
  const kanjiCount = Number(kRow?.cnt ?? 0);
  const grammarCount = Number(gRow?.cnt ?? 0);
  const sentenceCount = Number(sRow?.cnt ?? 0);
  const sizeBytes = vocabCount * 380 + kanjiCount * 2200 + grammarCount * 1600 + sentenceCount * 280;

  const parts = String(pkg.version || '2.1.0')
    .split('.')
    .map((x) => parseInt(x, 10) || 0);
  const nextVersion = `${parts[0] ?? 2}.${parts[1] ?? 1}.${(parts[2] ?? 0) + 1}`;
  const checksum = sha256Hex(
    `sakura-offline-${nextVersion}:${jlptCode}:${vocabCount}:${kanjiCount}:${grammarCount}:${sentenceCount}:${Date.now()}`
  );

  const updated = await adminRepo.updateOfflinePackageManifest({
    id,
    version: nextVersion,
    vocabCount,
    kanjiCount,
    grammarCount,
    sentenceCount,
    sizeBytes,
    checksum,
  });
  return { rebuilt: true, item: updated };
}

export async function promoteAiGeneration(id: number, body: PromoteAiGenerationInput) {
  const log = await adminRepo.findAiGenerationById(id);
  if (!log) {
    throw AppError.notFound('Không tìm thấy bản ghi AI.');
  }

  let parsed: Record<string, unknown> = {};
  try {
    parsed =
      typeof log.response_json === 'string'
        ? JSON.parse(log.response_json)
        : ((log.response_json as Record<string, unknown>) ?? {});
  } catch {
    parsed = {};
  }

  const examples = Array.isArray(parsed.examples)
    ? (parsed.examples as Array<Record<string, unknown>>)
    : [];
  const first = examples[0];

  const textJa = body.textJa || (first?.sentenceJa ? String(first.sentenceJa) : '');
  const readingKana =
    body.readingKana || (first?.readingKana ? String(first.readingKana) : textJa);
  const meaningVi = body.meaningVi || (first?.meaningVi ? String(first.meaningVi) : '');

  if (!textJa || !meaningVi) {
    throw new AppError(
      400,
      'NO_PROMOTABLE_SENTENCE',
      'Bản ghi AI này không có câu ví dụ hợp lệ để duyệt lên kho câu chính thức.'
    );
  }

  const lv = await adminRepo.findJlptLevelByCode(String(log.jlpt_code || 'N5'));
  const jlptLevelId = Number(lv?.id ?? 1);
  const hash = sha256Hex(textJa);
  const romaji = kanaToRomaji(readingKana);

  const sentenceId = await adminRepo.promoteSentenceFromAi({
    aiGenerationId: id,
    hash,
    textJa,
    readingKana,
    romaji,
    meaningVi,
    jlptLevelId,
    grammarId: log.grammar_id ?? null,
  });

  return {
    promoted: true,
    aiGenerationId: id,
    sentenceId,
    textJa,
    meaningVi,
  };
}
