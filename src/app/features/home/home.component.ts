import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  inject,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HeaderComponent } from '../../shared/components/header/header.component';
import { FooterComponent } from '../../shared/components/footer/footer.component';
import { UserStateService } from '../../core/services/user-state.service';
import { CourseService } from '../../core/services/course.service';
import { ExamAttemptService } from '../../core/services/exam-attempt.service';
import { CourseSummary } from '../../core/models/course.model';
import { TestSeries } from '../../core/models/exam.model';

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
  imports: [CommonModule, FormsModule, RouterLink, HeaderComponent, FooterComponent],
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HomeComponent implements OnInit, OnDestroy {
  readonly userState = inject(UserStateService);
  private readonly courseService = inject(CourseService);
  private readonly examAttemptService = inject(ExamAttemptService);
  private readonly router = inject(Router);

  // Hero Carousel State
  readonly currentSlide = signal<number>(0);
  private autoplayInterval: ReturnType<typeof setInterval> | null = null;

  readonly heroSlides: HeroSlide[] = [
    {
      id: 1,
      title: 'Chinh Phục 990 TOEIC Vững Vàng Tương Lai',
      subtitle: 'Hệ sinh thái luyện thi TOEIC thích ứng AI số 1 Việt Nam - Bứt phá 150-300+ điểm sau 30 ngày',
      badge: 'Phương Pháp Đột Phá 2025',
      image: 'https://lh3.googleusercontent.com/aida/ALJJyrB0v7MDCJIJkiTUGQsF2fBMVANQ0qW_BPEEcPbH7ssuZEm-V7WITAR8HaGVnbCX4QGSWuv1Law9gQrQQEg6YbVUF-Hbdjm5ZZD5hg5kNhyfczguk6U0iUMqq6xzWe6by20v0VuAYqhzUJQx629XZ2SExcz-VjU3eMe5o2PolCIyhUCbTgXwlx-wbB1WD6AefTYSUQFUmVlaUdExX8HIdd5f3yB2z_n71684X6wY7sgV',
      link: '/courses'
    },
    {
      id: 2,
      title: 'Lộ Trình Cá Nhân Hóa AI - Tăng Tốc 60%',
      subtitle: 'Tự động phát hiện lỗ hổng từ vựng, mẹo bẫy Part 3-4 và cấu trúc ngữ pháp Part 5-7',
      badge: 'Công Nghệ Adaptive AI',
      image: 'https://lh3.googleusercontent.com/aida/ALJJyrBD2YWkLz_25n29KIW6wL6IU5keEjHNGBQ-AYxleqgtFGLTabqGBWg5r8HLZPqAmBcS2HsocNl8chol4SrnbfwvKHkyANYC9MXsn92VaRFZX-VkC0ROIWsjOuqqY4iE-xhyXVhTF7FBglaF_CnB25nqvG46DaJEUDJGU1lp96DH3llizEiHpWGvh0nlur66_lMrOxaXRNmXkzhqiLKgE9x88ZdVHzI123bOLA5A2RY',
      link: '/exam'
    },
    {
      id: 3,
      title: 'Phòng Thi Thử Trực Tuyến Mô Phỏng 100% Đề ETS',
      subtitle: 'Kho ngân hàng đề thi chuẩn ETS cập nhật liên tục 2024-2025 kèm giải thích đáp án siêu chi tiết',
      badge: 'ETS Official Standard',
      image: 'https://lh3.googleusercontent.com/aida-public/AB6AXuDIsQfFFBXPlIK1bxvBYb6IyXI7s2BsNFZ_eg2FzuDFWwlnRmZZfTTP1GQ-w-Rgjpju5XWH-V35-zy1GZVtb8Qx_NPGf71r5sPL9dDc6utyLCDpVVY5noyicGv386tHNF6jtA6-Gw7FS1Ut6tDqqIcNd-V6SB88wKxl_PFERRRC5A6HRyDX-JoBMUcUrMP_xsfpny4rJDxBSl-hgKymJ1rn5diIklJ4ddEWyXsqsLdLdCndeH2bnDbF',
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
      bannerUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuBe6R9UzuYjg9-oOzh5HoqtXSH1h5wsL7UG5VwiGTcKw-o3eaj_055bWlUrg5iCF11a1bKGdsFPuDBSV-6SjQkrtaA4rnrmGYl7FKrOuW7Jw1V9gGwyNby6zxoAgDNwkF_OfQwy5pkrbF2PXRWbPJKXUpXoCmA87Irpw45InSeYJDU745bUxRY5Ka73QzrzmwvoRE-deubxzr5kagLNRwtn2XC97QQGMN9NpS4Qug8',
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
      bannerUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuDbv7u_AJCwAe3B1fbJbcKEfUO2PBWDb7TMAhntu0gdYVmIQfK_fgdrbchGykLmeQ2fqvFFY09oEmYb-Lq-QsZnpZdHUb7-vR-oM2lcEsxY5ns_IiFg56PqauIgtAYItHeTONOrx0smGJO5OIuetsU48gDQgYnZX5sniURDReHzZbfFR6svB2VAOFJJVSXAwwkylKYAXAn6OKv1ngBKoqx7I_HhjdpsTclG-_z4MBA',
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
      bannerUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuAYa28Sd9cIFJR3cAyROughDG5gwQtaeDaE0VELec9lK1cjD6Fhw0_TI6NnElgehRKPuOtMY8hY1oqoxNlA1LTPFM3L7SXFx8pDTr1Q11w59TlDYfUTt8roBGjSTlpQy20aH0QFATboIFa2BzSbdX0LB4ZsL6Novih1v1N4_7cvbnQtmUQd-9RXOYk30Oc4mBhpN9Rk9jX92rcxpqM4WnFqTNMSnRKRYG8IubKWk7g',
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
      bannerUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuDCfj0hJHZwY5r7W6CFOD5XauzYirUHqm35Ma6wM4ksGZwvuKXJK27xKJXaGKb6n2CirmjQSr9cWIaGWFEj2zUS-wJWalh84hWQnv-ohWv09GXFMo9MLXGa_Ce4zdbUFSXtiJQwCrqGJeyyHNmiOIad4cs5Rd7J3ZjguNdg3m8ygiJDAVIQYK7t-tVxMUvfHmhFJVzQFJ8hSGrbZir-bq3hVaB2ef8xg9iS4jhIQjk',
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
      bannerUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuD6DMuOJZMJSyA0OeI_khSbqJrHG67jxvOH_5oL4qsvYSNDuDA3NnzHjLX_Ji-8nOIqM_9dwyPTn7x4JVvEJ_tM2gk61wicAe-DUWHyuWXL4HLi9ZiAUxDMSOHRJ5ST_VWInUT-bIB5k9B7GyL6gn7UFPYYBKkY_yD1CCNqOFZfWE8DwfiWBpCAClbFFDmZHzg3-MLcldanC-AHhNwA-Q5lNC8lydDsXhdaBwtpyEA',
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
      imageUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuAYa28Sd9cIFJR3cAyROughDG5gwQtaeDaE0VELec9lK1cjD6Fhw0_TI6NnElgehRKPuOtMY8hY1oqoxNlA1LTPFM3L7SXFx8pDTr1Q11w59TlDYfUTt8roBGjSTlpQy20aH0QFATboIFa2BzSbdX0LB4ZsL6Novih1v1N4_7cvbnQtmUQd-9RXOYk30Oc4mBhpN9Rk9jX92rcxpqM4WnFqTNMSnRKRYG8IubKWk7g'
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
      imageUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuDIsQfFFBXPlIK1bxvBYb6IyXI7s2BsNFZ_eg2FzuDFWwlnRmZZfTTP1GQ-w-Rgjpju5XWH-V35-zy1GZVtb8Qx_NPGf71r5sPL9dDc6utyLCDpVVY5noyicGv386tHNF6jtA6-Gw7FS1Ut6tDqqIcNd-V6SB88wKxl_PFERRRC5A6HRyDX-JoBMUcUrMP_xsfpny4rJDxBSl-hgKymJ1rn5diIklJ4ddEWyXsqsLdLdCndeH2bnDbF'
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
      imageUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuDbv7u_AJCwAe3B1fbJbcKEfUO2PBWDb7TMAhntu0gdYVmIQfK_fgdrbchGykLmeQ2fqvFFY09oEmYb-Lq-QsZnpZdHUb7-vR-oM2lcEsxY5ns_IiFg56PqauIgtAYItHeTONOrx0smGJO5OIuetsU48gDQgYnZX5sniURDReHzZbfFR6svB2VAOFJJVSXAwwkylKYAXAn6OKv1ngBKoqx7I_HhjdpsTclG-_z4MBA'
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
      imageUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuDIsQfFFBXPlIK1bxvBYb6IyXI7s2BsNFZ_eg2FzuDFWwlnRmZZfTTP1GQ-w-Rgjpju5XWH-V35-zy1GZVtb8Qx_NPGf71r5sPL9dDc6utyLCDpVVY5noyicGv386tHNF6jtA6-Gw7FS1Ut6tDqqIcNd-V6SB88wKxl_PFERRRC5A6HRyDX-JoBMUcUrMP_xsfpny4rJDxBSl-hgKymJ1rn5diIklJ4ddEWyXsqsLdLdCndeH2bnDbF'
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
      imageUrl: 'https://lh3.googleusercontent.com/aida-public/AB6AXuAYa28Sd9cIFJR3cAyROughDG5gwQtaeDaE0VELec9lK1cjD6Fhw0_TI6NnElgehRKPuOtMY8hY1oqoxNlA1LTPFM3L7SXFx8pDTr1Q11w59TlDYfUTt8roBGjSTlpQy20aH0QFATboIFa2BzSbdX0LB4ZsL6Novih1v1N4_7cvbnQtmUQd-9RXOYk30Oc4mBhpN9Rk9jX92rcxpqM4WnFqTNMSnRKRYG8IubKWk7g'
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
    element.scrollBy({ left: distance, behavior: 'smooth' });
  }

  // --- DATA LOADING ---
  private loadFeaturedCourses(): void {
    this.isLoadingCourses.set(true);
    this.courseService.getCourses({ size: 20, sortBy: 'id', sortDir: 'DESC' }).subscribe({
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
    if (amount == null || isNaN(amount)) return 'Liên hệ';
    return amount.toLocaleString('vi-VN') + 'đ';
  }

  getCourseThumbnail(course: CourseSummary, index: number): string {
    if (course.bannerUrl && course.bannerUrl.startsWith('http')) {
      return course.bannerUrl;
    }
    const fallbacks = [
      'https://lh3.googleusercontent.com/aida-public/AB6AXuBe6R9UzuYjg9-oOzh5HoqtXSH1h5wsL7UG5VwiGTcKw-o3eaj_055bWlUrg5iCF11a1bKGdsFPuDBSV-6SjQkrtaA4rnrmGYl7FKrOuW7Jw1V9gGwyNby6zxoAgDNwkF_OfQwy5pkrbF2PXRWbPJKXUpXoCmA87Irpw45InSeYJDU745bUxRY5Ka73QzrzmwvoRE-deubxzr5kagLNRwtn2XC97QQGMN9NpS4Qug8',
      'https://lh3.googleusercontent.com/aida-public/AB6AXuDbv7u_AJCwAe3B1fbJbcKEfUO2PBWDb7TMAhntu0gdYVmIQfK_fgdrbchGykLmeQ2fqvFFY09oEmYb-Lq-QsZnpZdHUb7-vR-oM2lcEsxY5ns_IiFg56PqauIgtAYItHeTONOrx0smGJO5OIuetsU48gDQgYnZX5sniURDReHzZbfFR6svB2VAOFJJVSXAwwkylKYAXAn6OKv1ngBKoqx7I_HhjdpsTclG-_z4MBA',
      'https://lh3.googleusercontent.com/aida-public/AB6AXuAYa28Sd9cIFJR3cAyROughDG5gwQtaeDaE0VELec9lK1cjD6Fhw0_TI6NnElgehRKPuOtMY8hY1oqoxNlA1LTPFM3L7SXFx8pDTr1Q11w59TlDYfUTt8roBGjSTlpQy20aH0QFATboIFa2BzSbdX0LB4ZsL6Novih1v1N4_7cvbnQtmUQd-9RXOYk30Oc4mBhpN9Rk9jX92rcxpqM4WnFqTNMSnRKRYG8IubKWk7g'
    ];
    return fallbacks[index % fallbacks.length];
  }

  getSeriesThumbnail(series: TestSeries, index: number): string {
    if (series.imageUrl && (series.imageUrl.startsWith('http://') || series.imageUrl.startsWith('https://'))) {
      return series.imageUrl;
    }
    const sName = (series.seriesName || series.seriesCode || '').toUpperCase();
    if (sName.includes('HACKER') || sName.includes('HACKERS')) {
      return 'https://lh3.googleusercontent.com/aida-public/AB6AXuAYa28Sd9cIFJR3cAyROughDG5gwQtaeDaE0VELec9lK1cjD6Fhw0_TI6NnElgehRKPuOtMY8hY1oqoxNlA1LTPFM3L7SXFx8pDTr1Q11w59TlDYfUTt8roBGjSTlpQy20aH0QFATboIFa2BzSbdX0LB4ZsL6Novih1v1N4_7cvbnQtmUQd-9RXOYk30Oc4mBhpN9Rk9jX92rcxpqM4WnFqTNMSnRKRYG8IubKWk7g';
    }
    if (sName.includes('2024') || sName.includes('2026') || sName.includes('2025')) {
      return 'https://lh3.googleusercontent.com/aida-public/AB6AXuDIsQfFFBXPlIK1bxvBYb6IyXI7s2BsNFZ_eg2FzuDFWwlnRmZZfTTP1GQ-w-Rgjpju5XWH-V35-zy1GZVtb8Qx_NPGf71r5sPL9dDc6utyLCDpVVY5noyicGv386tHNF6jtA6-Gw7FS1Ut6tDqqIcNd-V6SB88wKxl_PFERRRC5A6HRyDX-JoBMUcUrMP_xsfpny4rJDxBSl-hgKymJ1rn5diIklJ4ddEWyXsqsLdLdCndeH2bnDbF';
    }
    if (sName.includes('2023') || sName.includes('2022')) {
      return 'https://lh3.googleusercontent.com/aida-public/AB6AXuDbv7u_AJCwAe3B1fbJbcKEfUO2PBWDb7TMAhntu0gdYVmIQfK_fgdrbchGykLmeQ2fqvFFY09oEmYb-Lq-QsZnpZdHUb7-vR-oM2lcEsxY5ns_IiFg56PqauIgtAYItHeTONOrx0smGJO5OIuetsU48gDQgYnZX5sniURDReHzZbfFR6svB2VAOFJJVSXAwwkylKYAXAn6OKv1ngBKoqx7I_HhjdpsTclG-_z4MBA';
    }
    const fallbacks = [
      'https://lh3.googleusercontent.com/aida-public/AB6AXuDIsQfFFBXPlIK1bxvBYb6IyXI7s2BsNFZ_eg2FzuDFWwlnRmZZfTTP1GQ-w-Rgjpju5XWH-V35-zy1GZVtb8Qx_NPGf71r5sPL9dDc6utyLCDpVVY5noyicGv386tHNF6jtA6-Gw7FS1Ut6tDqqIcNd-V6SB88wKxl_PFERRRC5A6HRyDX-JoBMUcUrMP_xsfpny4rJDxBSl-hgKymJ1rn5diIklJ4ddEWyXsqsLdLdCndeH2bnDbF',
      'https://lh3.googleusercontent.com/aida-public/AB6AXuAYa28Sd9cIFJR3cAyROughDG5gwQtaeDaE0VELec9lK1cjD6Fhw0_TI6NnElgehRKPuOtMY8hY1oqoxNlA1LTPFM3L7SXFx8pDTr1Q11w59TlDYfUTt8roBGjSTlpQy20aH0QFATboIFa2BzSbdX0LB4ZsL6Novih1v1N4_7cvbnQtmUQd-9RXOYk30Oc4mBhpN9Rk9jX92rcxpqM4WnFqTNMSnRKRYG8IubKWk7g',
      'https://lh3.googleusercontent.com/aida-public/AB6AXuBe6R9UzuYjg9-oOzh5HoqtXSH1h5wsL7UG5VwiGTcKw-o3eaj_055bWlUrg5iCF11a1bKGdsFPuDBSV-6SjQkrtaA4rnrmGYl7FKrOuW7Jw1V9gGwyNby6zxoAgDNwkF_OfQwy5pkrbF2PXRWbPJKXUpXoCmA87Irpw45InSeYJDU745bUxRY5Ka73QzrzmwvoRE-deubxzr5kagLNRwtn2XC97QQGMN9NpS4Qug8'
    ];
    return fallbacks[index % fallbacks.length];
  }

  onSubmitConsultation(event: Event): void {
    event.preventDefault();
    if (!this.consultationForm.fullName || !this.consultationForm.phone) {
      return;
    }
    this.isConsultationSubmitted.set(true);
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
        .replace(/phÃ¡t\s*hÃ nh\s*nÄƒm/g, 'phát hành năm')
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
  }
}
