import type { Express } from 'express';
import { UserModel, getDbStatus, inMemoryStore, saveLocalStore } from '../db';
import {
  createAuthToken,
  hashPassword,
  isHashedPassword,
  verifyPassword,
} from '../auth';
import { sanitizeUser } from '../utils/userSerialization';

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function registerPublicRoutes(app: Express) {
  // Health Status
  app.get('/api/health', (req, res) => {
    const database = getDbStatus();
    res.json({
      status: database.mode === 'mongodb-disconnected' ? 'degraded' : 'ok',
      service: 'Web Ulangan Online & LMS Sekolah (Node.js + MongoDB Atlas)',
      timestamp: new Date().toISOString(),
      database,
    });
  });

  app.use('/api', (req, res, next) => {
    const database = getDbStatus();
    if (database.mode === 'mongodb-disconnected') {
      return res.status(503).json({
        error: 'MongoDB Atlas belum terhubung. Data tidak disimpan; periksa koneksi dan Network Access di Atlas.',
      });
    }
    return next();
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const { role, name, identifier, password } = req.body || {};
      const validRoles = ['student', 'teacher', 'kurikulum', 'kepalasekolah', 'admin'];
      if (
        !validRoles.includes(role) ||
        typeof name !== 'string' ||
        typeof identifier !== 'string' ||
        typeof password !== 'string' ||
        !name.trim() ||
        !identifier.trim() ||
        !password
      ) {
        return res.status(400).json({ error: 'Lengkapi data login dengan benar.' });
      }

      const cleanName = name.trim();
      const cleanIdentifier = identifier.trim();
      const namePattern = new RegExp(`^${escapeRegex(cleanName)}$`, 'i');
      const identifierQuery =
        role === 'student'
          ? { nisn: cleanIdentifier }
          : {
              $or: [
                { nip: cleanIdentifier },
                { email: new RegExp(`^${escapeRegex(cleanIdentifier)}$`, 'i') },
              ],
            };
      const { isMongoConnected } = getDbStatus();
      const user = isMongoConnected
        ? await UserModel.findOne({ role, name: namePattern, ...identifierQuery })
        : (inMemoryStore.users as any[]).find((candidate) => {
            const matchesIdentifier =
              role === 'student'
                ? candidate.nisn === cleanIdentifier
                : candidate.nip === cleanIdentifier ||
                  candidate.email?.toLowerCase() === cleanIdentifier.toLowerCase();
            return (
              candidate.role === role &&
              candidate.name?.trim().toLowerCase() === cleanName.toLowerCase() &&
              matchesIdentifier
            );
          });

      const storedPassword = user?.password || (isMongoConnected ? '' : 'password123');
      if (
        !user ||
        user.status === 'Nonaktif' ||
        !(await verifyPassword(password, storedPassword))
      ) {
        return res.status(401).json({ error: 'Data login tidak cocok atau akun tidak aktif.' });
      }

      if (!isHashedPassword(storedPassword)) {
        user.password = await hashPassword(password);
        if (isMongoConnected) {
          await user.save();
        } else {
          saveLocalStore();
        }
      }

      const safeUser = sanitizeUser(user);
      const token = createAuthToken({ id: safeUser.id, role: safeUser.role });
      return res.json({ token, user: safeUser });
    } catch (error: any) {
      console.error('Login failed:', error);
      return res.status(500).json({ error: 'Login gagal karena terjadi kesalahan server.' });
    }
  });

}
