import { AppError } from '../../shared/errors/AppError.js';
import { formatSqlDateTime } from '../../shared/utils/formatters.js';
import * as licensesRepo from './licenses.repository.js';
import type {
  DataSourceComplianceDto,
  DataSourceObligationDto,
  LicenseVerificationStatus,
} from './licenses.types.js';

function toNullableBool(val: unknown): boolean | null {
  if (val === null || val === undefined) return null;
  return Boolean(Number(val));
}

function mapSourceRow(r: Record<string, unknown>): DataSourceComplianceDto {
  const obligations: DataSourceObligationDto | null =
    r.obligation_notes !== null && r.obligation_notes !== undefined
      ? {
          requiresAttribution: Boolean(Number(r.requires_attribution)),
          requiresAuthorCredit: Boolean(Number(r.requires_author_credit)),
          requiresLicenseNotice: Boolean(Number(r.requires_license_notice)),
          requiresShareAlike: Boolean(Number(r.requires_share_alike)),
          requiresChangeNotice: Boolean(Number(r.requires_change_notice)),
          allowsCommercialUse: toNullableBool(r.allows_commercial_use),
          allowsModification: toNullableBool(r.allows_modification),
          allowsRedistribution: toNullableBool(r.allows_redistribution),
          obligationNotes: String(r.obligation_notes),
        }
      : null;

  return {
    id: Number(r.id),
    code: String(r.code),
    name: String(r.name),
    sourceType: String(r.source_type),
    copyrightHolder: r.copyright_holder ? String(r.copyright_holder) : null,
    licenseName: String(r.license_name),
    licenseVersion: r.license_version ? String(r.license_version) : null,
    licenseUrl: r.license_url ? String(r.license_url) : null,
    sourceUrl: r.source_url ? String(r.source_url) : null,
    repositoryUrl: r.repository_url ? String(r.repository_url) : null,
    datasetVersion: r.version ? String(r.version) : null,
    importDate: formatSqlDateTime(r.import_date ?? r.created_at),
    lastUpdated: formatSqlDateTime(r.updated_at),
    dataScopeVi: r.data_scope_vi ? String(r.data_scope_vi) : null,
    isModified: Boolean(Number(r.is_modified ?? 1)),
    modificationDescription: r.modification_description ? String(r.modification_description) : null,
    attributionText: String(r.attribution_text ?? ''),
    verificationStatus: (String(r.verification_status ?? 'PENDING_VERIFICATION') as LicenseVerificationStatus),
    provenanceRecordCount: Number(r.provenance_count ?? 0),
    obligations,
  };
}

export const AI_CONTENT_POLICY = {
  title: 'AI-Generated & AI-Reviewed Content',
  summaryVi:
    'Nội dung do AI tạo và hiệu chỉnh trong Sakura Japanese được tách biệt rõ ràng với dữ liệu từ điển/ngữ liệu gốc từ bên thứ ba.',
  principles: [
    'Nội dung AI tạo (AI_GENERATED) luôn được gắn nhãn phân biệt với dữ liệu từ điển gốc (OFFICIAL / CORPUS).',
    'Nội dung AI hiệu chỉnh từ dữ liệu có bản quyền không tự động trở thành nội dung không có bản quyền — nguồn gốc dữ liệu (data_provenance) vẫn luôn được bảo toàn.',
    'Mọi câu ví dụ AI tạo đều phải đi qua bộ kiểm định độc lập (AI Validation Engine) trước khi hiển thị như ví dụ đạt chuẩn.',
    'Các gói dữ liệu tải Offline luôn giữ nguyên thông tin nguồn gốc & bản quyền, không áp đặt điều khoản PRO làm mất quyền mà giấy phép Creative Commons đã trao cho người dùng.',
  ],
};

export async function listDataSourcesCompliance() {
  const rows = await licensesRepo.findAllDataSourcesWithObligations();
  const sources = rows.map((r) => mapSourceRow(r as Record<string, unknown>));
  const verifiedCount = sources.filter((s) => s.verificationStatus === 'VERIFIED').length;
  const pendingCount = sources.filter((s) => s.verificationStatus !== 'VERIFIED').length;

  return {
    total: sources.length,
    verifiedCount,
    pendingVerificationCount: pendingCount,
    aiContentPolicy: AI_CONTENT_POLICY,
    sources,
  };
}

export async function getDataSourceComplianceDetail(code: string) {
  const row = await licensesRepo.findDataSourceByCode(code);
  if (!row) {
    throw AppError.notFound(`Không tìm thấy nguồn dữ liệu "${code}".`);
  }
  const source = mapSourceRow(row as Record<string, unknown>);
  const rel = await licensesRepo.findSourceRelations(source.id);

  return {
    source: {
      ...source,
      notices: rel.notices.map((n) => ({
        id: Number(n.id),
        noticeType: String(n.notice_type),
        noticeContent: String(n.notice_content),
        noticeLanguage: String(n.notice_language),
      })),
      changeHistory: rel.changeHistory.map((h) => ({
        id: Number(h.id),
        originalVersion: h.original_version ? String(h.original_version) : null,
        newVersion: String(h.new_version),
        changeDescription: String(h.change_description),
        changedAt: formatSqlDateTime(h.changed_at),
      })),
      provenanceByEntity: rel.provenanceByEntity.map((p) => ({
        entityType: String(p.entity_type),
        count: Number(p.cnt ?? 0),
      })),
    },
    aiContentPolicy: AI_CONTENT_POLICY,
  };
}
