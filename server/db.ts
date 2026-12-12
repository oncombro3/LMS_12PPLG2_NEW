import mongoose from 'mongoose';
import { randomBytes } from 'crypto';
import fs from 'fs';
import path from 'path';
import { hashPassword } from './auth';
import {
  ClassRoomModel,
  UserModel,
  ExamModel,
  AssessmentModel,
  TaskModel,
  MaterialModel,
  QuizModel,
  AttendanceModel,
  AnnouncementModel,
  SubjectModel,
  MajorModel,
} from './models';
export {
  ClassRoomModel,
  UserModel,
  ExamModel,
  AssessmentModel,
  TaskModel,
  MaterialModel,
  QuizModel,
  AttendanceModel,
  AnnouncementModel,
  SubjectModel,
  MajorModel,
} from './models';
import {
  INITIAL_CLASSES,
  INITIAL_USERS_ROSTER,
  INITIAL_ONLINE_EXAMS,
  INITIAL_ASSESSMENTS,
  INITIAL_DAILY_TASKS,
  INITIAL_LEARNING_MATERIALS,
  INITIAL_INTERACTIVE_QUIZZES,
  INITIAL_ATTENDANCE,
  INITIAL_ANNOUNCEMENTS,
  INITIAL_SUBJECTS,
  INITIAL_MAJORS,
} from '../src/data/schoolData';

const LOCAL_DB_FILE = path.resolve(process.cwd(), 'local-database.json');

function loadInitialStore() {
  const defaultData = {
    classes: JSON.parse(JSON.stringify(INITIAL_CLASSES)),
    users: JSON.parse(JSON.stringify(INITIAL_USERS_ROSTER)),
    exams: JSON.parse(JSON.stringify(INITIAL_ONLINE_EXAMS)),
    assessments: JSON.parse(JSON.stringify(INITIAL_ASSESSMENTS)),
    tasks: JSON.parse(JSON.stringify(INITIAL_DAILY_TASKS)),
    materials: JSON.parse(JSON.stringify(INITIAL_LEARNING_MATERIALS)),
    quizzes: JSON.parse(JSON.stringify(INITIAL_INTERACTIVE_QUIZZES)),
    attendance: JSON.parse(JSON.stringify(INITIAL_ATTENDANCE)),
    announcements: JSON.parse(JSON.stringify(INITIAL_ANNOUNCEMENTS)),
    subjects: JSON.parse(JSON.stringify(INITIAL_SUBJECTS)),
    majors: JSON.parse(JSON.stringify(INITIAL_MAJORS)),
  };

  try {
    if (fs.existsSync(LOCAL_DB_FILE)) {
      const content = fs.readFileSync(LOCAL_DB_FILE, 'utf-8');
      if (content && content.trim()) {
        const parsed = JSON.parse(content);
        console.log(`📂 [Local Database] Loaded persistent data from ${LOCAL_DB_FILE}`);
        return {
          ...defaultData,
          ...parsed,
          users: Array.isArray(parsed.users) ? parsed.users : defaultData.users,
          classes: Array.isArray(parsed.classes) ? parsed.classes : defaultData.classes,
          exams: Array.isArray(parsed.exams) ? parsed.exams : defaultData.exams,
          tasks: Array.isArray(parsed.tasks) ? parsed.tasks : defaultData.tasks,
          assessments: Array.isArray(parsed.assessments) ? parsed.assessments : defaultData.assessments,
          materials: Array.isArray(parsed.materials) ? parsed.materials : defaultData.materials,
          quizzes: Array.isArray(parsed.quizzes) ? parsed.quizzes : defaultData.quizzes,
          announcements: Array.isArray(parsed.announcements) ? parsed.announcements : defaultData.announcements,
          subjects: Array.isArray(parsed.subjects) ? parsed.subjects : defaultData.subjects,
          majors: Array.isArray(parsed.majors) ? parsed.majors : defaultData.majors,
        };
      }
    }
  } catch (err: any) {
    console.warn('⚠️ [Local Database] Could not read local-database.json, fallback to defaults:', err.message);
  }

  // Create initial file so it exists immediately
  try {
    fs.writeFileSync(LOCAL_DB_FILE, JSON.stringify(defaultData, null, 2), 'utf-8');
  } catch {}

  return defaultData;
}

// Persistent Storage Fallback (stores directly in local-database.json on disk)
export const inMemoryStore = loadInitialStore();

export function saveLocalStore() {
  try {
    fs.writeFileSync(LOCAL_DB_FILE, JSON.stringify(inMemoryStore, null, 2), 'utf-8');
  } catch (err: any) {
    console.error('⚠️ [Local Database] Error saving local-database.json:', err.message);
  }
}

let isMongoConnected = false;
let mongoConnectionPromise: Promise<boolean> | undefined;

function requiresMongoConnection() {
  return process.env.NODE_ENV === 'production' ||
    (Boolean(process.env.VERCEL) && process.env.NODE_ENV !== 'development');
}

export function getDbStatus() {
  const hasEnvUri = Boolean(process.env.MONGODB_URI);
  const isDeployedWithoutMongo =
    hasEnvUri && (requiresMongoConnection() || Boolean(process.env.VERCEL));
  return {
    isMongoConnected,
    mode: isMongoConnected ? 'mongodb' : isDeployedWithoutMongo ? 'mongodb-disconnected' : 'local-json-database',
    hasEnvUri,
    localFile: 'local-database.json',
  };
}

export async function connectToDatabase() {
  const mongoUri = process.env.MONGODB_URI;

  if (!mongoUri) {
    if (requiresMongoConnection()) {
      throw new Error('MONGODB_URI must be configured for production.');
    }
    console.log('ℹ️ [MongoDB] MONGODB_URI not detected in environment. Using in-memory fallback store.');
    return false;
  }

  try {
    if (mongoose.connection.readyState === 1) {
      isMongoConnected = true;
      return true;
    }

    if (!mongoConnectionPromise) {
      mongoConnectionPromise = (async () => {
        console.log('🔄 [MongoDB] Connecting to MongoDB Atlas...');
        await mongoose.connect(mongoUri, {
          serverSelectionTimeoutMS: 5000,
        });

        isMongoConnected = true;
        console.log('✅ [MongoDB Atlas] Connected successfully to online school database.');
        await seedMongoIfEmpty();
        return true;
      })();
    }

    return await mongoConnectionPromise;
  } catch (error: any) {
    mongoConnectionPromise = undefined;
    isMongoConnected = false;
    if (requiresMongoConnection()) {
      console.error('❌ [MongoDB] Production connection failed:', error.message);
      throw error;
    }
    console.error('⚠️ [MongoDB] Connection warning, continuing with fallback:', error.message);
    return false;
  }
}

async function seedMongoIfEmpty() {
  try {
    const classCount = await ClassRoomModel.countDocuments();
    if (classCount === 0) {
      console.log('🌱 [MongoDB Atlas] Seeding initial school classes...');
      await ClassRoomModel.insertMany(INITIAL_CLASSES);
    }

    const userCount = await UserModel.countDocuments();
    if (userCount === 0) {
      const seedPassword = process.env.INITIAL_ACCOUNT_PASSWORD;
      if ((process.env.NODE_ENV === 'production' || process.env.VERCEL) && !seedPassword) {
        throw new Error('INITIAL_ACCOUNT_PASSWORD is required to seed the first production accounts.');
      }
      console.log('🌱 [MongoDB Atlas] Seeding initial users roster...');
      const initialUsers = await Promise.all(
        INITIAL_USERS_ROSTER.map(async (user) => ({
          ...user,
          password: await hashPassword(
            user.role === 'admin'
              ? seedPassword || user.password || 'password123'
              : randomBytes(32).toString('base64url')
          ),
        }))
      );
      await UserModel.insertMany(initialUsers);
    }

    const examCount = await ExamModel.countDocuments();
    if (examCount === 0) {
      await ExamModel.insertMany(INITIAL_ONLINE_EXAMS);
    }

    const assessmentCount = await AssessmentModel.countDocuments();
    if (assessmentCount === 0) {
      await AssessmentModel.insertMany(INITIAL_ASSESSMENTS);
    }

    const taskCount = await TaskModel.countDocuments();
    if (taskCount === 0) {
      await TaskModel.insertMany(INITIAL_DAILY_TASKS);
    }

    const materialCount = await MaterialModel.countDocuments();
    if (materialCount === 0) {
      await MaterialModel.insertMany(INITIAL_LEARNING_MATERIALS);
    }

    const quizCount = await QuizModel.countDocuments();
    if (quizCount === 0) {
      await QuizModel.insertMany(INITIAL_INTERACTIVE_QUIZZES);
    }

    const attendanceCount = await AttendanceModel.countDocuments();
    if (attendanceCount === 0) {
      await AttendanceModel.insertMany(INITIAL_ATTENDANCE);
    }

    const announcementCount = await AnnouncementModel.countDocuments();
    if (announcementCount === 0) {
      await AnnouncementModel.insertMany(INITIAL_ANNOUNCEMENTS);
    }

    const subjectCount = await SubjectModel.countDocuments();
    if (subjectCount === 0) {
      console.log('🌱 [MongoDB Atlas] Seeding initial school subjects...');
      await SubjectModel.insertMany(INITIAL_SUBJECTS);
    }

    const majorCount = await MajorModel.countDocuments();
    if (majorCount === 0) {
      console.log('🌱 [MongoDB Atlas] Seeding initial school majors...');
      await MajorModel.insertMany(INITIAL_MAJORS);
    }
    console.log('✅ [MongoDB Atlas] Seeding check completed.');
  } catch (err: any) {
    console.warn('⚠️ [MongoDB] Seeding error:', err.message);
    throw err;
  }
}
