import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ClassManagementService } from '../../../core/services/class-management.service';
import { CourseService } from '../../../core/services/course.service';
import { ClassroomService } from '../../../core/services/classroom.service';
import {
  ClassFilter,
  ClassKpiStats,
  ClassStatus,
  ClassSummary,
  CreateClassPayload,
  PreviewScheduleRequest,
  PreviewScheduleResponse,
  ScheduledSession,
  UpdateClassPayload
} from '../../../core/models/class-management.model';
import { CourseSummary, TeacherSummary } from '../../../core/models/course.model';
import { Classroom, RoomType } from '../../../core/models/classroom.model';
import { TranslationService } from '../../../core/services/translation.service';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { SessionCoordinationModalComponent } from './modals/session-coordination-modal.component';

interface ScheduleFormItem {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  defaultClassroomId?: number;
}

@Component({
  selector: 'app-admin-classes',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, TranslatePipe, SessionCoordinationModalComponent],
  templateUrl: './admin-classes.component.html',
  styleUrl: './admin-classes.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminClassesComponent implements OnInit {
  private readonly classService = inject(ClassManagementService);
  private readonly courseService = inject(CourseService);
  private readonly classroomService = inject(ClassroomService);
  readonly translationService = inject(TranslationService);

  readonly classes = signal<ClassSummary[]>([]);
  readonly stats = signal<ClassKpiStats>({
    totalClasses: 0,
    openClasses: 0,
    inProgressClasses: 0,
    totalStudents: 0
  });
  readonly courses = signal<CourseSummary[]>([]);
  readonly teachers = signal<TeacherSummary[]>([]);
  readonly availableRooms = signal<Classroom[]>([]);
  readonly isLoading = signal<boolean>(true);

  readonly successMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);

  // Filters
  readonly searchKeyword = signal<string>('');
  readonly courseFilter = signal<number | 'ALL'>('ALL');
  readonly statusFilter = signal<ClassStatus | 'ALL'>('ALL');
  readonly formatFilter = signal<RoomType | 'ALL'>('ALL');

  // Pagination
  readonly currentPage = signal<number>(0);
  readonly pageSize = signal<number>(10);
  readonly totalElements = signal<number>(0);
  readonly totalPages = signal<number>(0);

  // Drawer chi tiết buổi học (Session Drawer)
  readonly isDrawerOpen = signal<boolean>(false);
  readonly selectedClassForDrawer = signal<ClassSummary | null>(null);
  readonly drawerSessions = signal<ScheduledSession[]>([]);
  readonly isDrawerLoading = signal<boolean>(false);

  // Modal Create / Edit
  readonly isModalOpen = signal<boolean>(false);
  readonly isEditing = signal<boolean>(false);
  readonly selectedClassId = signal<number | null>(null);
  readonly isSubmitting = signal<boolean>(false);
  readonly modalError = signal<string | null>(null);

  // Modal Form
  formCourseId: number = 0;
  formClassCode: string = '';
  formClassName: string = '';
  formTeacherId: number | null = null;
  formStartDate: string = '';
  formMaxStudents: number = 25;
  formLearningFormat: RoomType = 'OFFLINE';
  formStatus: ClassStatus = 'OPEN';
  formSchedules: ScheduleFormItem[] = [];

  // Preview schedule
  readonly previewResult = signal<PreviewScheduleResponse | null>(null);
  readonly isPreviewLoading = signal<boolean>(false);

  // Modal Delete
  readonly isDeleteModalOpen = signal<boolean>(false);
  readonly classToDelete = signal<ClassSummary | null>(null);
  readonly isDeleting = signal<boolean>(false);

  // Weekday options ( chuẩn VN 2 = Thứ Hai .. 8 = Chủ Nhật)
  readonly weekdayOptions = [
    { value: 2, label: 'Thứ Hai' },
    { value: 3, label: 'Thứ Ba' },
    { value: 4, label: 'Thứ Tư' },
    { value: 5, label: 'Thứ Năm' },
    { value: 6, label: 'Thứ Sáu' },
    { value: 7, label: 'Thứ Bảy' },
    { value: 8, label: 'Chủ Nhật' }
  ];

  ngOnInit(): void {
    this.loadStats();
    this.loadDropdownData();
    this.loadClasses();
  }

  loadStats(): void {
    this.classService.getClassKpiStats().subscribe({
      next: res => {
        if (res.code === 1000 && res.data) {
          this.stats.set(res.data);
        }
      },
      error: err => console.error('Lỗi tải thống kê lớp học:', err)
    });
  }

  loadDropdownData(): void {
    this.courseService.getCourses({}).subscribe({
      next: res => {
        if (res.code === 1000 && res.data) {
          this.courses.set(res.data.content);
        }
      }
    });

    this.courseService.getActiveTeachers().subscribe({
      next: res => {
        if (res.code === 1000 && res.data) {
          this.teachers.set(res.data);
        }
      }
    });

    this.classroomService.getAvailableClassrooms().subscribe({
      next: res => {
        if (res.code === 1000 && res.data) {
          this.availableRooms.set(res.data);
        }
      }
    });
  }

  loadClasses(): void {
    this.isLoading.set(true);
    const filter: ClassFilter = {};

    if (this.searchKeyword().trim()) {
      filter.keyword = this.searchKeyword().trim();
    }
    if (this.courseFilter() !== 'ALL') {
      filter.courseId = this.courseFilter() as number;
    }
    if (this.statusFilter() !== 'ALL') {
      filter.status = this.statusFilter() as ClassStatus;
    }
    if (this.formatFilter() !== 'ALL') {
      filter.learningFormat = this.formatFilter() as RoomType;
    }

    this.classService.getClasses(filter, this.currentPage(), this.pageSize()).subscribe({
      next: res => {
        if (res.code === 1000 && res.data) {
          this.classes.set(res.data.content);
          this.totalElements.set(res.data.totalElements);
          this.totalPages.set(res.data.totalPages);
        }
        this.isLoading.set(false);
      },
      error: () => {
        this.errorMessage.set('Không thể tải danh sách lớp học');
        this.isLoading.set(false);
      }
    });
  }

  onSearchChange(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.searchKeyword.set(val);
    this.currentPage.set(0);
    this.loadClasses();
  }

  onCourseFilterChange(event: Event): void {
    const val = (event.target as HTMLSelectElement).value;
    this.courseFilter.set(val === 'ALL' ? 'ALL' : Number(val));
    this.currentPage.set(0);
    this.loadClasses();
  }

  onStatusFilterChange(event: Event): void {
    const val = (event.target as HTMLSelectElement).value as ClassStatus | 'ALL';
    this.statusFilter.set(val);
    this.currentPage.set(0);
    this.loadClasses();
  }

  onFormatFilterChange(event: Event): void {
    const val = (event.target as HTMLSelectElement).value as RoomType | 'ALL';
    this.formatFilter.set(val);
    this.currentPage.set(0);
    this.loadClasses();
  }

  goToPage(page: number): void {
    if (page >= 0 && page < this.totalPages()) {
      this.currentPage.set(page);
      this.loadClasses();
    }
  }

  // ===================================================================
  // DRAWER CHI TIẾT BUỔI HỌC
  // ===================================================================

  openDrawer(classItem: ClassSummary): void {
    this.selectedClassForDrawer.set(classItem);
    this.isDrawerOpen.set(true);
    this.isDrawerLoading.set(true);

    this.classService.getClassSessions(classItem.id).subscribe({
      next: res => {
        if (res.code === 1000 && res.data) {
          this.drawerSessions.set(res.data);
        }
        this.isDrawerLoading.set(false);
      },
      error: () => {
        this.isDrawerLoading.set(false);
      }
    });
  }

  closeDrawer(): void {
    this.isDrawerOpen.set(false);
    this.selectedClassForDrawer.set(null);
    this.drawerSessions.set([]);
  }

  // ===================================================================
  // MODAL ĐIỀU PHỐI CA HỌC (LH-M02)
  // ===================================================================
  readonly isCoordinationModalOpen = signal<boolean>(false);
  readonly selectedSessionForCoordination = signal<ScheduledSession | null>(null);

  openCoordinationModal(session: ScheduledSession): void {
    this.selectedSessionForCoordination.set(session);
    this.isCoordinationModalOpen.set(true);
  }

  closeCoordinationModal(): void {
    this.isCoordinationModalOpen.set(false);
    this.selectedSessionForCoordination.set(null);
  }

  onSessionCoordinated(updated: ScheduledSession): void {
    this.successMessage.set(`Đã điều phối ca học #${updated.sessionNumber} thành công!`);
    const cls = this.selectedClassForDrawer();
    if (cls) {
      this.openDrawer(cls);
    }
    this.loadClasses();
  }

  // ===================================================================
  // MODAL TẠO & SỬA LỚP
  // ===================================================================

  openCreateModal(): void {
    this.isEditing.set(false);
    this.selectedClassId.set(null);
    this.modalError.set(null);
    this.previewResult.set(null);

    const firstCourse = this.courses()[0];
    this.formCourseId = firstCourse ? firstCourse.id : 0;
    this.formClassCode = '';
    this.formClassName = '';
    this.formTeacherId = this.teachers()[0] ? this.teachers()[0].id : null;
    this.formStartDate = new Date().toISOString().split('T')[0];
    this.formMaxStudents = 25;
    this.formLearningFormat = 'OFFLINE';
    this.formStatus = 'OPEN';

    // Mặc định tạo lịch Thứ 2 - 4 - 6 lúc 18:00 - 20:00
    const defaultRoom = this.availableRooms()[0];
    this.formSchedules = [
      { dayOfWeek: 2, startTime: '18:00', endTime: '20:00', defaultClassroomId: defaultRoom?.id },
      { dayOfWeek: 4, startTime: '18:00', endTime: '20:00', defaultClassroomId: defaultRoom?.id },
      { dayOfWeek: 6, startTime: '18:00', endTime: '20:00', defaultClassroomId: defaultRoom?.id }
    ];

    this.isModalOpen.set(true);
  }

  openEditModal(classItem: ClassSummary): void {
    this.isEditing.set(true);
    this.selectedClassId.set(classItem.id);
    this.modalError.set(null);
    this.previewResult.set(null);

    this.formCourseId = classItem.courseId;
    this.formClassCode = classItem.classCode;
    this.formClassName = classItem.className;
    this.formTeacherId = classItem.teacherId || null;
    this.formStartDate = classItem.startDate;
    this.formMaxStudents = classItem.maxStudents;
    this.formLearningFormat = classItem.learningFormat;
    this.formStatus = classItem.status;

    if (classItem.schedules && classItem.schedules.length > 0) {
      this.formSchedules = classItem.schedules.map(s => ({
        dayOfWeek: s.dayOfWeek,
        startTime: s.startTime.substring(0, 5),
        endTime: s.endTime.substring(0, 5),
        defaultClassroomId: s.classroomId
      }));
    } else {
      this.formSchedules = [];
    }

    this.isModalOpen.set(true);
  }

  closeModal(): void {
    this.isModalOpen.set(false);
    this.modalError.set(null);
    this.previewResult.set(null);
  }

  addScheduleItem(): void {
    const defaultRoom = this.availableRooms()[0];
    this.formSchedules.push({
      dayOfWeek: 2,
      startTime: '18:00',
      endTime: '20:00',
      defaultClassroomId: defaultRoom?.id
    });
  }

  removeScheduleItem(index: number): void {
    this.formSchedules.splice(index, 1);
  }

  // Instant Capacity Warning: Kiểm tra xem phòng được chọn có đủ sức chứa không
  isRoomCapacityExceeded(roomId?: number): boolean {
    if (!roomId) return false;
    const room = this.availableRooms().find(r => r.id === Number(roomId));
    return room ? room.capacity < this.formMaxStudents : false;
  }

  getRoomCapacity(roomId?: number): number {
    if (!roomId) return 0;
    const room = this.availableRooms().find(r => r.id === Number(roomId));
    return room ? room.capacity : 0;
  }

  previewSchedule(): void {
    if (!this.formCourseId) {
      this.modalError.set('Vui lòng chọn khóa học để xem trước lịch');
      return;
    }
    if (!this.formStartDate) {
      this.modalError.set('Vui lòng chọn ngày khai giảng');
      return;
    }
    if (this.formSchedules.length === 0) {
      this.modalError.set('Vui lòng cấu hình ít nhất 1 ca học trong tuần');
      return;
    }

    this.isPreviewLoading.set(true);
    this.modalError.set(null);

    const req: PreviewScheduleRequest = {
      courseId: this.formCourseId,
      startDate: this.formStartDate,
      schedules: this.formSchedules.map(s => ({
        dayOfWeek: s.dayOfWeek,
        startTime: s.startTime.length === 5 ? `${s.startTime}:00` : s.startTime,
        endTime: s.endTime.length === 5 ? `${s.endTime}:00` : s.endTime,
        defaultClassroomId: s.defaultClassroomId ? Number(s.defaultClassroomId) : undefined
      }))
    };

    this.classService.previewSchedule(req).subscribe({
      next: res => {
        this.isPreviewLoading.set(false);
        if (res.code === 1000 && res.data) {
          this.previewResult.set(res.data);
        }
      },
      error: err => {
        this.isPreviewLoading.set(false);
        this.modalError.set(err.error?.message || 'Không thể xem trước lịch học');
      }
    });
  }

  submitModal(): void {
    if (!this.formClassCode.trim()) {
      this.modalError.set('Vui lòng nhập mã lớp học');
      return;
    }
    if (!this.formClassName.trim()) {
      this.modalError.set('Vui lòng nhập tên lớp học');
      return;
    }
    if (!this.formStartDate) {
      this.modalError.set('Vui lòng chọn ngày khai giảng');
      return;
    }

    // Kiểm tra sức chứa các phòng đã chọn
    for (const schedule of this.formSchedules) {
      if (this.isRoomCapacityExceeded(schedule.defaultClassroomId)) {
        this.modalError.set(`Phòng học được chọn có sức chứa nhỏ hơn sĩ số tối đa (${this.formMaxStudents} học viên). Vui lòng chọn phòng khác.`);
        return;
      }
    }

    this.isSubmitting.set(true);
    this.modalError.set(null);

    const formattedSchedules = this.formSchedules.map(s => ({
      dayOfWeek: Number(s.dayOfWeek),
      startTime: s.startTime.length === 5 ? `${s.startTime}:00` : s.startTime,
      endTime: s.endTime.length === 5 ? `${s.endTime}:00` : s.endTime,
      defaultClassroomId: s.defaultClassroomId ? Number(s.defaultClassroomId) : undefined
    }));

    if (this.isEditing()) {
      const updatePayload: UpdateClassPayload = {
        className: this.formClassName.trim(),
        learningFormat: this.formLearningFormat,
        startDate: this.formStartDate,
        maxStudents: this.formMaxStudents,
        status: this.formStatus,
        teacherId: this.formTeacherId ? Number(this.formTeacherId) : undefined,
        schedules: formattedSchedules
      };

      this.classService.updateClass(this.selectedClassId()!, updatePayload).subscribe({
        next: res => {
          this.isSubmitting.set(false);
          this.closeModal();
          this.successMessage.set(`Cập nhật lớp học ${res.data?.classCode} thành công`);
          this.loadStats();
          this.loadClasses();
        },
        error: err => {
          this.isSubmitting.set(false);
          this.modalError.set(err.error?.message || 'Có lỗi xảy ra khi cập nhật lớp học');
        }
      });
    } else {
      const createPayload: CreateClassPayload = {
        courseId: Number(this.formCourseId),
        classCode: this.formClassCode.trim().toUpperCase(),
        className: this.formClassName.trim(),
        learningFormat: this.formLearningFormat,
        startDate: this.formStartDate,
        maxStudents: this.formMaxStudents,
        teacherId: this.formTeacherId ? Number(this.formTeacherId) : undefined,
        schedules: formattedSchedules
      };

      this.classService.createClass(createPayload).subscribe({
        next: res => {
          this.isSubmitting.set(false);
          this.closeModal();
          this.successMessage.set(`Mở lớp học ${res.data?.classCode} thành công với lịch học tự động né ngày lễ`);
          this.loadStats();
          this.loadClasses();
        },
        error: err => {
          this.isSubmitting.set(false);
          this.modalError.set(err.error?.message || 'Có lỗi xảy ra khi mở lớp học');
        }
      });
    }
  }

  // ===================================================================
  // MODAL DELETE
  // ===================================================================

  openDeleteModal(classItem: ClassSummary): void {
    this.classToDelete.set(classItem);
    this.isDeleteModalOpen.set(true);
  }

  closeDeleteModal(): void {
    this.classToDelete.set(null);
    this.isDeleteModalOpen.set(false);
  }

  confirmDelete(): void {
    const classItem = this.classToDelete();
    if (!classItem) return;

    this.isDeleting.set(true);
    this.classService.deleteClass(classItem.id).subscribe({
      next: () => {
        this.isDeleting.set(false);
        this.closeDeleteModal();
        this.successMessage.set(`Đã xóa lớp học ${classItem.classCode} thành công`);
        this.loadStats();
        this.loadClasses();
      },
      error: err => {
        this.isDeleting.set(false);
        this.errorMessage.set(err.error?.message || 'Không thể xóa lớp học');
      }
    });
  }

  // Helpers
  getWeekdayLabel(day: number): string {
    const found = this.weekdayOptions.find(w => w.value === day);
    return found ? found.label : `T${day}`;
  }

  getCapacityColor(rate: number): string {
    if (rate >= 100) return '#dc2626'; // Đỏ (Full)
    if (rate >= 70) return '#d97706';  // Cam (Sắp đầy)
    return '#2563eb';                  // Xanh lam (Bình thường)
  }

  clearAlerts(): void {
    this.successMessage.set(null);
    this.errorMessage.set(null);
  }
}
