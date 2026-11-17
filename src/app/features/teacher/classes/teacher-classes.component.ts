import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TeacherService } from '../../../core/services/teacher.service';
import { ClassManagementService } from '../../../core/services/class-management.service';
import { UserStateService } from '../../../core/services/user-state.service';
import { TeacherClassSummary } from '../../../core/models/teacher.model';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';

@Component({
  selector: 'app-teacher-classes',
  standalone: true,
  imports: [CommonModule, RouterLink, TranslatePipe],
  templateUrl: './teacher-classes.component.html',
  styleUrl: './teacher-classes.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TeacherClassesComponent implements OnInit {
  private readonly teacherService = inject(TeacherService);
  private readonly classService = inject(ClassManagementService);
  private readonly userState = inject(UserStateService);

  readonly isAdmin = computed(() => this.userState.currentUser()?.role === 'ADMIN');
  readonly classes = signal<TeacherClassSummary[]>([]);
  readonly isLoading = signal<boolean>(true);

  // Filters
  readonly searchQuery = signal<string>('');
  readonly selectedStatus = signal<string>('ALL');
  readonly selectedFormat = signal<string>('ALL');

  // KPI Metrics
  readonly totalClassesCount = computed(() => this.classes().length);
  readonly inProgressClassesCount = computed(() =>
    this.classes().filter(c => c.status === 'IN_PROGRESS').length
  );
  readonly onlineClassesCount = computed(() =>
    this.classes().filter(c => c.learningFormat === 'ONLINE').length
  );
  readonly totalStudentsCount = computed(() =>
    this.classes().reduce((sum, c) => sum + (c.currentStudents || 0), 0)
  );

  // Filtered List
  readonly filteredClasses = computed(() => {
    let list = this.classes();
    const query = this.searchQuery().trim().toLowerCase();
    const status = this.selectedStatus();
    const format = this.selectedFormat();

    if (query) {
      list = list.filter(c =>
        (c.className && c.className.toLowerCase().includes(query)) ||
        (c.classCode && c.classCode.toLowerCase().includes(query)) ||
        (c.teacherName && c.teacherName.toLowerCase().includes(query)) ||
        (c.classroomName && c.classroomName.toLowerCase().includes(query))
      );
    }

    if (status !== 'ALL') {
      list = list.filter(c => c.status === status);
    }

    if (format !== 'ALL') {
      list = list.filter(c => c.learningFormat === format);
    }

    return list;
  });

  ngOnInit(): void {
    if (this.isAdmin()) {
      this.classService.getClasses({}, 0, 100).subscribe({
        next: (res) => {
          if (res.code === 1000 && res.data?.content) {
            const mapped: TeacherClassSummary[] = res.data.content.map(c => {
              const total = c.totalSessions || 24;
              const completed = c.completedSessions || 0;
              const progress = total > 0 ? Math.round((completed / total) * 100) : 0;
              const capacity = c.maxStudents > 0 ? Math.round((c.currentStudents / c.maxStudents) * 100) : 0;
              return {
                classId: c.id,
                classCode: c.classCode,
                className: c.className,
                courseTitle: c.courseName,
                targetScore: 650,
                learningFormat: c.learningFormat,
                classroomName: c.roomOrLink,
                roomOrLink: c.roomOrLink,
                bannerUrl: c.bannerUrl,
                teacherId: c.teacherId,
                teacherName: c.teacherName,
                currentStudents: c.currentStudents,
                maxStudents: c.maxStudents,
                capacityRatePercent: c.occupancyRate || capacity,
                completedSessions: completed,
                totalSessions: total,
                progressPercent: progress,
                startDate: c.startDate,
                endDate: c.endDate,
                status: c.status,
                scheduleText: c.scheduleText
              };
            });
            this.classes.set(mapped);
            this.isLoading.set(false);
          } else {
            this.loadTeacherClasses();
          }
        },
        error: () => this.loadTeacherClasses()
      });
    } else {
      this.loadTeacherClasses();
    }
  }

  private loadTeacherClasses(): void {
    this.teacherService.getTeacherClasses().subscribe({
      next: (res) => {
        this.classes.set(res.data || []);
        this.isLoading.set(false);
      },
      error: () => this.isLoading.set(false)
    });
  }

  onSearchInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.searchQuery.set(input.value);
  }

  clearSearch(): void {
    this.searchQuery.set('');
  }

  setStatusFilter(status: string): void {
    this.selectedStatus.set(status);
  }

  setFormatFilter(format: string): void {
    this.selectedFormat.set(format);
  }

  resetFilters(): void {
    this.searchQuery.set('');
    this.selectedStatus.set('ALL');
    this.selectedFormat.set('ALL');
  }

  getStatusClass(status: string): string {
    switch (status) {
      case 'IN_PROGRESS':
        return 'in-progress';
      case 'OPEN':
        return 'open';
      case 'CLOSED':
      default:
        return 'closed';
    }
  }

  getStatusLabel(status: string): string {
    switch (status) {
      case 'IN_PROGRESS':
        return 'Đang dạy';
      case 'OPEN':
        return 'Sắp mở';
      case 'CLOSED':
        return 'Đã đóng';
      case 'FULL':
        return 'Đã đủ sĩ số';
      default:
        return status;
    }
  }

  getRosterLink(classId: number): any[] {
    return this.isAdmin()
      ? ['/admin/classes', classId, 'roster']
      : ['/teacher/classes', classId, 'roster'];
  }

  getCurriculumLink(classId: number): any[] {
    return this.isAdmin()
      ? ['/admin/classes', classId, 'curriculum']
      : ['/teacher/classes', classId, 'curriculum'];
  }

  getHomeworkLink(classId: number): any[] {
    return this.isAdmin()
      ? ['/admin/classes', classId, 'homework']
      : ['/teacher/classes', classId, 'homework'];
  }
}
