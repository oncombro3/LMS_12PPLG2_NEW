import type { AuthIdentity } from '../auth';

export function sanitizeUser(user: any) {
  const safeUser = typeof user?.toObject === 'function' ? user.toObject() : { ...user };
  delete safeUser.password;
  delete safeUser.__v;
  return safeUser;
}

export function sanitizeRosterUser(user: any, viewer: AuthIdentity) {
  const safeUser = sanitizeUser(user);
  if (viewer.role !== 'student' || safeUser.id === viewer.id) return safeUser;

  const visibleFields = [
    'id',
    'name',
    'role',
    'avatar',
    'class',
    'points',
    'attendanceRate',
    'streakDays',
    'titleRole',
    'gender',
    'majorCode',
    'majorName',
    'jurusan',
    'subjectTaught',
    'status',
  ];
  return Object.fromEntries(
    Object.entries(safeUser).filter(([field]) => visibleFields.includes(field))
  );
}
