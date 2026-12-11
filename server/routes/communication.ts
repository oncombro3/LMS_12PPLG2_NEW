import type { Express } from 'express';
import {
  AnnouncementModel,
  AttendanceModel,
  getDbStatus,
  inMemoryStore,
} from '../db';
import { EXECUTIVE_DATA } from '../../src/data/schoolData';

export function registerCommunicationRoutes(app: Express) {
  // --- 6. PENGUMUMAN SEKOLAH & GURU (ANNOUNCEMENTS API) ---
  app.get('/api/announcements', async (req, res) => {
    try {
      const { isMongoConnected } = getDbStatus();
      if (isMongoConnected) {
        const announcements = await AnnouncementModel.find().sort({ pinned: -1, createdAt: -1 }).lean();
        return res.json(announcements);
      }
      // Sort pinned first
      const sorted = [...inMemoryStore.announcements].sort((a: any, b: any) => {
        if (a.pinned && !b.pinned) return -1;
        if (!a.pinned && b.pinned) return 1;
        return 0;
      });
      return res.json(sorted);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/announcements', async (req, res) => {
    try {
      const data = req.body;
      const { isMongoConnected } = getDbStatus();

      const newAnnouncement = {
        id: `ann-${Date.now()}`,
        title: data.title,
        author: data.author || 'Guru Pengampu',
        authorRole: data.authorRole || 'Guru / Wali Kelas',
        date: data.date || new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }),
        content: data.content,
        badge: data.badge || 'Penting',
        priority: data.priority || 'normal',
        tags: Array.isArray(data.tags) ? data.tags : (data.tags ? data.tags.split(',').map((t: string) => t.trim()) : ['Pengumuman']),
        targetClass: data.targetClass || 'Semua Kelas',
        pinned: Boolean(data.pinned),
        attachmentName: data.attachmentName || undefined,
        attachmentUrl: data.attachmentUrl || undefined,
      };

      if (isMongoConnected) {
        const created = await AnnouncementModel.create(newAnnouncement);
        return res.status(201).json(created);
      } else {
        inMemoryStore.announcements.unshift(newAnnouncement);
        return res.status(201).json(newAnnouncement);
      }
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.delete('/api/announcements/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const { isMongoConnected } = getDbStatus();

      if (isMongoConnected) {
        await AnnouncementModel.deleteOne({ id });
      } else {
        inMemoryStore.announcements = inMemoryStore.announcements.filter((a: any) => a.id !== id);
      }
      return res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.put('/api/announcements/:id/pin', async (req, res) => {
    try {
      const { id } = req.params;
      const { isMongoConnected } = getDbStatus();

      if (isMongoConnected) {
        const item = await AnnouncementModel.findOne({ id });
        if (!item) return res.status(404).json({ error: 'Announcement not found' });
        item.pinned = !item.pinned;
        await item.save();
        return res.json(item);
      } else {
        const item = inMemoryStore.announcements.find((a: any) => a.id === id);
        if (!item) return res.status(404).json({ error: 'Announcement not found' });
        item.pinned = !item.pinned;
        return res.json(item);
      }
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // --- 7. PRESENSI & STATISTIK EKSEKUTIF ---
  app.get('/api/attendance', async (req, res) => {
    try {
      const { isMongoConnected } = getDbStatus();
      if (isMongoConnected) {
        const att = await AttendanceModel.find().sort({ createdAt: -1 }).lean();
        return res.json(att);
      }
      return res.json(inMemoryStore.attendance);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/executive/stats', (req, res) => {
    res.json(EXECUTIVE_DATA);
  });

}
