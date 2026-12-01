import { AUDIT_ACTIONS, AUDIT_TARGETS, ROLE_NAMES, type ROLES } from './constants';

const actionLabels: Record<AUDIT_ACTIONS, string> = {
  [AUDIT_ACTIONS.eventCreate]: '建立活動草稿',
  [AUDIT_ACTIONS.eventUpdate]: '更新活動',
  [AUDIT_ACTIONS.eventPublish]: '發布活動',
  [AUDIT_ACTIONS.eventUnpublish]: '下架活動',
  [AUDIT_ACTIONS.eventFeature]: '變更精選活動',
  [AUDIT_ACTIONS.memberCreate]: '新增會員',
  [AUDIT_ACTIONS.memberRole]: '變更會員角色',
  [AUDIT_ACTIONS.memberRestore]: '恢復會員權限',
  [AUDIT_ACTIONS.memberSuspend]: '停權會員',
  [AUDIT_ACTIONS.commentRemove]: '移除留言',
  [AUDIT_ACTIONS.photoUpload]: '上傳照片',
  [AUDIT_ACTIONS.photoUpdate]: '更新照片',
  [AUDIT_ACTIONS.photoRemove]: '刪除照片',
  [AUDIT_ACTIONS.photoReorder]: '調整照片順序',
  [AUDIT_ACTIONS.photoFeature]: '變更精選照片',
  [AUDIT_ACTIONS.photoCategoryRemove]: '移除照片分類',
};

const targetLabels: Record<AUDIT_TARGETS, string> = {
  [AUDIT_TARGETS.event]: '活動',
  [AUDIT_TARGETS.member]: '會員',
  [AUDIT_TARGETS.comment]: '留言',
  [AUDIT_TARGETS.photo]: '照片',
};

const fieldLabels: Record<string, string> = {
  title: '標題', excerpt: '摘要', date: '活動日期', startTime: '開始時間', endTime: '結束時間',
  category: '分類', location: '地點', participantCount: '參與人數', code: '活動代碼',
  cover: '封面', article: '活動內容', timeline: '時間軸', video: '精選影片',
};

function record(summary: unknown): Record<string, unknown> {
  return summary && typeof summary === 'object' && !Array.isArray(summary)
    ? summary as Record<string, unknown> : {};
}

export function auditTargetLabel(type: string) {
  return Object.hasOwn(targetLabels, type) ? targetLabels[type as AUDIT_TARGETS] : '對象';
}

export function describeAuditAction(action: string, summary: unknown) {
  const { before, after, count, category, featured, role } = record(summary);
  const label = Object.hasOwn(actionLabels, action) ? actionLabels[action as AUDIT_ACTIONS] : '其他操作';
  const transition = (on: string, off: string) => typeof before === 'boolean' && typeof after === 'boolean'
    ? `${before ? on : off} → ${after ? on : off}` : null;
  const roleName = (value: unknown) => typeof value === 'string' && Object.hasOwn(ROLE_NAMES, value)
    ? ROLE_NAMES[value as ROLES] : null;

  switch (action) {
    case AUDIT_ACTIONS.eventPublish:
      return { label, change: transition('已發布', '草稿') };
    case AUDIT_ACTIONS.eventUnpublish:
      return { label, change: transition('已發布', '已下架') };
    case AUDIT_ACTIONS.eventFeature:
      return { label, change: transition('已精選', '未精選') };
    case AUDIT_ACTIONS.photoFeature:
      return { label, change: typeof featured === 'boolean' ? (featured ? '加入精選' : '取消精選') : null };
    case AUDIT_ACTIONS.eventUpdate: {
      const fields = Object.keys(record(summary)).filter((field) => Object.hasOwn(fieldLabels, field)).map((field) => fieldLabels[field]);

      return { label, change: fields.length ? fields.join('、') : null };
    }
    case AUDIT_ACTIONS.memberRole: {
      const oldRole = roleName(before);
      const newRole = roleName(after);

      return { label, change: oldRole && newRole ? `${oldRole} → ${newRole}` : null };
    }
    case AUDIT_ACTIONS.memberCreate:
      return { label, change: roleName(role) };
    case AUDIT_ACTIONS.memberSuspend:
    case AUDIT_ACTIONS.memberRestore:
      return { label, change: transition('啟用', '停權') };
    case AUDIT_ACTIONS.photoReorder:
      return { label, change: typeof count === 'number' ? `共 ${count} 張照片` : null };
    case AUDIT_ACTIONS.photoCategoryRemove:
      return { label, change: typeof category === 'string' ? category : null };
    default:
      return { label, change: null };
  }
}
