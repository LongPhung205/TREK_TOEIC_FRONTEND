export type LessonStatus = 'DRAFT' | 'PUBLISHED' | 'COMPLETED';

export interface CurriculumLesson {
  id: number;
  courseClassId: number;
  lessonNumber: number;
  title: string;
  sessionObjective?: string;
  grammarFocus?: string;
  vocabularyTopic?: string;
  audioUrl?: string;
  slideUrl?: string;
  documentUrls: string[];
  homeworkAssignmentId?: number;
  status: LessonStatus;
  orderIndex: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateLessonRequest {
  lessonNumber: number;
  title: string;
  sessionObjective?: string;
  grammarFocus?: string;
  vocabularyTopic?: string;
  audioUrl?: string;
  slideUrl?: string;
  documentUrls?: string[];
  homeworkAssignmentId?: number;
  status?: LessonStatus;
  orderIndex?: number;
}

export interface UpdateLessonRequest {
  lessonNumber?: number;
  title?: string;
  sessionObjective?: string;
  grammarFocus?: string;
  vocabularyTopic?: string;
  audioUrl?: string;
  slideUrl?: string;
  documentUrls?: string[];
  homeworkAssignmentId?: number;
  status?: LessonStatus;
  orderIndex?: number;
}

export interface ReorderLessonsRequest {
  lessonIds: number[];
}

export interface ClassCurriculumFile {
  name: string;
  url: string;
  size: number;
  updatedAt: string;
}
