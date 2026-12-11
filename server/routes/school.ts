import type { Express } from 'express';
import {
  ClassRoomModel,
  MajorModel,
  SubjectModel,
  UserModel,
  getDbStatus,
  inMemoryStore,
  saveLocalStore,
} from '../db';
import { hashPassword } from '../auth';
import { sanitizeRosterUser, sanitizeUser } from '../utils/userSerialization';
import { getRandomCartoonAvatar } from '../../src/data/schoolData';

export function registerSchoolRoutes(app: Express) {
  // --- 0. KELAS & MANAJEMEN USER (ADMIN ONLY REGISTRATION) ---

  // Get all classes
  app.get('/api/classes', async (req, res) => {
    try {
      const { isMongoConnected } = getDbStatus();
      if (isMongoConnected) {
        const classes = await ClassRoomModel.find().lean();
        return res.json(classes);
      }
      return res.json(inMemoryStore.classes);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Create new class (Admin only)
  app.post('/api/classes', async (req, res) => {
    try {
      const { gradeLevel, majorName, majorCode, roomNumber, homeroomTeacher, isPlus } = req.body;
      const cleanGrade = gradeLevel || '10';
      const cleanMajorCode = (majorCode || 'PPLG').toUpperCase();
      const cleanRoom = roomNumber || '1';
      const isPlusBool = Boolean(isPlus);
      const className = isPlusBool
        ? `${cleanGrade} ${cleanMajorCode} ${cleanRoom} +`
        : `${cleanGrade} ${cleanMajorCode} ${cleanRoom}`; // e.g. "10 PPLG 1 +" or "10 PPLG 1"

      const newClass = {
        id: `cls-${cleanGrade}-${cleanMajorCode.toLowerCase()}-${isPlusBool ? 'plus-' : ''}${cleanRoom}-${Date.now().toString().slice(-4)}`,
        name: className,
        gradeLevel: cleanGrade,
        majorName: majorName || 'Pengembangan Perangkat Lunak & Gim',
        majorCode: cleanMajorCode,
        roomNumber: cleanRoom,
        isPlus: isPlusBool,
        homeroomTeacher: homeroomTeacher || 'Belum Ditentukan',
        totalStudents: 0,
        academicYear: '2025/2026',
        createdAt: new Date().toLocaleDateString('id-ID'),
      };

      const { isMongoConnected } = getDbStatus();
      if (isMongoConnected) {
        const created = await ClassRoomModel.create(newClass);
        return res.status(201).json(created);
      }
      (inMemoryStore.classes as any[]).unshift(newClass);
      return res.status(201).json(newClass);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Delete class (Admin only)
  app.delete('/api/classes/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const { isMongoConnected } = getDbStatus();
      if (isMongoConnected) {
        await ClassRoomModel.deleteOne({ id });
        return res.json({ success: true, message: 'Class deleted successfully' });
      }
      inMemoryStore.classes = (inMemoryStore.classes as any[]).filter((c: any) => c.id !== id);
      return res.json({ success: true, message: 'Class deleted successfully' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Update class (e.g. homeroomTeacher / walas)
  app.put('/api/classes/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const updates = req.body;
      const { isMongoConnected } = getDbStatus();
      if (isMongoConnected) {
        const updated = await ClassRoomModel.findOneAndUpdate({ id }, updates, { new: true });
        return res.json(updated);
      }
      const cls = (inMemoryStore.classes as any[]).find((c: any) => c.id === id);
      if (cls) {
        Object.assign(cls, updates);
        return res.json(cls);
      }
      return res.status(404).json({ error: 'Class not found' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Get all users (filtered by role or class)
  app.get('/api/users', async (req, res) => {
    try {
      const { role, class: userClass } = req.query;
      const { isMongoConnected } = getDbStatus();

      if (isMongoConnected) {
        const filter: any = {};
        if (role) filter.role = role;
        if (userClass) filter.class = userClass;
        const users = await UserModel.find(filter).select('-password').lean();
        return res.json(users.map((user: any) => sanitizeRosterUser(user, req.authUser!)));
      }

      let filtered = (inMemoryStore.users as any[]);
      if (role) filtered = filtered.filter((u: any) => u.role === role);
      if (userClass) filtered = filtered.filter((u: any) => u.class === userClass);
      return res.json(filtered.map((user: any) => sanitizeRosterUser(user, req.authUser!)));
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Create new user (Admin only registration for Siswa, Guru, Kurikulum, Kepsek, Admin)
  app.post('/api/users', async (req, res) => {
    try {
      const userData = req.body;
      const validRoles = ['student', 'teacher', 'kurikulum', 'kepalasekolah', 'admin'];
      const password = userData?.password;
      if (
        typeof userData?.name !== 'string' ||
        !userData.name.trim() ||
        typeof userData.email !== 'string' ||
        !userData.email.trim() ||
        !validRoles.includes(userData.role || 'student') ||
        typeof password !== 'string' ||
        password.length < 6
      ) {
        return res.status(400).json({ error: 'Nama, email, peran, dan password minimal 6 karakter wajib valid.' });
      }

      const newUser = {
        id: `usr-${Date.now()}`,
        name: userData.name,
        nisn: userData.nisn || '-',
        nip: userData.nip || '-',
        role: userData.role || 'student',
        titleRole:
          userData.titleRole ||
          (userData.role === 'student'
            ? `Siswa ${userData.class || ''}`
            : userData.role === 'teacher'
            ? `Guru ${userData.subjectTaught || 'Produktif'}`
            : userData.role === 'kurikulum'
            ? 'Staf Kurikulum'
            : userData.role === 'kepalasekolah'
            ? 'Kepala Sekolah'
            : 'Admin IT'),
        avatar:
          userData.avatar || getRandomCartoonAvatar(userData.gender, userData.role),
        email: userData.email,
        class: userData.class || '-',
        points: Number(userData.points) || 1000,
        attendanceRate: 100,
        streakDays: 1,
        gender: userData.gender || 'Laki-laki',
        phoneNumber: userData.phoneNumber || '-',
        majorCode: userData.majorCode || '',
        majorName: userData.majorName || '',
        jurusan: userData.jurusan || userData.majorName || '',
        subjectTaught: userData.subjectTaught || '-',
        password: await hashPassword(password),
        status: 'Aktif',
        bio: userData.bio || '',
        address: userData.address || '',
        birthPlace: userData.birthPlace || '',
        birthDate: userData.birthDate || '',
        religion: userData.religion || 'Islam',
        guardianName: userData.guardianName || '',
        guardianPhone: userData.guardianPhone || '',
      };

      const { isMongoConnected } = getDbStatus();
      if (isMongoConnected) {
        const created = await UserModel.create(newUser);
        return res.status(201).json(sanitizeUser(created));
      }
      (inMemoryStore.users as any[]).unshift(newUser);
      saveLocalStore();
      return res.status(201).json(sanitizeUser(newUser));
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Update user (Admin edit data akun)
  app.put('/api/users/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const updates = { ...req.body };
      const { isMongoConnected } = getDbStatus();

      if (req.authUser?.role !== 'admin') {
        if (req.authUser?.id !== id) {
          return res.status(403).json({ error: 'Anda hanya dapat memperbarui akun sendiri.' });
        }
        const allowedProfileFields = [
          'name',
          'email',
          'avatar',
          'bio',
          'address',
          'birthPlace',
          'birthDate',
          'religion',
          'phoneNumber',
          'guardianName',
          'guardianPhone',
          'password',
        ];
        Object.keys(updates).forEach((key) => {
          if (!allowedProfileFields.includes(key)) delete updates[key];
        });
      }

      if (typeof updates.password === 'string' && updates.password) {
        if (updates.password.length < 6) {
          return res.status(400).json({ error: 'Password minimal 6 karakter.' });
        }
        updates.password = await hashPassword(updates.password);
      } else if (updates.password === '') {
        delete updates.password;
      }

      if (isMongoConnected) {
        const updated = await UserModel.findOneAndUpdate({ id }, { $set: updates }, { new: true }).lean();
        if (!updated) {
          return res.status(404).json({ error: 'User tidak ditemukan' });
        }
        return res.json(sanitizeUser(updated));
      }

      const index = (inMemoryStore.users as any[]).findIndex((u: any) => u.id === id);
      if (index === -1) {
        return res.status(404).json({ error: 'User tidak ditemukan' });
      }

      const existing = (inMemoryStore.users as any[])[index];
      const merged = { ...existing, ...updates };
      (inMemoryStore.users as any[])[index] = merged;
      saveLocalStore();
      return res.json(sanitizeUser(merged));
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Delete user (Admin only)
  app.delete('/api/users/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const { isMongoConnected } = getDbStatus();
      if (isMongoConnected) {
        await UserModel.deleteOne({ id });
      } else {
        inMemoryStore.users = (inMemoryStore.users as any[]).filter((u: any) => u.id !== id);
        saveLocalStore();
      }
      return res.json({ success: true, message: 'Akun berhasil dihapus' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // --- 0.1 MANAJEMEN MATA PELAJARAN (ADMIN MASTER SUBJECTS) ---

  // Get all subjects
  app.get('/api/subjects', async (req, res) => {
    try {
      const { isMongoConnected } = getDbStatus();
      if (isMongoConnected) {
        let subjects = await SubjectModel.find().lean();
        if (!subjects || subjects.length === 0) {
          const { INITIAL_SUBJECTS } = await import('../../src/data/schoolData');
          await SubjectModel.insertMany(INITIAL_SUBJECTS);
          subjects = await SubjectModel.find().lean();
        }
        return res.json(subjects);
      }
      return res.json((inMemoryStore as any).subjects || []);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Create new subject (Admin only)
  app.post('/api/subjects', async (req, res) => {
    try {
      const { code, name, category, targetGrade, kkm, hoursPerWeek, teacherInCharge, description, colorTheme } = req.body;
      const cleanCode = (code || 'MAPEL').trim().toUpperCase();
      const cleanName = (name || '').trim();

      if (!cleanName) {
        return res.status(400).json({ error: 'Nama mata pelajaran wajib diisi' });
      }

      const newSubject = {
        id: `sbj-${cleanCode.toLowerCase()}-${Date.now().toString().slice(-4)}`,
        code: cleanCode,
        name: cleanName,
        category: category || 'Mata Pelajaran Umum (Wajib)',
        targetGrade: targetGrade || 'Semua Tingkat',
        kkm: Number(kkm) || 75,
        hoursPerWeek: Number(hoursPerWeek) || 3,
        teacherInCharge: teacherInCharge || 'Belum Ditugaskan',
        description: description || '',
        colorTheme: colorTheme || 'indigo',
        createdAt: new Date().toLocaleDateString('id-ID'),
      };

      const { isMongoConnected } = getDbStatus();
      if (isMongoConnected) {
        const created = await SubjectModel.create(newSubject);
        return res.status(201).json(created);
      }

      if (!(inMemoryStore as any).subjects) {
        (inMemoryStore as any).subjects = [];
      }
      (inMemoryStore as any).subjects.unshift(newSubject);
      return res.status(201).json(newSubject);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Update subject (Admin)
  app.put('/api/subjects/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const updates = req.body;
      if (updates.code) updates.code = updates.code.trim().toUpperCase();
      if (updates.kkm) updates.kkm = Number(updates.kkm);
      if (updates.hoursPerWeek) updates.hoursPerWeek = Number(updates.hoursPerWeek);

      const { isMongoConnected } = getDbStatus();
      if (isMongoConnected) {
        const updated = await SubjectModel.findOneAndUpdate({ id }, { $set: updates }, { new: true }).lean();
        if (!updated) {
          return res.status(404).json({ error: 'Mata pelajaran tidak ditemukan' });
        }
        return res.json(updated);
      }

      const subjects = (inMemoryStore as any).subjects || [];
      const index = subjects.findIndex((s: any) => s.id === id);
      if (index === -1) {
        return res.status(404).json({ error: 'Mata pelajaran tidak ditemukan' });
      }

      const existing = subjects[index];
      const merged = { ...existing, ...updates };
      subjects[index] = merged;
      return res.json(merged);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Delete subject (Admin)
  app.delete('/api/subjects/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const { isMongoConnected } = getDbStatus();
      if (isMongoConnected) {
        await SubjectModel.deleteOne({ id });
      } else {
        (inMemoryStore as any).subjects = ((inMemoryStore as any).subjects || []).filter((s: any) => s.id !== id);
      }
      return res.json({ success: true, message: 'Mata pelajaran berhasil dihapus' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // --- 0.2 MANAJEMEN JURUSAN / PROGRAM KEAHLIAN (ADMIN MASTER MAJORS) ---

  // Get all majors
  app.get('/api/majors', async (req, res) => {
    try {
      const { isMongoConnected } = getDbStatus();
      if (isMongoConnected) {
        let majors = await MajorModel.find().lean();
        if (!majors || majors.length === 0) {
          const { INITIAL_MAJORS } = await import('../../src/data/schoolData');
          await MajorModel.insertMany(INITIAL_MAJORS);
          majors = await MajorModel.find().lean();
        }
        return res.json(majors);
      }
      return res.json((inMemoryStore as any).majors || []);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Create new major (Admin only)
  app.post('/api/majors', async (req, res) => {
    try {
      const { code, name, category, color, headOfDepartment, description, skills, careerProspects, badgeClass } = req.body;
      const cleanCode = (code || 'JURUSAN').trim().toUpperCase();
      const cleanName = (name || '').trim();

      if (!cleanName) {
        return res.status(400).json({ error: 'Nama jurusan / program keahlian wajib diisi' });
      }

      const cleanColor = color || 'indigo';
      const newMajor = {
        id: `mjr-${cleanCode.toLowerCase()}-${Date.now().toString().slice(-4)}`,
        code: cleanCode,
        name: cleanName,
        category: category || 'Teknologi Informasi & Software',
        color: cleanColor,
        badgeClass: badgeClass || `bg-${cleanColor}-100 text-${cleanColor}-800 border-${cleanColor}-200`,
        headOfDepartment: headOfDepartment || 'Belum Ditugaskan',
        description: description || '',
        skills: Array.isArray(skills) ? skills : (skills ? String(skills).split(',').map((s: string) => s.trim()) : []),
        careerProspects: Array.isArray(careerProspects) ? careerProspects : (careerProspects ? String(careerProspects).split(',').map((c: string) => c.trim()) : []),
        createdAt: new Date().toLocaleDateString('id-ID'),
      };

      const { isMongoConnected } = getDbStatus();
      if (isMongoConnected) {
        const created = await MajorModel.create(newMajor);
        return res.status(201).json(created);
      }

      if (!(inMemoryStore as any).majors) {
        (inMemoryStore as any).majors = [];
      }
      (inMemoryStore as any).majors.unshift(newMajor);
      return res.status(201).json(newMajor);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Update major (Admin)
  app.put('/api/majors/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const updates = req.body;
      if (updates.code) updates.code = updates.code.trim().toUpperCase();
      if (updates.color && !updates.badgeClass) {
        updates.badgeClass = `bg-${updates.color}-100 text-${updates.color}-800 border-${updates.color}-200`;
      }

      const { isMongoConnected } = getDbStatus();
      if (isMongoConnected) {
        const updated = await MajorModel.findOneAndUpdate({ id }, { $set: updates }, { new: true }).lean();
        if (!updated) {
          return res.status(404).json({ error: 'Jurusan tidak ditemukan' });
        }
        return res.json(updated);
      }

      const majors = (inMemoryStore as any).majors || [];
      const index = majors.findIndex((m: any) => m.id === id);
      if (index === -1) {
        return res.status(404).json({ error: 'Jurusan tidak ditemukan' });
      }

      const existing = majors[index];
      const merged = { ...existing, ...updates };
      majors[index] = merged;
      return res.json(merged);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Delete major (Admin)
  app.delete('/api/majors/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const { isMongoConnected } = getDbStatus();
      if (isMongoConnected) {
        await MajorModel.deleteOne({ id });
      } else {
        (inMemoryStore as any).majors = ((inMemoryStore as any).majors || []).filter((m: any) => m.id !== id);
      }
      return res.json({ success: true, message: 'Jurusan berhasil dihapus' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

}
