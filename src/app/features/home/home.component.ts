import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  inject,
  signal
} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {Router, RouterLink} from '@angular/router';
import {HeaderComponent} from '../../shared/components/header/header.component';
import {FooterComponent} from '../../shared/components/footer/footer.component';
import {UserStateService} from '../../core/services/user-state.service';
import {CourseService} from '../../core/services/course.service';
import {ExamAttemptService} from '../../core/services/exam-attempt.service';
import {CourseSummary} from '../../core/models/course.model';
import {TestSeries} from '../../core/models/exam.model';
import {resolveMediaUrl} from '../../core/utils/media-url.util';

import {TranslatePipe} from '../../core/pipes/translate.pipe';
import {TranslationService} from '../../core/services/translation.service';
import {ConsultationRequestService} from '../../core/services/consultation-request.service';

export interface HeroSlide {
  id: number;
  title: string;
  subtitle: string;
  badge: string;
  image: string;
  link: string;
}

export interface ConsultationForm {
  fullName: string;
  phone: string;
  socialLink: string;
  school: string;
  purpose: string;
  currentLevel: string;
  targetScore: string;
  trackType: string;
  contactTime: string;
}

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, HeaderComponent, FooterComponent, TranslatePipe],
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HomeComponent implements OnInit, OnDestroy {
  readonly userState = inject(UserStateService);
  readonly translationService = inject(TranslationService);
  private readonly consultationService = inject(ConsultationRequestService);
  private readonly courseService = inject(CourseService);
  private readonly examAttemptService = inject(ExamAttemptService);
  private readonly router = inject(Router);

  // Hero Carousel State
  readonly currentSlide = signal<number>(0);
  private autoplayInterval: ReturnType<typeof setInterval> | null = null;

  readonly heroSlides: HeroSlide[] = [
    {
      id: 1,
      title: 'TREK TOEIC Master',
      subtitle: '',
      badge: '',
      image: '/images/banners/banner1.webp',
      link: '/exam'
    },
    {
      id: 2,
      title: 'TREK TOEIC Master 990',
      subtitle: '',
      badge: '',
      image: '/images/banners/banner2.webp',
      link: '/courses'
    },
    {
      id: 3,
      title: 'TREK TOEIC Your Gateway to Fluency and Success',
      subtitle: '',
      badge: '',
      image: '/images/banners/banner3.webp',
      link: '/exam'
    }
  ];

  // Dynamic Course Data
  readonly courses = signal<CourseSummary[]>([]);
  readonly isLoadingCourses = signal<boolean>(true);

  // Fallback courses if database has fewer items
  readonly fallbackCourses = [
    {
      id: 1,
      courseCode: 'TOEIC-450',
      courseName: 'Khóa TREK TOEIC Nền Tảng 450+ (Cấp tốc 45 ngày)',
      targetScore: 450,
      durationWeeks: 6,
      totalSessions: 48,
      originalFee: 1200000,
      discountedFee: 699000,
      bannerUrl: '/images/minio/courses/course-foundation-450.webp',
      desc: 'Xây dựng ngữ pháp căn bản, quy tắc nghe Part 1 tranh ảnh và mẹo loại trừ Part 2 hỏi đáp nhanh.'
    },
    {
      id: 2,
      courseCode: 'TOEIC-650',
      courseName: 'Bứt Phá TREK TOEIC 650+ Thực Chiến Toàn Diện',
      targetScore: 650,
      durationWeeks: 8,
      totalSessions: 65,
      originalFee: 1600000,
      discountedFee: 899000,
      bannerUrl: '/images/minio/courses/course-breakthrough-650.webp',
      desc: 'Kỹ thuật Skimming & Scanning bài đọc Part 7, bẫy đồng âm Part 3-4 và 1.200 từ vựng doanh nghiệp.'
    },
    {
      id: 3,
      courseCode: 'TOEIC-800',
      courseName: 'Luyện Bộ Đề ETS & Hacker TOEIC Mới Nhất 800+ Master',
      targetScore: 800,
      durationWeeks: 10,
      totalSessions: 80,
      originalFee: 2100000,
      discountedFee: 1190000,
      bannerUrl: '/images/minio/courses/course-master-800.webp',
      desc: 'Chuyên sâu giải 30 đề thi chuẩn IIG, giải mã 100% câu hỏi phân loại điểm 850-990 cùng giảng viên cao cấp.'
    },
    {
      id: 4,
      courseCode: 'TOEIC-SPEED',
      courseName: 'Khóa Luyện Giải Đề Cấp Tốc 30 Ngày',
      targetScore: 750,
      durationWeeks: 4,
      totalSessions: 30,
      originalFee: 1500000,
      discountedFee: 790000,
      bannerUrl: '/images/minio/courses/course-speed-30days.webp',
      desc: 'Chiến thuật làm bài nhanh 200 câu trong 120 phút, phân bổ thời gian tối ưu cho từng phần thi.'
    },
    {
      id: 5,
      courseCode: 'TOEIC-990',
      courseName: 'Khóa Bậc Thầy TOEIC Chinh Phục 900+',
      targetScore: 900,
      durationWeeks: 12,
      totalSessions: 90,
      originalFee: 2500000,
      discountedFee: 1390000,
      bannerUrl: '/images/minio/courses/course-master-900.webp',
      desc: 'Chinh phục điểm số tuyệt đối với bộ đề khó nhất, tinh chỉnh phản xạ nghe tốc độ 1.2x và phân tích ngữ pháp nâng cao.'
    }
  ];

  // Dynamic Test Series Data (Hiển thị các bộ đề thi có sẵn)
  readonly examSeries = signal<TestSeries[]>([]);
  readonly isLoadingSeries = signal<boolean>(true);

  // Fallback series if database has fewer items
  readonly fallbackSeries: TestSeries[] = [
    {
      id: 1,
      seriesCode: 'HACKER_3',
      seriesName: 'Hacker 3',
      category: 'HACKER',
      description: 'Bộ đề thi Hackers TOEIC nâng cao tập 3 với các bẫy khó và độ khó tương đương 98% đề thi thật tại IIG.',
      targetYear: 2024,
      totalTests: 10,
      publishedTests: 10,
      totalQuestions: 2000,
      imageUrl: '/images/minio/courses/course-master-800.webp'
    },
    {
      id: 2,
      seriesCode: 'ETS_2024',
      seriesName: 'ETS 2024',
      category: 'ETS',
      description: 'Bộ đề chuẩn ETS mới nhất năm 2024, chuẩn format 200 câu với giọng đọc bản ngữ chuẩn phòng thi.',
      targetYear: 2024,
      totalTests: 10,
      publishedTests: 10,
      totalQuestions: 2000,
      imageUrl: '/images/minio/series/series-ets-2024.webp'
    },
    {
      id: 3,
      seriesCode: 'ETS_2023',
      seriesName: 'ETS 2023',
      category: 'ETS',
      description: 'Bộ đề kinh điển ETS 2023 gồm 10 đề thi có đáp án chi tiết và phân loại ngữ pháp Part 5-7.',
      targetYear: 2023,
      totalTests: 10,
      publishedTests: 10,
      totalQuestions: 2000,
      imageUrl: '/images/minio/courses/course-breakthrough-650.webp'
    },
    {
      id: 4,
      seriesCode: 'ETS_2022',
      seriesName: 'ETS 2022',
      category: 'ETS',
      description: 'Bộ đề thi TOEIC chuẩn ETS phát hành năm 2022 gồm 10 đề thi có độ khó sát với đề thi thật tại IIG.',
      targetYear: 2022,
      totalTests: 10,
      publishedTests: 10,
      totalQuestions: 2000,
      imageUrl: '/images/minio/series/series-ets-2024.webp'
    },
    {
      id: 5,
      seriesCode: 'HACKER_2',
      seriesName: 'Hacker 2',
      category: 'HACKER',
      description: 'Bộ đề Hackers TOEIC nâng cao tập 2 rèn luyện bẫy từ vựng Part 5 và bài đọc phức tạp Part 7.',
      targetYear: 2023,
      totalTests: 10,
      publishedTests: 10,
      totalQuestions: 2000,
      imageUrl: '/images/minio/courses/course-master-800.webp'
    }
  ];

  // Consultation Form State
  consultationForm: ConsultationForm = {
    fullName: '',
    phone: '',
    socialLink: '',
    school: '',
    purpose: 'graduate',
    currentLevel: 'basic',
    targetScore: 'aim_650',
    trackType: 'comprehensive',
    contactTime: 'anytime'
  };
  readonly isConsultationSubmitted = signal<boolean>(false);
  readonly isConsultationSubmitting = signal<boolean>(false);
  readonly consultationSubmitError = signal('');

  ngOnInit(): void {
    this.startCarouselAutoplay();
    this.loadFeaturedCourses();
    this.loadFeaturedSeries();
  }

  ngOnDestroy(): void {
    this.stopCarouselAutoplay();
  }

  // --- CAROUSEL METHODS ---
  startCarouselAutoplay(): void {
    this.stopCarouselAutoplay();
    this.autoplayInterval = setInterval(() => {
      this.nextSlide();
    }, 4000);
  }

  stopCarouselAutoplay(): void {
    if (this.autoplayInterval) {
      clearInterval(this.autoplayInterval);
      this.autoplayInterval = null;
    }
  }

  goToSlide(index: number): void {
    const total = this.heroSlides.length;
    this.currentSlide.set((index + total) % total);
  }

  nextSlide(): void {
    this.goToSlide(this.currentSlide() + 1);
  }

  prevSlide(): void {
    this.goToSlide(this.currentSlide() - 1);
  }

  // --- CAROUSEL / SLIDER SCROLL TRACK METHOD ---
  scrollTrack(element: HTMLElement, distance: number): void {
    if (!element) return;
    element.scrollBy({left: distance, behavior: 'smooth'});
  }

  // --- DATA LOADING ---
  private loadFeaturedCourses(): void {
    this.isLoadingCourses.set(true);
    this.courseService.getCourses({size: 20, sortBy: 'id', sortDir: 'DESC'}).subscribe({
      next: res => {
        if (res.data?.content && res.data.content.length > 0) {
          this.courses.set(res.data.content);
        }
        this.isLoadingCourses.set(false);
      },
      error: () => {
        this.isLoadingCourses.set(false);
      }
    });
  }

  private loadFeaturedSeries(): void {
    this.isLoadingSeries.set(true);
    this.examAttemptService.getSeriesList().subscribe({
      next: res => {
        if (res.data && res.data.length > 0) {
          this.examSeries.set(res.data);
        }
        this.isLoadingSeries.set(false);
      },
      error: () => {
        this.isLoadingSeries.set(false);
      }
    });
  }

  // --- HELPERS ---
  formatVnd(amount?: number): string {
    return this.translationService.formatCurrency(amount);
  }

  getCourseThumbnail(course: Pick<CourseSummary, 'bannerUrl'>, index: number): string {
    const imageUrl = this.resolveMinioImageUrl(course.bannerUrl);
    if (imageUrl) {
      return imageUrl;
    }
    const fallbacks = [
      '/images/minio/courses/course-foundation-450.webp',
      '/images/minio/courses/course-breakthrough-650.webp',
      '/images/minio/courses/course-master-800.webp'
    ];
    return fallbacks[index % fallbacks.length];
  }

  getSeriesThumbnail(series: TestSeries, index: number): string {
    const imageUrl = this.resolveMinioImageUrl(series.imageUrl);
    if (imageUrl) {
      return imageUrl;
    }
    const sName = (series.seriesName || series.seriesCode || '').toUpperCase();
    if (sName.includes('HACKER') || sName.includes('HACKERS')) {
      return '/images/minio/courses/course-master-800.webp';
    }
    if (sName.includes('2024') || sName.includes('2026') || sName.includes('2025')) {
      return '/images/minio/series/series-ets-2024.webp';
    }
    if (sName.includes('2023') || sName.includes('2022')) {
      return '/images/minio/courses/course-breakthrough-650.webp';
    }
    const fallbacks = [
      '/images/minio/series/series-ets-2024.webp',
      '/images/minio/courses/course-master-800.webp',
      '/images/minio/courses/course-foundation-450.webp'
    ];
    return fallbacks[index % fallbacks.length];
  }

  private resolveMinioImageUrl(url?: string | null): string | null {
    return resolveMediaUrl(url);
  }

  onSubmitConsultation(event: Event): void {
    event.preventDefault();
    if (!this.consultationForm.fullName.trim() || !this.consultationForm.phone.trim() || this.isConsultationSubmitting()) {
      return;
    }
    this.isConsultationSubmitting.set(true);
    this.consultationSubmitError.set('');
    this.consultationService.create({...this.consultationForm}).subscribe({
      next: () => {
        this.isConsultationSubmitting.set(false);
        this.isConsultationSubmitted.set(true);
      },
      error: () => {
        this.isConsultationSubmitting.set(false);
        this.consultationSubmitError.set('home.consultSection.submitError');
      }
    });
  }

  formatCurrency(value?: number): string {
    return this.translationService.formatCurrency(value);
  }

  cleanText(text?: string): string {
    if (!text) return '';
    // Normalize any Mojibake character sequences if present
    if (text.includes('Bá»™') || text.includes('Ä‘á»')) {
      return text
        .replace(/Bá»™\s*Ä‘á»[\u0080-\u009F]*/g, 'Bộ đề')
        .replace(/Bá»™\s*Ä‘á»/g, 'Bộ đề')
        .replace(/chuáº©n/g, 'chuẩn')
        .replace(/cáº­p\s*nháº­t\s*má»›i\s*nháº¥t\s*nÄƒm/g, 'cập nhật mới nhất năm')
        .replace(/cáºp\s*nháºt\s*má»›i\s*nháº¥t\s*nÄƒm/g, 'cập nhật mới nhất năm')
        .replace(/phÃ¡t\s*hÃ\u00a0nh\s*nÄƒm/g, 'phát hành năm')
        .replace(/nÃ¢ng\s*cao\s*táº­p/g, 'nâng cao tập')
        .replace(/nÃ¢ng\s*cao\s*táºp/g, 'nâng cao tập');
    }
    return text;
  }

  resetConsultation(): void {
    this.consultationForm = {
      fullName: '',
      phone: '',
      socialLink: '',
      school: '',
      purpose: 'graduate',
      currentLevel: 'basic',
      targetScore: 'aim_650',
      trackType: 'comprehensive',
      contactTime: 'anytime'
    };
    this.isConsultationSubmitted.set(false);
    this.consultationSubmitError.set('');
  }
}
