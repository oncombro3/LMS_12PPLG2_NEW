import type { NextFunction, Request, Response } from 'express';
import { getDbStatus, UserModel, inMemoryStore } from '../db';
import { AuthIdentity, verifyAuthToken } from '../auth';

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthIdentity;
    }
  }
}

export async function requireAuthentication(req: Request, res: Response, next: NextFunction) {
  const authorization = req.header('authorization') || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  const identity = token ? verifyAuthToken(token) : null;
  if (!identity) {
    return res.status(401).json({ error: 'Sesi tidak valid. Silakan masuk kembali.' });
  }
  try {
    const { isMongoConnected } = getDbStatus();
    const account = isMongoConnected
      ? await UserModel.findOne({ id: identity.id }).select('role status').lean()
      : (inMemoryStore.users as any[]).find((user) => user.id === identity.id);
    if (!account || account.status === 'Nonaktif' || account.role !== identity.role) {
      return res.status(401).json({ error: 'Akun tidak aktif atau sesi sudah tidak berlaku.' });
    }
    req.authUser = identity;
    return next();
  } catch (error) {
    console.error('Authentication check failed:', error);
    return res.status(503).json({ error: 'Tidak dapat memverifikasi sesi saat ini.' });
  }
}

export function authorizeApiMutation(req: Request, res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();

  const identity = req.authUser;
  if (!identity) return res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
  if (identity.role === 'admin') return next();

  const pathName = req.originalUrl.split('?')[0];
  if (/^\/api\/users(?:\/|$)/.test(pathName)) {
    const selfUpdate = req.method === 'PUT' && pathName === `/api/users/${identity.id}`;
    if (selfUpdate) return next();
    return res.status(403).json({ error: 'Hanya admin yang dapat mengelola akun.' });
  }

  if (/^\/api\/(classes|subjects|majors)(?:\/|$)/.test(pathName)) {
    return res.status(403).json({ error: 'Hanya admin yang dapat mengelola data ini.' });
  }

  const isStudentAction =
    /^\/api\/exams\/[^/]+\/(verify-token|submit)$/.test(pathName) ||
    /^\/api\/assessments\/[^/]+\/submit$/.test(pathName) ||
    /^\/api\/tasks\/[^/]+\/submit$/.test(pathName) ||
    /^\/api\/quizzes\/[^/]+\/complete$/.test(pathName);

  if (identity.role === 'student' && isStudentAction) {
    if (req.body?.studentId && req.body.studentId !== identity.id) {
      return res.status(403).json({ error: 'Akun hanya dapat mengirim data untuk dirinya sendiri.' });
    }
    return next();
  }

  if (['teacher', 'kurikulum', 'kepalasekolah'].includes(identity.role)) return next();
  return res.status(403).json({ error: 'Anda tidak memiliki izin untuk melakukan tindakan ini.' });
}
