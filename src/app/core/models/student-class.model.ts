import { ScheduledSession } from './class-management.model';
import { RoomRecording } from './live-room.model';

export interface StudentClassLesson {
  id: number;
  sessionOrder: number;
  title: string;
  targetSkills?: string;
  content?: string;
  materialsUrl?: string;
  audioMaterialsUrl?: string;
}

export interface StudentClassSession {
  session: ScheduledSession;
  roomOpen: boolean;
  attendanceStatus?: string | null;
  recordings: RoomRecording[];
}

export interface StudentClassDetails {
  classId: number;
  classCode: string;
  className: string;
  courseName: string;
  learningFormat: string;
  lessons: StudentClassLesson[];
  sessions: StudentClassSession[];
}
