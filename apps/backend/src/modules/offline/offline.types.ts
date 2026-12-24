export type UserPlan = "FREE" | "PRO";

export interface OfflinePackageSummaryDto {
  id: number;
  packageCode: unknown;
  jlptCode: unknown;
  titleVi: unknown;
  version: unknown;
  vocabCount: number;
  kanjiCount: number;
  grammarCount: number;
  sentenceCount: number;
  sizeBytes: number;
  checksumSha256: unknown;
  isProOnly: boolean;
  canDownload: boolean;
  updatedAt: unknown;
}

export interface OfflinePackagesResponseDto {
  userPlan: UserPlan;
  packages: OfflinePackageSummaryDto[];
}

export interface OfflineBundleDownloadDto {
  sizeBytes: number;
  bundle: {
    packageCode: unknown;
    jlptCode: string;
    version: unknown;
    checksumSha256: unknown;
    downloadedAt: string;
    lessons: Record<string, unknown>[];
    vocabulary: Record<string, unknown>[];
    kanji: Record<string, unknown>[];
    radicals: Record<string, unknown>[];
    grammar: Record<string, unknown>[];
    sentences: Record<string, unknown>[];
    readingPassages: Record<string, unknown>[];
  };
}
