export const auditRanges = [1, 7, 30] as const;

export type AuditRange = typeof auditRanges[number];

export const auditPageSize = 50;
