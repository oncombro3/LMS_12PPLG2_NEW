import type { Express } from 'express';
import {
  AssessmentModel,
  MaterialModel,
  QuizModel,
  TaskModel,
  getDbStatus,
  inMemoryStore,
} from '../db';

export function registerLearningRoutes(app: Express) {
  // --- 2. ASESMEN KURIKULUM MERDEKA API ---
  app.get('/api/assessments', async (req, res) => {
    try {
      const { isMongoConnected } = getDbStatus();
      if (isMongoConnected) {
        const assessments = await AssessmentModel.find().lean();
        return res.json(assessments);
      }
      return res.json(inMemoryStore.assessments);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/assessments', async (req, res) => {
    try {
      const data = req.body;
      const { isMongoConnected } = getDbStatus();
      const newAss = {
        id: `ass-${Date.now()}`,
        title: data.title,
        subject: data.subject || 'PWPB',
        teacher: data.teacher || 'Hendra Setiawan, M.Kom.',
        type: data.type || 'Formatif',
        competencyTarget: data.competencyTarget || 'Tujuan Pembelajaran Capaian Kompetensi',
        targetClass: data.targetClass || 'XII PPLG 2',
        deadline: data.deadline || '28 Agu 2026',
        status: 'active',
        instructions: data.instructions || [],
        rubric: data.rubric || [],
        submissions: [],
      };

      if (isMongoConnected) {
        const saved = await AssessmentModel.create(newAss);
        return res.status(201).json(saved);
      } else {
        inMemoryStore.assessments.unshift(newAss);
        return res.status(201).json(newAss);
      }
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/assessments/:id/submit', async (req, res) => {
    try {
      const { id } = req.params;
      const { studentId, studentName, content, fileUrl } = req.body;
      const { isMongoConnected } = getDbStatus();

      const sub = {
        studentId: studentId || 'std-1201',
        studentName: studentName || 'Muhammad Farhan',
        submittedAt: new Date().toLocaleDateString('id-ID'),
        fileUrl: fileUrl || '',
        content: content || '',
        predicate: 'Menunggu Penilaian',
      };

      if (isMongoConnected) {
        const ass = await AssessmentModel.findOne({ id });
        if (!ass) return res.status(404).json({ error: 'Asesmen not found' });
        ass.submissions.push(sub);
        await ass.save();
        return res.json(ass);
      } else {
        const ass = inMemoryStore.assessments.find((a: any) => a.id === id);
        if (!ass) return res.status(404).json({ error: 'Asesmen not found' });
        ass.submissions.push(sub);
        return res.json(ass);
      }
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Hapus Asesmen (Guru / Admin)
  app.delete('/api/assessments/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const { isMongoConnected } = getDbStatus();
      if (isMongoConnected) {
        await AssessmentModel.deleteOne({ id });
      } else {
        inMemoryStore.assessments = (inMemoryStore.assessments as any[]).filter((a: any) => a.id !== id);
      }
      return res.json({ success: true, message: 'Asesmen berhasil dihapus' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // --- 3. TUGAS HARIAN API ---
  app.get('/api/tasks', async (req, res) => {
    try {
      const { isMongoConnected } = getDbStatus();
      if (isMongoConnected) {
        const tasks = await TaskModel.find().lean();
        return res.json(tasks);
      }
      return res.json(inMemoryStore.tasks);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/tasks', async (req, res) => {
    try {
      const data = req.body;
      const { isMongoConnected } = getDbStatus();
      const newTask = {
        id: `task-${Date.now()}`,
        title: data.title,
        subject: data.subject || 'PWPB',
        teacher: data.teacher || 'Hendra Setiawan, M.Kom.',
        targetClass: data.targetClass || 'XII PPLG 2',
        assignedDate: 'Hari ini',
        dueDate: data.dueDate || 'Besok, 23:59 WIB',
        instructions: data.instructions || '',
        imageUrl: data.imageUrl || undefined,
        maxScore: Number(data.maxScore) || 100,
        attachments: data.attachments || [],
        submissions: [],
      };

      if (isMongoConnected) {
        const saved = await TaskModel.create(newTask);
        return res.status(201).json(saved);
      } else {
        inMemoryStore.tasks.unshift(newTask);
        return res.status(201).json(newTask);
      }
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/tasks/:id/submit', async (req, res) => {
    try {
      const { id } = req.params;
      const { studentId, studentName, workContent, githubUrl, attachmentUrl } = req.body;
      const { isMongoConnected } = getDbStatus();

      const sub = {
        studentId: studentId || 'std-1201',
        studentName: studentName || 'Muhammad Farhan',
        submittedAt: new Date().toLocaleDateString('id-ID'),
        workContent: workContent || '',
        githubUrl: githubUrl || '',
        attachmentUrl: attachmentUrl || '',
        status: 'submitted',
      };

      if (isMongoConnected) {
        const task = await TaskModel.findOne({ id });
        if (!task) return res.status(404).json({ error: 'Tugas not found' });
        task.submissions.push(sub);
        task.mySubmission = sub;
        await task.save();
        return res.json(task);
      } else {
        const task = inMemoryStore.tasks.find((t: any) => t.id === id);
        if (!task) return res.status(404).json({ error: 'Tugas not found' });
        task.submissions.push(sub);
        task.mySubmission = sub;
        return res.json(task);
      }
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Hapus Tugas (Guru / Admin)
  app.delete('/api/tasks/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const { isMongoConnected } = getDbStatus();
      if (isMongoConnected) {
        await TaskModel.deleteOne({ id });
      } else {
        inMemoryStore.tasks = (inMemoryStore.tasks as any[]).filter((t: any) => t.id !== id);
      }
      return res.json({ success: true, message: 'Tugas berhasil dihapus' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Update Tugas / Perpanjang Tenggat (Guru / Admin)
  app.put('/api/tasks/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const updates = req.body;
      const { isMongoConnected } = getDbStatus();

      if (isMongoConnected) {
        const updated = await TaskModel.findOneAndUpdate(
          { id },
          { $set: updates },
          { new: true }
        ).lean();
        if (!updated) return res.status(404).json({ error: 'Tugas tidak ditemukan' });
        return res.json(updated);
      } else {
        const idx = inMemoryStore.tasks.findIndex((t: any) => t.id === id);
        if (idx === -1) return res.status(404).json({ error: 'Tugas tidak ditemukan' });
        inMemoryStore.tasks[idx] = { ...inMemoryStore.tasks[idx], ...updates };
        return res.json(inMemoryStore.tasks[idx]);
      }
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // --- 4. MATERI PEMBELAJARAN API ---
  app.get('/api/materials', async (req, res) => {
    try {
      const { isMongoConnected } = getDbStatus();
      if (isMongoConnected) {
        const materials = await MaterialModel.find().lean();
        return res.json(materials);
      }
      return res.json(inMemoryStore.materials);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/materials', async (req, res) => {
    try {
      const data = req.body;
      const { isMongoConnected } = getDbStatus();
      const newMat = {
        id: `mat-${Date.now()}`,
        title: data.title,
        subject: data.subject || 'PWPB',
        teacher: data.teacher || 'Hendra Setiawan, M.Kom.',
        teacherAvatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=HendraTeacher&backgroundColor=b6e3f4',
        targetClass: data.targetClass || 'XII PPLG 2',
        chapter: data.chapter || 'Bab Materi Baru',
        type: data.type || 'document',
        readTime: data.readTime || '15 Menit',
        summary: data.summary || '',
        contentMarkdown: data.contentMarkdown || '',
        codeSnippet: data.codeSnippet,
        viewsCount: 1,
        completedByStudent: false,
      };

      if (isMongoConnected) {
        const saved = await MaterialModel.create(newMat);
        return res.status(201).json(saved);
      } else {
        inMemoryStore.materials.unshift(newMat);
        return res.status(201).json(newMat);
      }
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Hapus Materi (Guru / Admin)
  app.delete('/api/materials/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const { isMongoConnected } = getDbStatus();
      if (isMongoConnected) {
        await MaterialModel.deleteOne({ $or: [{ id }, { _id: id }] });
      } else {
        inMemoryStore.materials = (inMemoryStore.materials as any[]).filter((m: any) => m.id !== id);
      }
      return res.json({ success: true, message: 'Materi berhasil dihapus' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // --- 5. KUIS INTERAKTIF API ---
  app.get('/api/quizzes', async (req, res) => {
    try {
      const { isMongoConnected } = getDbStatus();
      if (isMongoConnected) {
        const quizzes = await QuizModel.find().lean();
        return res.json(quizzes);
      }
      return res.json(inMemoryStore.quizzes);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/quizzes', async (req, res) => {
    try {
      const data = req.body;
      const { isMongoConnected } = getDbStatus();
      const newQuiz = {
        id: `quiz-${Date.now()}`,
        title: data.title,
        subject: data.subject || 'PWPB',
        teacher: data.teacher || 'Hendra Setiawan, M.Kom.',
        targetClass: data.targetClass || 'XII PPLG 2',
        topic: data.topic || 'Pemrograman',
        deadline: data.deadline || '',
        durationMinutes: Number(data.durationMinutes) || 30,
        passingScore: Number(data.passingScore) || 75,
        totalQuestions: data.questions?.length || 0,
        questions: data.questions || [],
      };

      if (isMongoConnected) {
        const created = await QuizModel.create(newQuiz);
        return res.status(201).json(created);
      } else {
        inMemoryStore.quizzes.unshift(newQuiz);
        return res.status(201).json(newQuiz);
      }
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/quizzes/:id/complete', async (req, res) => {
    try {
      const { id } = req.params;
      const { score } = req.body;
      const { isMongoConnected } = getDbStatus();

      if (isMongoConnected) {
        const quiz = await QuizModel.findOne({ id });
        if (!quiz) return res.status(404).json({ error: 'Quiz not found' });
        quiz.isCompleted = true;
        quiz.lastScore = Number(score);
        await quiz.save();
        return res.json(quiz);
      } else {
        const quiz = inMemoryStore.quizzes.find((q: any) => q.id === id);
        if (!quiz) return res.status(404).json({ error: 'Quiz not found' });
        quiz.isCompleted = true;
        quiz.lastScore = Number(score);
        return res.json(quiz);
      }
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Hapus Kuis (Guru / Admin)
  app.delete('/api/quizzes/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const { isMongoConnected } = getDbStatus();
      if (isMongoConnected) {
        await QuizModel.deleteOne({ id });
      } else {
        inMemoryStore.quizzes = (inMemoryStore.quizzes as any[]).filter((q: any) => q.id !== id);
      }
      return res.json({ success: true, message: 'Kuis berhasil dihapus' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

}
