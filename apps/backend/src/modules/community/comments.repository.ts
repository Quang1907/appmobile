import { executeSql, queryOne, queryRows } from '../../db/pool.js';

const COMMENT_WITH_AUTHOR_SELECT = `
  SELECT c.id, c.target_type, c.target_id, c.parent_id, c.user_id, c.tag, c.content,
         c.likes_count, c.is_pinned, c.created_at, c.updated_at,
         u.display_name, u.role, u.target_jlpt, u.chibi_character
  FROM content_comments c
  JOIN users u ON u.id = c.user_id
`;

export const commentsRepository = {
  findByTarget(targetType: string, targetId: number, sort: 'newest' | 'helpful') {
    const orderBy = sort === 'helpful' ? 'c.likes_count DESC, c.created_at DESC' : 'c.created_at DESC';
    return queryRows(
      `${COMMENT_WITH_AUTHOR_SELECT}
       WHERE c.target_type = ? AND c.target_id = ? AND c.is_hidden = 0
       ORDER BY c.is_pinned DESC, ${orderBy}`,
      [targetType, targetId]
    );
  },

  findUserLikedCommentIds(userId: number, commentIds: number[]) {
    if (commentIds.length === 0) return Promise.resolve([]);
    return queryRows(
      `SELECT comment_id FROM content_comment_likes
       WHERE user_id = ? AND comment_id IN (${commentIds.map(() => '?').join(',')})`,
      [userId, ...commentIds]
    );
  },

  findParentById(parentId: number) {
    return queryOne(
      'SELECT id, parent_id, target_type, target_id FROM content_comments WHERE id = ? AND is_hidden = 0',
      [parentId]
    );
  },

  insert(params: {
    targetType: string;
    targetId: number;
    parentId: number | null;
    userId: number;
    tag: string;
    content: string;
  }) {
    return executeSql(
      `INSERT INTO content_comments (target_type, target_id, parent_id, user_id, tag, content)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [params.targetType, params.targetId, params.parentId, params.userId, params.tag, params.content]
    );
  },

  findWithAuthorById(id: number) {
    return queryOne(`${COMMENT_WITH_AUTHOR_SELECT} WHERE c.id = ?`, [id]);
  },

  findRawById(id: number) {
    return queryOne('SELECT id, user_id, content, tag, is_pinned, is_hidden FROM content_comments WHERE id = ?', [id]);
  },

  findVisibleById(id: number) {
    return queryOne('SELECT id FROM content_comments WHERE id = ? AND is_hidden = 0', [id]);
  },

  updateFields(id: number, updates: string[], params: unknown[]) {
    return executeSql(`UPDATE content_comments SET ${updates.join(', ')} WHERE id = ?`, [...params, id]);
  },

  deleteById(id: number) {
    return executeSql('DELETE FROM content_comments WHERE id = ?', [id]);
  },

  findLike(commentId: number, userId: number) {
    return queryOne('SELECT id FROM content_comment_likes WHERE comment_id = ? AND user_id = ?', [commentId, userId]);
  },

  deleteLikeById(likeId: number) {
    return executeSql('DELETE FROM content_comment_likes WHERE id = ?', [likeId]);
  },

  insertLike(commentId: number, userId: number) {
    return executeSql('INSERT IGNORE INTO content_comment_likes (comment_id, user_id) VALUES (?, ?)', [
      commentId,
      userId,
    ]);
  },

  countLikes(commentId: number) {
    return queryOne('SELECT COUNT(*) AS cnt FROM content_comment_likes WHERE comment_id = ?', [commentId]);
  },

  updateLikesCount(commentId: number, likesCount: number) {
    return executeSql('UPDATE content_comments SET likes_count = ? WHERE id = ?', [likesCount, commentId]);
  },
};
