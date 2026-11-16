export interface ActiveExamSession {
  examId: string;
  examTitle: string;
  studentId: string;
  studentName: string;
  studentClass: string;
  startedAtIso: string;
  startedAtMs: number;
  endTimeMs: number;
  answers: Record<string, number | string>;
  flaggedQuestions: string[];
  violationsCount: number;
  currentQIndex: number;
  updatedAtMs: number;
}

const SESSION_KEY_PREFIX = 'cbt_active_exam_session_';

function getSessionKey(studentId: string): string {
  return `${SESSION_KEY_PREFIX}${studentId}`;
}

export function getActiveExamSession(studentId?: string | null): ActiveExamSession | null {
  if (!studentId || typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(getSessionKey(studentId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveExamSession;
    if (!parsed || !parsed.examId || !parsed.studentId || !parsed.endTimeMs) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveActiveExamSession(session: ActiveExamSession): void {
  if (!session?.studentId || typeof window === 'undefined') return;
  try {
    localStorage.setItem(getSessionKey(session.studentId), JSON.stringify(session));
  } catch (err) {
    console.warn('Gagal menyimpan sesi ulangan aktif:', err);
  }
}

export function clearActiveExamSession(studentId?: string | null): void {
  if (!studentId || typeof window === 'undefined') return;
  try {
    localStorage.removeItem(getSessionKey(studentId));
  } catch {
    // ignore
  }
}

export function getRemainingExamSeconds(session: ActiveExamSession): number {
  if (!session?.endTimeMs) return 0;
  return Math.max(0, Math.ceil((session.endTimeMs - Date.now()) / 1000));
}
