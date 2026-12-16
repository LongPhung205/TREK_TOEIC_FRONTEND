import { canReserveClass, isRegistrationClosed } from '../../../core/utils/registration-window';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CourseService } from '../../../core/services/course.service';
import { CourseClass, CourseDetail } from '../../../core/models/course.model';
import { UserStateService } from '../../../core/services/user-state.service';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { TranslationService } from '../../../core/services/translation.service';
import { HeaderComponent } from '../../../shared/components/header/header.component';
import { FooterComponent } from '../../../shared/components/footer/footer.component';

interface SyllabusStage {
  week: string;
  title: string;
  content: string;
}

@Component({
  selector: 'app-course-detail',
  standalone: true,
  imports: [CommonModule, RouterLink, TranslatePipe, HeaderComponent, FooterComponent],
  templateUrl: './course-detail.component.html',
  styleUrl: './course-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CourseDetailComponent implements OnInit {
  readonly isRegistrationClosed = isRegistrationClosed;
  readonly canReserveClass = canReserveClass;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly courseService = inject(CourseService);
  readonly translationService = inject(TranslationService);
  readonly userState = inject(UserStateService);

  readonly course = signal<CourseDetail | null>(null);
  readonly syllabusStages = computed<SyllabusStage[]>(() => {
    const syllabus = this.course()?.syllabus?.trim();
    if (!syllabus) return [];

    try {
      const parsed: unknown = JSON.parse(syllabus);
      if (!parsed || typeof parsed !== 'object' || !('stages' in parsed)) return [];

      const stages = (parsed as { stages?: unknown }).stages;
      if (!Array.isArray(stages)) return [];

      return stages.filter((stage): stage is SyllabusStage =>
        !!stage && typeof stage === 'object' &&
        typeof (stage as SyllabusStage).week === 'string' &&
        typeof (stage as SyllabusStage).title === 'string' &&
        typeof (stage as SyllabusStage).content === 'string'
      );
    } catch {
      return [];
    }
  });
  readonly classesOpenForEnrollment = computed(() =>
    (this.course()?.classes ?? []).filter(courseClass => this.canReserveClass(courseClass))
  );
  readonly isLoading = signal<boolean>(true);
  readonly errorMsg = signal<string | null>(null);
  readonly showClassSelectModal = signal<boolean>(false);
  readonly courseTeachers = computed(() => {
    const teachers = new Map<string, { key: string; name: string; avatarUrl?: string; bio?: string; classes: CourseClass[] }>();

    for (const courseClass of this.course()?.classes ?? []) {
      const name = courseClass.teacherName?.trim();
      if (!name) continue;

      const key = courseClass.teacherId != null
        ? `teacher-${courseClass.teacherId}`
        : `teacher-${name.toLocaleLowerCase()}`;
      const teacher = teachers.get(key) ?? {
        key,
        name,
        avatarUrl: courseClass.teacherAvatarUrl,
        bio: courseClass.teacherBio?.trim() || undefined,
        classes: []
      };

      if (!teacher.avatarUrl && courseClass.teacherAvatarUrl) {
        teacher.avatarUrl = courseClass.teacherAvatarUrl;
      }
      if (!teacher.bio && courseClass.teacherBio?.trim()) {
        teacher.bio = courseClass.teacherBio.trim();
      }
      if (!teacher.classes.some(item => item.id === courseClass.id)) {
        teacher.classes.push(courseClass);
      }
      teachers.set(key, teacher);
    }

    return [...teachers.values()];
  });

  // Active tab in syllabus: 'overview' | 'listening' | 'reading'
  readonly activeSyllabusTab = signal<'overview' | 'listening' | 'reading'>('overview');

  ngOnInit(): void {
    const idParam = this.route.snapshot.paramMap.get('id');
    if (this.route.snapshot.queryParamMap.get('openSelect') === 'true') {
      this.showClassSelectModal.set(true);
    }
    if (idParam) {
      const courseId = Number(idParam);
      this.loadCourse(courseId);
    } else {
      this.errorMsg.set(this.translationService.translate('course.courseNotFound'));
      this.isLoading.set(false);
    }
  }

  loadCourse(courseId: number): void {
    this.isLoading.set(true);
    this.courseService.getCourseDetail(courseId).subscribe({
      next: res => {
        this.isLoading.set(false);
        if (res.data) {
          this.course.set(res.data);
          if (this.route.snapshot.queryParamMap.get('openSelect') === 'true') {
            this.showClassSelectModal.set(true);
          } else if (this.route.snapshot.fragment === 'available-classes') {
            this.scrollToClasses();
          }
        } else {
          this.errorMsg.set(this.translationService.translate('course.courseNotFound'));
        }
      },
      error: err => {
        this.isLoading.set(false);
        this.errorMsg.set(this.translationService.translate('course.courseLoadError'));
        console.error(err);
      }
    });
  }

  openClassSelectModal(): void {
    this.showClassSelectModal.set(true);
  }

  closeClassSelectModal(): void {
    this.showClassSelectModal.set(false);
  }

  scrollToClasses(event?: Event): void {
    if (event) event.preventDefault();
    this.showClassSelectModal.set(false);
    setTimeout(() => {
      const el = document.getElementById('available-classes');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        el.classList.add('highlight-section');
        setTimeout(() => el.classList.remove('highlight-section'), 2500);
      }
    }, 100);
  }

  setSyllabusTab(tab: 'overview' | 'listening' | 'reading'): void {
    this.activeSyllabusTab.set(tab);
  }

  onSelectClass(cls: CourseClass): void {
    if (canReserveClass(cls)) {
      if (!this.userState.isAuthenticated()) {
        this.router.navigate(['/auth/login'], {
          queryParams: { redirectUrl: `/courses/enroll/${cls.id}` }
        });
        return;
      }
      this.router.navigate(['/courses/enroll', cls.id]);
    }
  }

  getCourseName(): string {
    const c = this.course();
    if (!c) return '';
    return (this.translationService.currentLang() === 'en' && c.courseNameEn)
      ? c.courseNameEn
      : c.courseName;
  }

  getCategoryName(): string {
    const c = this.course();
    if (!c) return '';
    return (this.translationService.currentLang() === 'en' && c.categoryNameEn)
      ? c.categoryNameEn
      : (c.categoryName || '');
  }

  getClassName(item: CourseClass): string {
    return (this.translationService.currentLang() === 'en' && item.classNameEn)
      ? item.classNameEn
      : item.className;
  }

  getTeacherInitials(name: string): string {
    return name
      .trim()
      .split(/\s+/)
      .slice(-2)
      .map(part => part.charAt(0))
      .join('')
      .toUpperCase();
  }

  formatCurrency(value?: number): string {
    return this.translationService.formatCurrency(value);
  }

  formatDate(dateStr?: string): string {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    const locale = this.translationService.currentLang() === 'en' ? 'en-US' : 'vi-VN';
    return date.toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric' });
  }
}

