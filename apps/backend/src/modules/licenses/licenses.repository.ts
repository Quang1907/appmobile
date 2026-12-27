import { queryOne, queryRows } from '../../db/pool.js';

export async function findAllDataSourcesWithObligations() {
  return queryRows(`
    SELECT ds.*,
           dso.requires_attribution, dso.requires_author_credit, dso.requires_license_notice,
           dso.requires_share_alike, dso.requires_change_notice, dso.allows_commercial_use,
           dso.allows_modification, dso.allows_redistribution, dso.obligation_notes,
           COALESCE(prov.cnt, 0) AS provenance_count
    FROM data_sources ds
    LEFT JOIN data_source_obligations dso ON dso.source_id = ds.id
    LEFT JOIN (
      SELECT source_id, COUNT(*) AS cnt FROM data_provenance GROUP BY source_id
    ) prov ON prov.source_id = ds.id
    ORDER BY ds.id ASC
  `);
}

export async function findDataSourceByCode(code: string) {
  return queryOne(
    `SELECT ds.*,
            dso.requires_attribution, dso.requires_author_credit, dso.requires_license_notice,
            dso.requires_share_alike, dso.requires_change_notice, dso.allows_commercial_use,
            dso.allows_modification, dso.allows_redistribution, dso.obligation_notes,
            COALESCE(prov.cnt, 0) AS provenance_count
     FROM data_sources ds
     LEFT JOIN data_source_obligations dso ON dso.source_id = ds.id
     LEFT JOIN (
       SELECT source_id, COUNT(*) AS cnt FROM data_provenance GROUP BY source_id
     ) prov ON prov.source_id = ds.id
     WHERE ds.code = ?`,
    [code]
  );
}

export async function findSourceRelations(sourceId: number) {
  const [notices, changeHistory, provenanceByEntity] = await Promise.all([
    queryRows(
      'SELECT id, notice_type, notice_content, notice_language FROM data_source_notices WHERE source_id = ? ORDER BY id ASC',
      [sourceId]
    ),
    queryRows(
      'SELECT id, original_version, new_version, change_description, changed_at FROM data_source_change_history WHERE source_id = ? ORDER BY id DESC',
      [sourceId]
    ),
    queryRows(
      'SELECT entity_type, COUNT(*) AS cnt FROM data_provenance WHERE source_id = ? GROUP BY entity_type ORDER BY cnt DESC',
      [sourceId]
    ),
  ]);
  return { notices, changeHistory, provenanceByEntity };
}
