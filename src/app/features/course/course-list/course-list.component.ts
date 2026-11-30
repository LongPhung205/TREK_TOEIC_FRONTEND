import { isRegistrationClosed } from '../../../core/utils/registration-window';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CourseService } from '../../../core/services/course.service';
import { CourseCategory, CourseClass, CourseFilter, CourseSummary, LearningFormat } from '../../../core/models/course.model';
import { UserStateService } from '../../../core/services/user-state.service';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { TranslationService } from '../../../core/services/translation.service';
import { HeaderComponent } from '../../../shared/components/header/header.component';
import { FooterComponent } from '../../../shared/components/footer/footer.component';

@Component({
  selector: 'app-course-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, TranslatePipe, HeaderComponent, FooterComponent],
  templateUrl: './course-list.component.html',
  styleUrl: './course-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CourseListComponent implements OnInit {
  readonly isRegistrationClosed = isRegistrationClosed;
  private readonly courseService = inject(CourseService);
  readonly translationService = inject(TranslationService);
  readonly userState = inject(UserStateService);
  private readonly router = inject(Router);

  readonly courses = signal<CourseSummary[]>([]);
  readonly categories = signal<CourseCategory[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly totalElements = signal<number>(0);
  readonly totalPages = signal<number>(0);

  // Filters
  readonly keyword = signal<string>('');
  readonly selectedTargetScore = signal<number | undefined>(undefined);
  readonly selectedFormat = signal<LearningFormat | undefined>(undefined);
  readonly selectedCategoryId = signal<number | undefined>(undefined);
  readonly currentPage = signal<number>(0);
  readonly pageSize = signal<number>(6);
  readonly scrollIndexMap = signal<Record<number, number>>({});

  readonly targetScoreOptions: { key: string; label: string; labelKey?: string; value: number | undefined; descriptionKey?: string }[] = [
    { key: 'course.allTargets', label: 'Tất cả mục tiêu', value: undefined },
    { key: '', label: 'TOEIC 450+', value: 450, descriptionKey: 'course.target450Description' },
    { key: '', label: 'TOEIC 650+', value: 650, descriptionKey: 'course.target650Description' },
    { key: '', label: 'TOEIC 800+', value: 800, descriptionKey: 'course.target800Description' },
    { key: '', label: '', labelKey: 'course.target990', value: 990, descriptionKey: 'course.target990Description' }
  ];

  readonly formatOptions: { key: string; label: string; value: LearningFormat | undefined }[] = [
    { key: 'course.allFormats', label: 'Tất cả hình thức', value: undefined },
    { key: 'course.formatOnline', label: 'Học Online', value: 'ONLINE' },
    { key: 'course.formatOffline', label: 'Học Offline', value: 'OFFLINE' }
  ];

  ngOnInit(): void {
    this.loadCategories();
    this.loadCourses();
  }

  loadCategories(): void {
    this.courseService.getCategories().subscribe({
      next: res => {
        if (res.data) {
          this.categories.set(res.data);
        }
      },
      error: err => console.error('Failed to load categories', err)
    });
  }

  loadCourses(): void {
    this.isLoading.set(true);
    const filter: CourseFilter = {
      keyword: this.keyword() || undefined,
      targetScore: this.selectedTargetScore(),
      learningFormat: this.selectedFormat(),
      categoryId: this.selectedCategoryId(),
      page: this.currentPage(),
      size: this.pageSize(),
      sortBy: 'createdAt',
      sortDir: 'DESC'
    };

    this.courseService.getCourses(filter).subscribe({
      next: res => {
        this.isLoading.set(false);
        if (res.data) {
          this.courses.set(res.data.content);
          this.totalElements.set(res.data.totalElements);
          this.totalPages.set(res.data.totalPages);
        }
      },
      error: err => {
        this.isLoading.set(false);
        console.error('Failed to load courses', err);
      }
    });
  }

  onSearch(): void {
    this.currentPage.set(0);
    this.loadCourses();
  }

  setTargetScore(score?: number): void {
    this.selectedTargetScore.set(score);
    this.currentPage.set(0);
    this.loadCourses();
  }

  setFormat(format?: LearningFormat): void {
    this.selectedFormat.set(format);
    this.currentPage.set(0);
    this.loadCourses();
  }

  setCategory(categoryId?: number): void {
    this.selectedCategoryId.set(categoryId);
    this.currentPage.set(0);
    this.loadCourses();
  }

  resetFilters(): void {
    this.keyword.set('');
    this.selectedTargetScore.set(undefined);
    this.selectedFormat.set(undefined);
    this.selectedCategoryId.set(undefined);
    this.currentPage.set(0);
    this.loadCourses();
  }

  goToPage(page: number): void {
    if (page >= 0 && page < this.totalPages()) {
      this.currentPage.set(page);
      this.loadCourses();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  getCourseName(course: CourseSummary): string {
    return (this.translationService.currentLang() === 'en' && course.courseNameEn)
      ? course.courseNameEn
      : course.courseName;
  }

  getCategoryName(categoryName?: string, categoryNameEn?: string): string {
    return (this.translationService.currentLang() === 'en' && categoryNameEn)
      ? categoryNameEn
      : (categoryName || '');
  }

  formatCurrency(value?: number): string {
    if (value == null) return '0 đ';
    const locale = this.translationService.currentLang() === 'en' ? 'en-US' : 'vi-VN';
    return new Intl.NumberFormat(locale, { style: 'currency', currency: 'VND' }).format(value);
  }

  scrollRow(courseId: number, direction: 'left' | 'right'): void {
    const el = document.getElementById(`row-track-${courseId}`);
    if (!el) return;
    const scrollAmount = 300;
    el.scrollBy({
      left: direction === 'left' ? -scrollAmount : scrollAmount,
      behavior: 'smooth'
    });
  }

  onRowScroll(courseId: number, event: Event): void {
    const el = event.target as HTMLElement;
    if (!el) return;
    const cardWidth = 300;
    const index = Math.round(el.scrollLeft / cardWidth);
    this.scrollIndexMap.update(map => ({
      ...map,
      [courseId]: index
    }));
  }

  scrollToDot(courseId: number, dotIndex: number): void {
    const el = document.getElementById(`row-track-${courseId}`);
    if (!el) return;
    const cardWidth = 300;
    el.scrollTo({
      left: dotIndex * cardWidth,
      behavior: 'smooth'
    });
    this.scrollIndexMap.update(map => ({
      ...map,
      [courseId]: dotIndex
    }));
  }

  getDotList(classesCount: number): number[] {
    const totalItems = classesCount + 1;
    const maxDots = Math.min(6, totalItems);
    return Array.from({ length: maxDots }, (_, i) => i);
  }

  getClassBanner(course: CourseSummary, cls: CourseClass): string {
    return cls.bannerUrl || course.bannerUrl || '';
  }

  getClassName(cls: CourseClass): string {
    return (this.translationService.currentLang() === 'en' && cls.classNameEn)
      ? cls.classNameEn
      : cls.className;
  }

  formatDate(dateStr?: string): string {
    if (!dateStr) return '';
    try {
      const parts = dateStr.split('-');
      if (parts.length === 3) {
        return `${parts[2]}/${parts[1]}/${parts[0]}`;
      }
      return dateStr;
    } catch {
      return dateStr;
    }
  }

  getSeatFillPercentage(cls: CourseClass): number {
    const max = cls.maxStudents || 1;
    const cur = cls.currentStudents || 0;
    return Math.min(100, Math.max(0, Math.round((cur / max) * 100)));
  }
}

