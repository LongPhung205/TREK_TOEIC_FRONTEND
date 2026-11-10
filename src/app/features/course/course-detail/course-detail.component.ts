import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CourseService } from '../../../core/services/course.service';
import { CourseClass, CourseDetail } from '../../../core/models/course.model';
import { UserStateService } from '../../../core/services/user-state.service';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { TranslationService } from '../../../core/services/translation.service';
import { LanguageSwitcherComponent } from '../../../shared/components/language-switcher/language-switcher.component';
import { HeaderComponent } from '../../../shared/components/header/header.component';
import { FooterComponent } from '../../../shared/components/footer/footer.component';

@Component({
  selector: 'app-course-detail',
  standalone: true,
  imports: [CommonModule, RouterLink, TranslatePipe, HeaderComponent, FooterComponent],
  templateUrl: './course-detail.component.html',
  styleUrl: './course-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CourseDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly courseService = inject(CourseService);
  readonly translationService = inject(TranslationService);
  readonly userState = inject(UserStateService);

  readonly course = signal<CourseDetail | null>(null);
  readonly isLoading = signal<boolean>(true);
  readonly errorMsg = signal<string | null>(null);
  readonly showClassSelectModal = signal<boolean>(false);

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
    if (cls.status === 'OPEN' && cls.remainingSeats > 0) {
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

  formatCurrency(value?: number): string {
    if (value == null) return '0 đ';
    const locale = this.translationService.currentLang() === 'en' ? 'en-US' : 'vi-VN';
    return new Intl.NumberFormat(locale, { style: 'currency', currency: 'VND' }).format(value);
  }

  formatDate(dateStr?: string): string {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    const locale = this.translationService.currentLang() === 'en' ? 'en-US' : 'vi-VN';
    return date.toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric' });
  }
}

