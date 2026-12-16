export type LearningFormat = 'ONLINE' | 'OFFLINE';
export type ClassStatus = 'OPEN' | 'FULL' | 'REGISTRATION_CLOSED' | 'IN_PROGRESS' | 'CLOSED';
export type CourseStatus = 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';

export interface CourseCategory {
  id: number;
  categoryCode: string;
  categoryName: string;
  categoryNameEn?: string;
  description?: string;
}

export interface TeacherSummary {
  id: number;
  fullName: string;
  email: string;
  phoneNumber?: string;
  avatarUrl?: string;
  toeicScore?: number;
  specialization?: string;
}

export interface CourseClass {
  id: number;
  courseId: number;
  courseName: string;
  courseNameEn?: string;
  originalFee?: number;
  discountedFee?: number;
  courseBannerUrl?: string;
  bannerUrl?: string;
  teacherId?: number;
  teacherName?: string;
  teacherAvatarUrl?: string;
  teacherBio?: string;
  classCode: string;
  className: string;
  classNameEn?: string;
  learningFormat: LearningFormat;
  scheduleText: string;
  roomOrLink?: string;
  startDate: string;
  firstSessionDate?: string;
  endDate: string;
  maxStudents: number;
  currentStudents: number;
  remainingSeats: number;
  status: ClassStatus;
}

export interface CourseSummary {
  id: number;
  courseCode: string;
  courseName: string;
  courseNameEn?: string;
  categoryId: number;
  categoryName: string;
  categoryNameEn?: string;
  targetScore: number;
  durationWeeks: number;
  totalSessions: number;
  originalFee: number;
  discountedFee?: number;
  bannerUrl?: string;
  status: CourseStatus;
  openClassesCount: number;
  classes?: CourseClass[];
}

export interface CourseDetail {
  id: number;
  courseCode: string;
  courseName: string;
  courseNameEn?: string;
  categoryId: number;
  categoryName: string;
  categoryNameEn?: string;
  targetScore: number;
  durationWeeks: number;
  totalSessions: number;
  originalFee: number;
  discountedFee?: number;
  bannerUrl?: string;
  syllabus?: string;
  status: CourseStatus;
  classes: CourseClass[];
}

export interface CourseFilter {
  keyword?: string;
  courseId?: number;
  upcomingOnly?: boolean;
  targetScore?: number;
  categoryId?: number;
  learningFormat?: LearningFormat;
  page?: number;
  size?: number;
  sortBy?: string;
  sortDir?: 'ASC' | 'DESC';
}

export interface CreateCourseRequest {
  courseCode: string;
  courseName: string;
  courseNameEn?: string;
  categoryId: number;
  targetScore: number;
  durationWeeks: number;
  totalSessions: number;
  originalFee: number;
  discountedFee?: number;
  bannerUrl?: string;
  syllabus?: string;
}

export interface UpdateCourseRequest {
  courseName: string;
  courseNameEn?: string;
  categoryId: number;
  targetScore: number;
  durationWeeks: number;
  totalSessions: number;
  originalFee: number;
  discountedFee?: number;
  bannerUrl?: string;
  syllabus?: string;
  status?: CourseStatus;
}

export interface CreateClassRequest {
  courseId: number;
  classCode: string;
  className: string;
  classNameEn?: string;
  learningFormat: LearningFormat;
  scheduleText: string;
  roomOrLink?: string;
  startDate: string;
  firstSessionDate?: string;
  endDate: string;
  maxStudents: number;
  teacherId?: number;
}

export interface UpdateClassRequest {
  className: string;
  classNameEn?: string;
  learningFormat: LearningFormat;
  scheduleText: string;
  roomOrLink?: string;
  startDate: string;
  firstSessionDate?: string;
  endDate: string;
  maxStudents: number;
  status: ClassStatus;
  teacherId?: number;
}

