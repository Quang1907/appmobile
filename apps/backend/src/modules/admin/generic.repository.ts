import { executeSql, queryOne, queryRows } from '../../db/pool.js';

export async function findGenericList(params: {
  table: string;
  selectCols: string;
  whereClause: string;
  orderBy: string;
  whereParams: unknown[];
  limit: number;
  offset: number;
}) {
  return Promise.all([
    queryOne(
      `SELECT COUNT(*) AS total FROM \`${params.table}\` t ${params.whereClause}`,
      params.whereParams
    ),
    queryRows(
      `SELECT ${params.selectCols} FROM \`${params.table}\` t ${params.whereClause} ORDER BY ${params.orderBy} LIMIT ? OFFSET ?`,
      [...params.whereParams, params.limit, params.offset]
    ),
  ]);
}

export async function findGenericById(
  table: string,
  selectCols: string,
  primaryKey: string,
  id: number
) {
  return queryOne(
    `SELECT ${selectCols} FROM \`${table}\` t WHERE t.\`${primaryKey}\` = ?`,
    [id]
  );
}

export async function genericRowExists(table: string, primaryKey: string, id: number) {
  const row = await queryOne(
    `SELECT \`${primaryKey}\` FROM \`${table}\` WHERE \`${primaryKey}\` = ?`,
    [id]
  );
  return Boolean(row);
}

export async function insertGenericRow(table: string, cols: string[], vals: unknown[]) {
  return executeSql(
    `INSERT INTO \`${table}\` (${cols.map((c) => `\`${c}\``).join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
    vals
  );
}

export async function ensureUserSettingsRow(userId: number) {
  await executeSql('INSERT IGNORE INTO user_settings (user_id) VALUES (?)', [userId]);
}

export async function updateGenericRow(
  table: string,
  primaryKey: string,
  id: number,
  cols: string[],
  vals: unknown[]
) {
  return executeSql(
    `UPDATE \`${table}\` SET ${cols.map((c) => `\`${c}\` = ?`).join(', ')} WHERE \`${primaryKey}\` = ?`,
    [...vals, id]
  );
}

export async function deleteGenericRow(table: string, primaryKey: string, id: number) {
  return executeSql(`DELETE FROM \`${table}\` WHERE \`${primaryKey}\` = ?`, [id]);
}

export async function countTableRows(table: string): Promise<number> {
  const row = await queryOne(`SELECT COUNT(*) AS c FROM \`${table}\``);
  return Number(row?.c ?? 0);
}
