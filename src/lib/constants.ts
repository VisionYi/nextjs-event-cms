// 值沿用資料庫、Actions 與網址的既有格式；調整名稱時不要更動儲存值。
export enum ROLES {
  superAdmin = 'SUPER_ADMIN',
  admin = 'ADMIN',
  member = 'MEMBER',
}

export const ROLE_NAMES: Readonly<Record<ROLES, string>> = {
  [ROLES.superAdmin]: '超級管理員',
  [ROLES.admin]: '日常管理員',
  [ROLES.member]: '一般會員',
};

export const ROLE_RANK: Readonly<Record<ROLES, number>> = {
  [ROLES.superAdmin]: 3,
  [ROLES.admin]: 2,
  [ROLES.member]: 1,
};

export enum ACTION_CODES {
  unauthenticated = 'UNAUTHENTICATED',
  profileRequired = 'PROFILE_REQUIRED',
  forbidden = 'FORBIDDEN',
  invalidInput = 'INVALID_INPUT',
  notFound = 'NOT_FOUND',
  conflict = 'CONFLICT',
  serviceUnavailable = 'SERVICE_UNAVAILABLE',
}

export enum AUDIT_ACTIONS {
  eventCreate = 'EVENT_CREATE',
  eventUpdate = 'EVENT_UPDATE',
  eventPublish = 'EVENT_PUBLISH',
  eventUnpublish = 'EVENT_UNPUBLISH',
  eventFeature = 'EVENT_FEATURE',
  memberCreate = 'MEMBER_CREATE',
  memberRole = 'MEMBER_ROLE',
  memberRestore = 'MEMBER_RESTORE',
  memberSuspend = 'MEMBER_SUSPEND',
  commentRemove = 'COMMENT_REMOVE',
  photoUpload = 'PHOTO_UPLOAD',
  photoUpdate = 'PHOTO_UPDATE',
  photoRemove = 'PHOTO_REMOVE',
  photoReorder = 'PHOTO_REORDER',
  photoFeature = 'PHOTO_FEATURE',
  photoCategoryRemove = 'PHOTO_CATEGORY_REMOVE',
}

export enum AUDIT_TARGETS {
  event = 'event',
  member = 'member',
  comment = 'comment',
  photo = 'photo',
}

export enum MEMBER_ADD_STATUS {
  created = 'created',
  exists = 'exists',
}

export const ARTICLE_LINK_ATTRIBUTES = { target: '_blank', rel: 'noopener noreferrer' } as const;
