import type { Express } from 'express';
import { ExamModel, getDbStatus, inMemoryStore } from '../db';

export function registerExamRoutes(app: Express) {
  // --- 1. ULANGAN ONLINE / CBT API ---
  const normalizeExamScores = (ex: any) => {
    if (!ex || !ex.questions) return ex;
    const mcQ = ex.questions.filter((q: any) => q.type === 'multiple_choice' || (q.options && q.options.length > 0 && q.type !== 'essay'));
    if (mcQ.length === 0) return ex;
    
    if (Array.isArray(ex.results)) {
      ex.results = ex.results.map((r: any) => {
        if (!r.answers) return r;
        let correct = 0;
        mcQ.forEach((q: any) => {
          const ans = r.answers[q.id];
          if (ans !== undefined && Number(ans) === Number(q.correctIndex)) {
            correct++;
          }
        });
        const recalculatedScore = Math.round((correct / mcQ.length) * 100);
        return {
          ...r,
          score: recalculatedScore,
          isPassed: recalculatedScore >= (ex.passingScore || 75)
        };
      });
    }

    if (ex.myResult && ex.myResult.answers) {
      let correct = 0;
      mcQ.forEach((q: any) => {
        const ans = ex.myResult.answers[q.id];
        if (ans !== undefined && Number(ans) === Number(q.correctIndex)) {
          correct++;
        }
      });
      const recalculatedScore = Math.round((correct / mcQ.length) * 100);
      ex.myResult = {
        ...ex.myResult,
        score: recalculatedScore,
        isPassed: recalculatedScore >= (ex.passingScore || 75)
      };
    }
    return ex;
  };

  app.get('/api/exams', async (req, res) => {
    try {
      const { isMongoConnected } = getDbStatus();
      if (isMongoConnected) {
        const exams = await ExamModel.find().lean();
        return res.json(exams.map(normalizeExamScores));
      }
      return res.json(inMemoryStore.exams.map(normalizeExamScores));
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Buat Ulangan Baru (Guru / Kurikulum)
  app.post('/api/exams', async (req, res) => {
    try {
      const examData = req.body;
      const { isMongoConnected } = getDbStatus();
      const newExam = {
        id: `exam-${Date.now()}`,
        code: examData.code || `CBT-${Date.now().toString().slice(-4)}`,
        title: examData.title,
        subject: examData.subject || 'Produktif PPLG',
        teacher: examData.teacher || 'Hendra Setiawan, M.Kom.',
        teacherAvatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=HendraTeacher&backgroundColor=b6e3f4',
        targetClass: examData.targetClass || 'XII PPLG 2',
        examType: examData.examType || 'Ulangan Harian',
        token: (examData.token || 'PPLG26').toUpperCase(),
        durationMinutes: Number(examData.durationMinutes) || 45,
        startDate: examData.startDate || 'Hari Ini',
        endDate: examData.endDate || 'Hari Ini, 23:59 WIB',
        totalQuestions: examData.questions?.length || 0,
        passingScore: Number(examData.passingScore) || 75,
        status: 'active',
        antiCheat: examData.antiCheat || {
          lockdownFullscreen: true,
          tabSwitchLimit: 3,
          shuffleQuestions: true,
          shuffleOptions: true,
        },
        questions: examData.questions || [],
        results: [],
        isScoreAnnounced: Boolean(examData.isScoreAnnounced) || false,
      };

      if (isMongoConnected) {
        const created = await ExamModel.create(newExam);
        return res.status(201).json(created);
      } else {
        inMemoryStore.exams.unshift(newExam);
        return res.status(201).json(newExam);
      }
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Validasi Token Ujian
  app.post('/api/exams/:id/verify-token', async (req, res) => {
    try {
      const { id } = req.params;
      const { token } = req.body;
      const { isMongoConnected } = getDbStatus();

      let exam: any = null;
      if (isMongoConnected) {
        exam = await ExamModel.findOne({ id }).lean();
      } else {
        exam = inMemoryStore.exams.find((e: any) => e.id === id);
      }

      if (!exam) return res.status(404).json({ error: 'Ujian tidak ditemukan' });

      if (exam.token.trim().toUpperCase() === (token || '').trim().toUpperCase()) {
        return res.json({ valid: true, exam });
      } else {
        return res.status(400).json({ valid: false, error: 'Token ujian salah! Hubungi guru pengawas.' });
      }
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Submit Hasil Pengerjaan Siswa (Auto-Grade)
  app.post('/api/exams/:id/submit', async (req, res) => {
    try {
      const { id } = req.params;
      const { studentId, studentName, studentClass, answers, violationsCount, flaggedQuestions } = req.body;
      const { isMongoConnected } = getDbStatus();

      let exam: any = null;
      if (isMongoConnected) {
        exam = await ExamModel.findOne({ id });
      } else {
        exam = inMemoryStore.exams.find((e: any) => e.id === id);
      }

      if (!exam) return res.status(404).json({ error: 'Ujian tidak ditemukan' });

      // Hitung skor otomatis: HANYA soal Pilihan Ganda (PG) yang dihitung nilainya
      const mcQuestions = (exam.questions || []).filter(
        (q: any) => q.type === 'multiple_choice' || (q.options && q.options.length > 0 && q.type !== 'essay')
      );
      let correctMc = 0;

      mcQuestions.forEach((q: any) => {
        const studentAns = answers ? answers[q.id] : undefined;
        if (studentAns !== undefined && Number(studentAns) === Number(q.correctIndex)) {
          correctMc++;
        }
      });

      // Jika seluruh PG benar (misal 9 dari 9 PG), nilai = 100
      const finalScore = mcQuestions.length > 0
        ? Math.round((correctMc / mcQuestions.length) * 100)
        : 100;
      const isPassed = finalScore >= (exam.passingScore || 75);

      const result = {
        studentId: studentId || 'std-1201',
        studentName: studentName || 'Muhammad Farhan Ramadhan',
        studentClass: studentClass || 'XII PPLG 2',
        startedAt: new Date().toLocaleTimeString('id-ID'),
        finishedAt: new Date().toLocaleTimeString('id-ID'),
        answers,
        flaggedQuestions: flaggedQuestions || [],
        score: finalScore,
        maxScore: 100,
        isPassed,
        violationsCount: Number(violationsCount) || 0,
        gradedByTeacher: true,
      };

      if (isMongoConnected) {
        // Hapus submission sebelumnya jika ada
        exam.results = exam.results.filter((r: any) => r.studentId !== result.studentId);
        exam.results.push(result);
        exam.myResult = result;
        await exam.save();
        return res.json({ success: true, result, exam });
      } else {
        if (!exam.results) exam.results = [];
        exam.results = exam.results.filter((r: any) => r.studentId !== result.studentId);
        exam.results.push(result);
        exam.myResult = result;
        return res.json({ success: true, result, exam });
      }
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Hapus Ulangan (Guru / Admin)
  app.delete('/api/exams/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const { isMongoConnected } = getDbStatus();
      if (isMongoConnected) {
        await ExamModel.deleteOne({ id });
      } else {
        inMemoryStore.exams = (inMemoryStore.exams as any[]).filter((e: any) => e.id !== id);
      }
      return res.json({ success: true, message: 'Ulangan berhasil dihapus' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Update Ulangan / Aktifkan Kembali & Perpanjang Waktu (Guru / Admin)
  app.put('/api/exams/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const updates = req.body;
      const { isMongoConnected } = getDbStatus();

      if (isMongoConnected) {
        const updated = await ExamModel.findOneAndUpdate(
          { id },
          { $set: updates },
          { new: true }
        ).lean();
        if (!updated) return res.status(404).json({ error: 'Ulangan tidak ditemukan' });
        return res.json(updated);
      } else {
        const idx = inMemoryStore.exams.findIndex((e: any) => e.id === id);
        if (idx === -1) return res.status(404).json({ error: 'Ulangan tidak ditemukan' });
        inMemoryStore.exams[idx] = { ...inMemoryStore.exams[idx], ...updates };
        return res.json(inMemoryStore.exams[idx]);
      }
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

}
