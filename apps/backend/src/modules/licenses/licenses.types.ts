export type LicenseVerificationStatus = 'VERIFIED' | 'PENDING_VERIFICATION' | 'RESTRICTED';

export interface DataSourceObligationDto {
  requiresAttribution: boolean;
  requiresAuthorCredit: boolean;
  requiresLicenseNotice: boolean;
  requiresShareAlike: boolean;
  requiresChangeNotice: boolean;
  allowsCommercialUse: boolean | null;
  allowsModification: boolean | null;
  allowsRedistribution: boolean | null;
  obligationNotes: string;
}

export interface DataSourceNoticeDto {
  id: number;
  noticeType: string;
  noticeContent: string;
  noticeLanguage: string;
}

export interface DataSourceChangeDto {
  id: number;
  originalVersion: string | null;
  newVersion: string;
  changeDescription: string;
  changedAt: string | null;
}

export interface DataSourceComplianceDto {
  id: number;
  code: string;
  name: string;
  sourceType: string;
  copyrightHolder: string | null;
  licenseName: string;
  licenseVersion: string | null;
  licenseUrl: string | null;
  sourceUrl: string | null;
  repositoryUrl: string | null;
  datasetVersion: string | null;
  importDate: string | null;
  lastUpdated: string | null;
  dataScopeVi: string | null;
  isModified: boolean;
  modificationDescription: string | null;
  attributionText: string;
  verificationStatus: LicenseVerificationStatus;
  provenanceRecordCount: number;
  obligations: DataSourceObligationDto | null;
  notices?: DataSourceNoticeDto[];
  changeHistory?: DataSourceChangeDto[];
  provenanceByEntity?: Array<{ entityType: string; count: number }>;
}
