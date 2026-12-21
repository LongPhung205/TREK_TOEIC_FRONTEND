import {ChangeDetectionStrategy, Component, OnInit, inject, signal, computed} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {ActivatedRoute, RouterLink} from '@angular/router';
import {ClassManagementService} from '../../../core/services/class-management.service';
import {CourseService} from '../../../core/services/course.service';
import {ClassroomService} from '../../../core/services/classroom.service';
import {
  ClassFilter,
  ClassKpiStats,
  ClassStatus,
  ClassSummary,
  ClassTransfer,
  CreateClassPayload,
  PreviewScheduleRequest,
  PreviewScheduleResponse,
  ScheduledSession,
  StudentSuspension,
  SuggestedClassForResume,
  SuspensionStatus,
  TransferStatus,
  UpdateClassPayload
} from '../../../core/models/class-management.model';
import {CourseSummary, TeacherSummary} from '../../../core/models/course.model';
import {CampusItem, Classroom, RoomType} from '../../../core/models/classroom.model';
import {TranslationService} from '../../../core/services/translation.service';
import {TranslatePipe} from '../../../core/pipes/translate.pipe';
import {hasSessionStarted} from '../../../core/utils/session-time';
import {SessionCoordinationModalComponent} from './modals/session-coordination-modal.component';
import {AdminPageTemplateComponent} from '../../../shared/components/admin-page-template/admin-page-template.component';
import {AdminPaginationComponent} from '../../../shared/components/admin-pagination/admin-pagination.component';
import {AdminStatItem, AdminStatsSectionComponent} from '../../../shared/components/admin-stats-section/admin-stats-section.component';

interface ScheduleFormItem {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  defaultClassroomId?: number;
}

import {AdminPageHeaderComponent} from '../../../shared/components/admin-page-header/admin-page-header.component';
@Component({
  selector: 'app-admin-classes',
  standalone: true,
  imports: [AdminPageHeaderComponent, CommonModule, FormsModule, RouterLink, TranslatePipe, SessionCoordinationModalComponent, AdminPageTemplateComponent, AdminPaginationComponent, AdminStatsSectionComponent],
  templateUrl: './admin-classes.component.html',
  styleUrl: './admin-classes.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminClassesComponent implements OnInit {
  readonly hasSessionStarted = hasSessionStarted;
  private readonly classService = inject(ClassManagementService);
  private readonly courseService = inject(CourseService);
  private readonly classroomService = inject(ClassroomService);
  private readonly route = inject(ActivatedRoute);
  readonly translationService = inject(TranslationService);

  readonly classes = signal<ClassSummary[]>([]);
  readonly stats = signal<ClassKpiStats>({
    totalClasses: 0,
    openClasses: 0,
    inProgressClasses: 0,
    totalStudents: 0
  });
  readonly summaryItems = computed<AdminStatItem[]>(() => [
    { labelKey: 'admin.classManagement.totalClasses', value: this.stats().totalClasses, icon: 'classes', tone: 'primary' },
    { labelKey: 'admin.classManagement.openEnrollment', value: this.stats().openClasses, icon: 'check', tone: 'success' },
    { labelKey: 'admin.classManagement.teaching', value: this.stats().inProgressClasses, icon: 'clock', tone: 'info' },
    { labelKey: 'admin.classManagement.totalLearners', value: this.stats().totalStudents, icon: 'learners', tone: 'warning' }
  ]);
  readonly courses = signal<CourseSummary[]>([]);
  readonly teachers = signal<TeacherSummary[]>([]);
  readonly availableRooms = signal<Classroom[]>([]);
  readonly campuses = signal<CampusItem[]>([]);

  roomsForSelectedCampus(): Classroom[] {
    const campus = this.formCampus;
    return campus
      ? this.availableRooms().filter(room => room.campus === campus && room.roomType === 'OFFLINE')
      : [];
  }

  readonly isLoading = signal<boolean>(true);

  readonly successMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly createdClassInfo = signal<{ classCode: string; firstDate: string; campus?: string } | null>(null);

  // Main Tab Navigation ('CLASSES' | 'REQUESTS')
  readonly activeTab = signal<'CLASSES' | 'REQUESTS'>('CLASSES');

  // Academic Requests Sub-tabs ('TRANSFERS' | 'SUSPENSIONS')
  readonly academicSubTab = signal<'TRANSFERS' | 'SUSPENSIONS'>('TRANSFERS');

  // Transfers (Chuyển Lớp)
  readonly transfers = signal<ClassTransfer[]>([]);
  readonly transferStatusFilter = signal<TransferStatus | 'ALL'>('ALL');
  readonly transferSearchTerm = signal<string>('');
  readonly isTransfersLoading = signal<boolean>(false);

  // Reject Transfer Modal
  readonly isRejectModalOpen = signal<boolean>(false);
  readonly selectedTransferToReject = signal<ClassTransfer | null>(null);
  readonly rejectionReason = signal<string>('');
  readonly isRejecting = signal<boolean>(false);

  // Suspensions (Bảo Lưu)
  readonly suspensions = signal<StudentSuspension[]>([]);
  readonly suspensionStatusFilter = signal<SuspensionStatus | 'ALL'>('ALL');
  readonly suspensionSearchTerm = signal<string>('');
  readonly isSuspensionsLoading = signal<boolean>(false);

  // Academic KPIs
  readonly transferKpis = computed(() => {
    const list = this.transfers();
    return {
      total: list.length,
      pending: list.filter(t => t.status === 'PENDING').length,
      approved: list.filter(t => t.status === 'APPROVED').length,
      rejected: list.filter(t => t.status === 'REJECTED').length
    };
  });

  readonly suspensionKpis = computed(() => {
    const list = this.suspensions();
    return {
      total: list.length,
      suspended: list.filter(s => s.status === 'SUSPENDED').length,
      resumed: list.filter(s => s.status === 'RESUMED').length,
      expired: list.filter(s => s.status === 'EXPIRED').length
    };
  });

  readonly academicSummaryItems = computed<AdminStatItem[]>(() => {
    if (this.academicSubTab() === 'TRANSFERS') {
      const stats = this.transferKpis();
      return [
        {labelKey: 'admin.classManagement.transferRequests', value: stats.total, icon: 'test', tone: 'primary'},
        {labelKey: 'admin.classManagement.pending', value: stats.pending, icon: 'clock', tone: 'warning'},
        {labelKey: 'admin.classManagement.approved', value: stats.approved, icon: 'check', tone: 'success'},
        {labelKey: 'admin.classManagement.rejected', value: stats.rejected, icon: 'warning', tone: 'info'}
      ];
    }

    const stats = this.suspensionKpis();
    return [
      {labelKey: 'admin.classManagement.suspensionCount', value: stats.total, icon: 'test', tone: 'primary'},
      {labelKey: 'admin.classManagement.suspended', value: stats.suspended, icon: 'shield', tone: 'warning'},
      {labelKey: 'admin.classManagement.resumed', value: stats.resumed, icon: 'check', tone: 'success'},
      {labelKey: 'admin.classManagement.expired', value: stats.expired, icon: 'clock', tone: 'info'}
    ];
  });

  readonly pendingTransfersCount = computed(() => this.transferKpis().pending);
  readonly activeSuspensionsCount = computed(() => this.suspensionKpis().suspended);

  // Filtered lists with local search
  readonly filteredTransfers = computed(() => {
    const term = this.transferSearchTerm().trim().toLowerCase();
    const list = this.transfers();
    if (!term) return list;
    return list.filter(t =>
      (t.studentName && t.studentName.toLowerCase().includes(term)) ||
      (t.studentEmail && t.studentEmail.toLowerCase().includes(term)) ||
      (t.fromClassCode && t.fromClassCode.toLowerCase().includes(term)) ||
      (t.fromClassName && t.fromClassName.toLowerCase().includes(term)) ||
      (t.toClassCode && t.toClassCode.toLowerCase().includes(term)) ||
      (t.toClassName && t.toClassName.toLowerCase().includes(term)) ||
      (t.requestReason && t.requestReason.toLowerCase().includes(term))
    );
  });

  readonly filteredSuspensions = computed(() => {
    const term = this.suspensionSearchTerm().trim().toLowerCase();
    const list = this.suspensions();
    if (!term) return list;
    return list.filter(s =>
      (s.studentName && s.studentName.toLowerCase().includes(term)) ||
      (s.studentEmail && s.studentEmail.toLowerCase().includes(term)) ||
      (s.classCode && s.classCode.toLowerCase().includes(term)) ||
      (s.className && s.className.toLowerCase().includes(term)) ||
      (s.courseName && s.courseName.toLowerCase().includes(term)) ||
      (s.reason && s.reason.toLowerCase().includes(term)) ||
      (s.resumedClassCode && s.resumedClassCode.toLowerCase().includes(term))
    );
  });

  // Resume Study Modal (LH05)
  readonly isResumeModalOpen = signal<boolean>(false);
  readonly selectedSuspensionToResume = signal<StudentSuspension | null>(null);
  readonly suggestedClasses = signal<SuggestedClassForResume[]>([]);
  readonly isSuggestionsLoading = signal<boolean>(false);
  readonly selectedTargetClassId = signal<number | null>(null);
  readonly resumeNote = signal<string>('');
  readonly isResuming = signal<boolean>(false);

  // Filters
  readonly searchKeyword = signal<string>('');
  readonly courseFilter = signal<number | 'ALL'>('ALL');
  readonly teacherFilter = signal<number | 'ALL'>('ALL');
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
  formCourseId = 0;
  formCampus = '';
  formRoomId?: number;
  formCampusChanged = false;
  formClassCode = '';
  formClassName = '';
  private isClassNameAutoGenerated = true;
  formTeacherId: number | null = null;
  formStartDate = '';
  formMaxStudents = 25;
  formLearningFormat: RoomType = 'OFFLINE';
  formStatus: ClassStatus = 'OPEN';
  formScheduleText = '';
  formCalculatedEndDate?: string;
  formBannerUrl = '';
  readonly isUploadingBanner = signal<boolean>(false);
  formSchedules: ScheduleFormItem[] = [];
  selectedTimePreset = '19:00-21:00';
  customStartTime = '19:00';
  customEndTime = '21:00';
  readonly timePresets = [
    {label: 'admin.classManagement.earlyMorning', start: '06:00', end: '08:00'},
    {label: 'admin.classManagement.morning', start: '08:00', end: '10:00'},
    {label: 'admin.classManagement.afternoon', start: '14:00', end: '16:00'},
    {label: 'admin.classManagement.evening', start: '19:00', end: '21:00'},
    {label: 'admin.classManagement.lateEvening', start: '20:00', end: '22:00'}
  ];

  // Preview schedule
  readonly previewResult = signal<PreviewScheduleResponse | null>(null);
  readonly isPreviewLoading = signal<boolean>(false);

  // Modal Delete
  readonly isDeleteModalOpen = signal<boolean>(false);
  readonly classToDelete = signal<ClassSummary | null>(null);
  readonly isDeleting = signal<boolean>(false);

  // Weekday options ( chuẩn VN 2 = Thứ Hai .. 8 = Chủ Nhật)
  readonly weekdayOptions = [
    {value: 2, label: 'admin.classManagement.monday'},
    {value: 3, label: 'admin.classManagement.tuesday'},
    {value: 4, label: 'admin.classManagement.wednesday'},
    {value: 5, label: 'admin.classManagement.thursday'},
    {value: 6, label: 'admin.classManagement.friday'},
    {value: 7, label: 'admin.classManagement.saturday'},
    {value: 8, label: 'admin.classManagement.sunday'}
  ];

  ngOnInit(): void {
    this.route.queryParams.subscribe(params => {
      if (params['courseId']) {
        this.courseFilter.set(Number(params['courseId']));
      }
      if (params['teacherId']) {
        this.teacherFilter.set(Number(params['teacherId']));
      }
    });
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

    this.classroomService.getCampuses(undefined, 'ACTIVE').subscribe({
      next: res => {
        if (res.code === 1000 && res.data) {
          this.campuses.set(res.data);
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
    if (this.teacherFilter() !== 'ALL') {
      filter.teacherId = this.teacherFilter() as number;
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
        this.errorMessage.set(this.translationService.translate('admin.classManagement.loadClassesError'));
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

  onTeacherFilterChange(event: Event): void {
    const val = (event.target as HTMLSelectElement).value;
    this.teacherFilter.set(val === 'ALL' ? 'ALL' : Number(val));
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
    this.successMessage.set(this.translationService.translate('admin.classManagement.coordinateSuccess', {session: updated.sessionNumber}));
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
    this.formScheduleText = '';
    this.formCalculatedEndDate = undefined;
    this.formBannerUrl = '';

    const firstCourse = this.courses()[0];
    this.formCourseId = firstCourse ? firstCourse.id : 0;
    this.formCampus = '';
    this.formRoomId = undefined;
    this.formCampusChanged = false;
    this.formClassCode = '';
    this.formClassName = '';
    this.isClassNameAutoGenerated = true;
    this.formTeacherId = this.teachers()[0] ? this.teachers()[0].id : null;
    this.formStartDate = new Date().toISOString().split('T')[0];
    this.formMaxStudents = 25;
    this.formLearningFormat = 'OFFLINE';
    this.formStatus = 'OPEN';

    this.formSchedules = [];
    this.selectedTimePreset = '19:00-21:00';
    this.customStartTime = '19:00';
    this.customEndTime = '21:00';

    this.isModalOpen.set(true);
    if (this.formCourseId) this.onCourseChange(this.formCourseId);
  }

  openEditModal(classItem: ClassSummary): void {
    this.isEditing.set(true);
    this.selectedClassId.set(classItem.id);
    this.modalError.set(null);
    this.previewResult.set(null);

    this.formCourseId = classItem.courseId;
    this.formCampus = classItem.schedules?.find(s => s.classroomCampus)?.classroomCampus || '';
    this.formCampusChanged = false;
    const scheduleRoomIds = classItem.schedules?.map(schedule => schedule.classroomId).filter((id): id is number => id != null) || [];
    this.formRoomId = scheduleRoomIds.length === classItem.schedules?.length && new Set(scheduleRoomIds).size === 1
      ? scheduleRoomIds[0] : undefined;
    this.formClassCode = classItem.classCode;
    this.formClassName = classItem.className;
    this.formTeacherId = classItem.teacherId || null;
    this.formStartDate = classItem.startDate;
    this.formMaxStudents = classItem.maxStudents;
    this.formLearningFormat = classItem.learningFormat;
    this.formStatus = classItem.status;
    this.formScheduleText = classItem.scheduleText || '';
    this.formCalculatedEndDate = classItem.endDate;
    this.formBannerUrl = classItem.bannerUrl || '';

    if (classItem.schedules && classItem.schedules.length > 0) {
      this.formSchedules = classItem.schedules.map(s => ({
        dayOfWeek: s.dayOfWeek,
        startTime: s.startTime.substring(0, 5),
        endTime: s.endTime.substring(0, 5),
        defaultClassroomId: s.classroomId
      }));
    } else if (classItem.scheduleText) {
      // Tự động phân tích scheduleText có sẵn (ví dụ: Thứ 3, 5, 7 (18:00 - 19:30))
      this.formSchedules = this.parseScheduleText(classItem.scheduleText);
    } else {
      this.formSchedules = [];
    }
    this.syncSelectedTimeFromSchedules();

    this.isModalOpen.set(true);

    // Tự động kích hoạt xem trước để hiển thị ngày bế giảng chính xác và các ngày lễ né được
    if (this.formCourseId && this.formStartDate && this.formSchedules.length > 0) {
      this.previewSchedule();
    }
  }

  parseScheduleText(text: string): ScheduleFormItem[] {
    if (!text) return [];

    const timeMatch = text.match(/(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})/);
    const startTime = timeMatch ? timeMatch[1].padStart(5, '0') : '18:00';
    const endTime = timeMatch ? timeMatch[2].padStart(5, '0') : '20:00';

    const dayPart = text.includes('(') ? text.split('(')[0] : text;
    const days: number[] = [];

    const matches = dayPart.match(/[2-7]/g);
    if (matches) {
      for (const m of matches) {
        const val = Number(m);
        if (!days.includes(val)) {
          days.push(val);
        }
      }
    }

    if (/chủ nhật|cn/i.test(dayPart)) {
      if (!days.includes(8)) {
        days.push(8);
      }
    }

    days.sort((a, b) => a - b);

    return days.map(d => ({
      dayOfWeek: d,
      startTime,
      endTime,
      defaultClassroomId: undefined
    }));
  }

  applyScheduleFromText(): void {
    if (this.formScheduleText) {
      this.formSchedules = this.parseScheduleText(this.formScheduleText);
      this.applyRoomToSchedules();
      this.syncSelectedTimeFromSchedules();
    }
  }

  closeModal(): void {
    this.isModalOpen.set(false);
    this.modalError.set(null);
    this.previewResult.set(null);
  }

  isScheduleDaySelected(day: number): boolean {
    return this.formSchedules.some(schedule => Number(schedule.dayOfWeek) === day);
  }

  toggleScheduleDay(day: number): void {
    if (this.isScheduleDaySelected(day)) {
      this.formSchedules = this.formSchedules.filter(schedule => Number(schedule.dayOfWeek) !== day);
    } else {
      this.formSchedules = [...this.formSchedules, {
        dayOfWeek: day,
        startTime: this.customStartTime,
        endTime: this.customEndTime,
        defaultClassroomId: this.formRoomId
      }].sort((a, b) => a.dayOfWeek - b.dayOfWeek);
    }
    this.previewResult.set(null);
  }

  selectTimePreset(start: string, end: string): void {
    this.selectedTimePreset = `${start}-${end}`;
    this.customStartTime = start;
    this.customEndTime = end;
    this.applyTimeToSchedules();
  }

  onCustomTimeChange(): void {
    this.selectedTimePreset = 'custom';
    this.applyTimeToSchedules();
  }

  private applyTimeToSchedules(): void {
    this.formSchedules = this.formSchedules.map(schedule => ({
      ...schedule,
      startTime: this.customStartTime,
      endTime: this.customEndTime
    }));
    this.previewResult.set(null);
  }

  private syncSelectedTimeFromSchedules(): void {
    const first = this.formSchedules[0];
    if (!first) return;
    this.customStartTime = first.startTime;
    this.customEndTime = first.endTime;
    const matched = this.timePresets.find(preset => preset.start === first.startTime && preset.end === first.endTime);
    this.selectedTimePreset = matched ? `${matched.start}-${matched.end}` : 'custom';
  }

  onCourseChange(courseId: number | string): void {
    const selectedCourseId = Number(courseId);
    if (!selectedCourseId || this.isEditing()) return;
    this.formCourseId = selectedCourseId;
    this.formClassCode = '';
    const selectedCourse = this.courses().find(course => course.id === selectedCourseId);
    if (this.isClassNameAutoGenerated) this.formClassName = '';

    this.classService.getNextClassCode(selectedCourseId).subscribe({
      next: response => {
        if (this.formCourseId !== selectedCourseId || !response.data) return;
        this.formClassCode = response.data;
        if (this.isClassNameAutoGenerated && selectedCourse) {
          const group = response.data.match(/-K(\d+)$/i)?.[1];
          const courseTitle = selectedCourse.courseName.replace(/^\s*khóa(?:\s+học)?\s+/i, '').trim();
          this.formClassName = `Lớp ${courseTitle} - K${group || ''}`;
        }
      },
      error: error => {
        this.modalError.set(error.error?.message || this.translationService.translate('admin.classManagement.autoCodeError'));
      }
    });
  }

  onClassNameInput(): void {
    this.isClassNameAutoGenerated = false;
  }

  onCampusChange(campus: string): void {
    if (campus === this.formCampus) return;
    this.formCampus = campus;
    this.formCampusChanged = true;
    this.formRoomId = undefined;
    this.formSchedules = this.formSchedules.map(schedule => ({...schedule, defaultClassroomId: undefined}));
  }

  onRoomChange(roomId?: number): void {
    this.formRoomId = roomId ? Number(roomId) : undefined;
    this.applyRoomToSchedules();
  }

  private applyRoomToSchedules(): void {
    this.formSchedules = this.formSchedules.map(schedule => ({...schedule, defaultClassroomId: this.formRoomId}));
    this.previewResult.set(null);
  }

  onLearningFormatChange(format: RoomType): void {
    this.formLearningFormat = format;
    if (format === 'ONLINE') {
      this.formRoomId = undefined;
      this.formSchedules = this.formSchedules.map(schedule => ({...schedule, defaultClassroomId: undefined}));
    }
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

  private validateScheduleSelection(): boolean {
    if (this.formSchedules.length === 0) {
      this.modalError.set(this.translationService.translate('admin.classManagement.weekdayRequired'));
      return false;
    }
    if (this.formSchedules.some(schedule => !schedule.startTime || !schedule.endTime || schedule.endTime <= schedule.startTime)) {
      this.modalError.set(this.translationService.translate('admin.classManagement.endAfterStart'));
      return false;
    }
    if ((!this.isEditing() || this.formCampusChanged) && this.formLearningFormat !== 'ONLINE') {
      if (!this.formCampus) {
        this.modalError.set(this.translationService.translate('admin.classManagement.campusRequired'));
        return false;
      }
      if (this.formSchedules.some(schedule => !schedule.defaultClassroomId)) {
        this.modalError.set(this.translationService.translate('admin.classManagement.roomRequired'));
        return false;
      }
      if (this.formSchedules.some(schedule => {
        const room = this.availableRooms().find(item => item.id === Number(schedule.defaultClassroomId));
        return !room || room.campus !== this.formCampus || room.roomType !== 'OFFLINE';
      })) {
        this.modalError.set(this.translationService.translate('admin.classManagement.roomCampusMismatch'));
        return false;
      }
    }
    if (this.formSchedules.some(schedule => this.isRoomCapacityExceeded(schedule.defaultClassroomId))) {
      this.modalError.set(this.translationService.translate('admin.classManagement.roomCapacity', {capacity: this.formMaxStudents}));
      return false;
    }
    return true;
  }

  previewSchedule(): void {
    if (!this.formCourseId) {
      this.modalError.set(this.translationService.translate('admin.classManagement.courseRequiredPreview'));
      return;
    }
    if (!this.formStartDate) {
      this.modalError.set(this.translationService.translate('admin.classManagement.startRequired'));
      return;
    }

    if (!this.validateScheduleSelection()) return;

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
          this.formCalculatedEndDate = res.data.calculatedEndDate;
        }
      },
      error: err => {
        this.isPreviewLoading.set(false);
        this.modalError.set(err.error?.message || this.translationService.translate('admin.classManagement.previewError'));
      }
    });
  }

  onStartDateChange(): void {
    if (this.formCourseId && this.formStartDate && this.formSchedules.length > 0) {
      this.previewSchedule();
    }
  }

  submitModal(): void {
    if (!this.formClassCode.trim()) {
      this.modalError.set(this.translationService.translate('admin.classManagement.classCodeRequired'));
      return;
    }
    if (!this.formClassName.trim()) {
      this.modalError.set(this.translationService.translate('admin.classManagement.classNameRequired'));
      return;
    }
    if (!this.formStartDate) {
      this.modalError.set(this.translationService.translate('admin.classManagement.startRequired'));
      return;
    }
    if (!this.validateScheduleSelection()) return;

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
        bannerUrl: this.formBannerUrl?.trim() || undefined,
        schedules: formattedSchedules
      };

      this.classService.updateClass(this.selectedClassId()!, updatePayload).subscribe({
        next: res => {
          this.isSubmitting.set(false);
          this.closeModal();
          this.successMessage.set(this.translationService.translate('admin.classManagement.updateSuccess', {code: res.data?.classCode}));
          this.loadStats();
          this.loadClasses();
        },
        error: err => {
          this.isSubmitting.set(false);
          this.modalError.set(err.error?.message || this.translationService.translate('admin.classManagement.updateError'));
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
        bannerUrl: this.formBannerUrl?.trim() || undefined,
        schedules: formattedSchedules
      };

      this.classService.createClass(createPayload).subscribe({
        next: res => {
          this.isSubmitting.set(false);
          this.closeModal();
          const firstDate = res.data?.firstSessionDate || res.data?.startDate || this.formStartDate;
          const campus = res.data?.schedules?.[0]?.classroomCampus || 'ALL';
          this.createdClassInfo.set({
            classCode: res.data?.classCode || this.formClassCode,
            firstDate,
            campus
          });
          const formattedFirstDate = this.formatDate(firstDate);
          this.successMessage.set(this.translationService.translate('admin.classManagement.openSuccess', {
            code: res.data?.classCode,
            date: formattedFirstDate
          }));
          this.loadStats();
          this.loadClasses();
        },
        error: err => {
          this.isSubmitting.set(false);
          this.modalError.set(err.error?.message || this.translationService.translate('admin.classManagement.openError'));
        }
      });
    }
  }

  formatDate(dateStr?: string): string {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return dateStr;
  }

  // Banner upload for class
  onBannerFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;
    const file = input.files[0];

    if (file.size > 10 * 1024 * 1024) {
      this.modalError.set(this.translationService.translate('admin.classManagement.fileTooLarge'));
      input.value = '';
      return;
    }

    this.isUploadingBanner.set(true);
    this.courseService.uploadBanner(file).subscribe({
      next: res => {
        this.isUploadingBanner.set(false);
        this.formBannerUrl = res.data || '';
        this.modalError.set(null);
        input.value = '';
      },
      error: err => {
        this.isUploadingBanner.set(false);
        this.modalError.set(err.error?.message || this.translationService.translate('admin.classManagement.uploadError'));
        input.value = '';
      }
    });
  }

  removeBanner(): void {
    this.formBannerUrl = '';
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
        this.successMessage.set(this.translationService.translate('admin.classManagement.deleteSuccess', {code: classItem.classCode}));
        this.loadStats();
        this.loadClasses();
      },
      error: err => {
        this.isDeleting.set(false);
        this.errorMessage.set(err.error?.message || this.translationService.translate('admin.classManagement.deleteError'));
      }
    });
  }

  // ===================================================================
  // ACADEMIC REQUESTS WORKSPACE (Tab 2: Transfers & Suspensions)
  // ===================================================================

  switchMainTab(tab: 'CLASSES' | 'REQUESTS'): void {
    this.activeTab.set(tab);
    if (tab === 'REQUESTS') {
      if (this.academicSubTab() === 'TRANSFERS') {
        this.loadTransfers();
      } else {
        this.loadSuspensions();
      }
    }
  }

  switchSubTab(subTab: 'TRANSFERS' | 'SUSPENSIONS'): void {
    this.academicSubTab.set(subTab);
    if (subTab === 'TRANSFERS') {
      this.loadTransfers();
    } else {
      this.loadSuspensions();
    }
  }

  loadTransfers(): void {
    this.isTransfersLoading.set(true);
    const status = this.transferStatusFilter() !== 'ALL' ? (this.transferStatusFilter() as TransferStatus) : undefined;
    this.classService.getTransfers(status).subscribe({
      next: res => {
        if (res.code === 1000 && res.data) {
          this.transfers.set(res.data);
        }
        this.isTransfersLoading.set(false);
      },
      error: () => {
        this.errorMessage.set(this.translationService.translate('admin.classManagement.loadTransfersError'));
        this.isTransfersLoading.set(false);
      }
    });
  }

  onTransferFilterChange(event: Event): void {
    const val = (event.target as HTMLSelectElement).value as TransferStatus | 'ALL';
    this.transferStatusFilter.set(val);
    this.loadTransfers();
  }

  setTransferStatus(status: TransferStatus | 'ALL'): void {
    this.transferStatusFilter.set(status);
    this.loadTransfers();
  }

  setSuspensionStatus(status: SuspensionStatus | 'ALL'): void {
    this.suspensionStatusFilter.set(status);
    this.loadSuspensions();
  }

  clearTransferSearch(): void {
    this.transferSearchTerm.set('');
  }

  clearSuspensionSearch(): void {
    this.suspensionSearchTerm.set('');
  }

  setQuickRejectReason(reason: string): void {
    this.rejectionReason.set(this.translationService.translate('admin.classManagement.' + reason));
  }

  getStudentInitials(name?: string): string {
    if (!name) return 'HV';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  getProgressPercentage(completed: number, total: number): number {
    if (!total || total <= 0) return 0;
    return Math.min(100, Math.round((completed / total) * 100));
  }

  getDaysRemaining(expiredDateStr: string): { days: number; isExpired: boolean; isUrgent: boolean; label: string } {
    if (!expiredDateStr) return {days: 0, isExpired: false, isUrgent: false, label: 'N/A'};
    const exp = new Date(expiredDateStr).getTime();
    const now = new Date().getTime();
    const diffDays = Math.ceil((exp - now) / (1000 * 60 * 60 * 24));
    if (diffDays < 0) {
      return {
        days: Math.abs(diffDays),
        isExpired: true,
        isUrgent: true,
        label: this.translationService.translate('admin.classManagement.expiredDays', {days: Math.abs(diffDays)})
      };
    } else if (diffDays === 0) {
      return {
        days: 0,
        isExpired: false,
        isUrgent: true,
        label: this.translationService.translate('admin.classManagement.expiresToday')
      };
    } else {
      return {
        days: diffDays,
        isExpired: false,
        isUrgent: diffDays <= 15,
        label: this.translationService.translate('admin.classManagement.daysLeft', {days: diffDays})
      };
    }
  }

  approveTransfer(t: ClassTransfer): void {
    if (!confirm(this.translationService.translate('admin.classManagement.approveConfirm', {
      student: t.studentName,
      classCode: t.toClassCode
    }))) {
      return;
    }
    this.classService.approveTransfer(t.id).subscribe({
      next: () => {
        this.successMessage.set(this.translationService.translate('admin.classManagement.approveTransferSuccess', {student: t.studentName}));
        this.loadTransfers();
        this.loadClasses();
        this.loadStats();
      },
      error: err => {
        this.errorMessage.set(err.error?.message || this.translationService.translate('admin.classManagement.approveTransferError'));
      }
    });
  }

  openRejectModal(t: ClassTransfer): void {
    this.selectedTransferToReject.set(t);
    this.rejectionReason.set('');
    this.isRejectModalOpen.set(true);
  }

  closeRejectModal(): void {
    this.selectedTransferToReject.set(null);
    this.rejectionReason.set('');
    this.isRejectModalOpen.set(false);
  }

  confirmRejectTransfer(): void {
    const t = this.selectedTransferToReject();
    if (!t) return;
    const reason = this.rejectionReason().trim();
    if (!reason) {
      alert(this.translationService.translate('admin.classManagement.rejectReasonRequired'));
      return;
    }
    this.isRejecting.set(true);
    this.classService.rejectTransfer(t.id, {rejectionNote: reason}).subscribe({
      next: () => {
        this.isRejecting.set(false);
        this.closeRejectModal();
        this.successMessage.set(this.translationService.translate('admin.classManagement.rejectTransferSuccess', {student: t.studentName}));
        this.loadTransfers();
      },
      error: err => {
        this.isRejecting.set(false);
        this.errorMessage.set(err.error?.message || this.translationService.translate('admin.classManagement.rejectTransferError'));
      }
    });
  }

  loadSuspensions(): void {
    this.isSuspensionsLoading.set(true);
    const status = this.suspensionStatusFilter() !== 'ALL' ? (this.suspensionStatusFilter() as SuspensionStatus) : undefined;
    this.classService.getSuspensions(status).subscribe({
      next: res => {
        if (res.code === 1000 && res.data) {
          this.suspensions.set(res.data);
        }
        this.isSuspensionsLoading.set(false);
      },
      error: () => {
        this.errorMessage.set(this.translationService.translate('admin.classManagement.loadSuspensionsError'));
        this.isSuspensionsLoading.set(false);
      }
    });
  }

  onSuspensionFilterChange(event: Event): void {
    const val = (event.target as HTMLSelectElement).value as SuspensionStatus | 'ALL';
    this.suspensionStatusFilter.set(val);
    this.loadSuspensions();
  }

  openResumeModal(s: StudentSuspension): void {
    this.selectedSuspensionToResume.set(s);
    this.selectedTargetClassId.set(null);
    this.resumeNote.set('');
    this.suggestedClasses.set([]);
    this.isResumeModalOpen.set(true);
    this.isSuggestionsLoading.set(true);

    this.classService.getSuggestedClassesForResume(s.id).subscribe({
      next: res => {
        if (res.code === 1000 && res.data) {
          this.suggestedClasses.set(res.data);
          if (res.data.length > 0) {
            this.selectedTargetClassId.set(res.data[0].classId);
          }
        }
        this.isSuggestionsLoading.set(false);
      },
      error: () => {
        this.isSuggestionsLoading.set(false);
      }
    });
  }

  closeResumeModal(): void {
    this.selectedSuspensionToResume.set(null);
    this.selectedTargetClassId.set(null);
    this.suggestedClasses.set([]);
    this.isResumeModalOpen.set(false);
  }

  confirmResumeStudy(): void {
    const s = this.selectedSuspensionToResume();
    const targetClassId = this.selectedTargetClassId();
    if (!s || !targetClassId) {
      alert(this.translationService.translate('admin.classManagement.resumeTargetRequired'));
      return;
    }

    this.isResuming.set(true);
    this.classService.resumeStudy(s.id, {targetClassId, note: this.resumeNote()}).subscribe({
      next: () => {
        this.isResuming.set(false);
        this.closeResumeModal();
        this.successMessage.set(this.translationService.translate('admin.classManagement.resumeSuccess', {student: s.studentName}));
        this.loadSuspensions();
        this.loadClasses();
        this.loadStats();
      },
      error: err => {
        this.isResuming.set(false);
        this.errorMessage.set(err.error?.message || this.translationService.translate('admin.classManagement.resumeError'));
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
