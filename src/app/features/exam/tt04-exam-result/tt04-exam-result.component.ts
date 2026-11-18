import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ExamAttemptService } from '../../../core/services/exam-attempt.service';
import { AttemptResultResponse, PartStatDto } from '../../../core/models/exam-attempt.model';
import { TranslationService } from '../../../core/services/translation.service';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { HeaderComponent } from '../../../shared/components/header/header.component';
import { FooterComponent } from '../../../shared/components/footer/footer.component';

export interface PartEvaluation {
  tagKey: string;
  cssClass: string;
}

export interface WeaknessInsight {
  partNumber: number;
  partName: string;
  wrongCount: number;
  potentialPoints: number;
}

export interface AIDiagnosticItem {
  order: number;
  partNumber: number;
  title: string;
  tag: string;
  description: string;
  recommendation: string;
}

@Component({
  selector: 'app-tt04-exam-result',
  standalone: true,
  imports: [CommonModule, RouterModule, TranslatePipe, HeaderComponent, FooterComponent],
  templateUrl: './tt04-exam-result.component.html',
  styleUrls: ['./tt04-exam-result.component.scss']
})
export class Tt04ExamResultComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly examAttemptService = inject(ExamAttemptService);
  readonly translationService = inject(TranslationService);

  readonly attemptId = Number(this.route.snapshot.paramMap.get('attemptId'));
  readonly loading = signal<boolean>(true);
  readonly result = signal<AttemptResultResponse | null>(null);
  readonly startingPractice = signal<boolean>(false);
  readonly copiedToast = signal<boolean>(false);

  // Computed metrics
  readonly formattedSubmittedTime = computed(() => {
    const res = this.result();
    if (!res?.submittedAt) return '';
    try {
      const d = new Date(res.submittedAt);
      const hours = d.getHours().toString().padStart(2, '0');
      const mins = d.getMinutes().toString().padStart(2, '0');
      const day = d.getDate().toString().padStart(2, '0');
      const month = (d.getMonth() + 1).toString().padStart(2, '0');
      return `${hours}:${mins} • ${day}/${month}/${d.getFullYear()}`;
    } catch {
      return '';
    }
  });

  readonly timeSpentMinutes = computed(() => {
    const secs = this.result()?.timeSpentSeconds || 0;
    return Math.max(1, Math.round(secs / 60));
  });

  readonly cefrInfo = computed(() => {
    const score = this.result()?.totalScore || 0;
    if (score >= 850) {
      return { level: 'C1', key: 'exam.result.cefrC1', rank: 8 };
    }
    if (score >= 785) {
      return { level: 'B2', key: 'exam.result.cefrB2', rank: 15 };
    }
    if (score >= 550) {
      return { level: 'B1', key: 'exam.result.cefrB1', rank: 35 };
    }
    if (score >= 225) {
      return { level: 'A2', key: 'exam.result.cefrA2', rank: 65 };
    }
    return { level: 'A1', key: 'exam.result.cefrA1', rank: 85 };
  });

  readonly listeningAccuracy = computed(() => {
    const res = this.result();
    if (!res) return 0;
    const lParts = (res.partStats || []).filter(p => p.partNumber <= 4 || p.section === 'LISTENING');
    if (lParts.length > 0) {
      const correct = lParts.reduce((acc, p) => acc + p.correctCount, 0);
      const total = lParts.reduce((acc, p) => acc + p.totalQuestions, 0);
      return total > 0 ? Number(((correct / total) * 100).toFixed(1)) : 0;
    }
    return Number(((res.listeningCorrect / Math.max(1, res.totalQuestions / 2)) * 100).toFixed(1));
  });

  readonly readingAccuracy = computed(() => {
    const res = this.result();
    if (!res) return 0;
    const rParts = (res.partStats || []).filter(p => p.partNumber > 4 || p.section === 'READING');
    if (rParts.length > 0) {
      const correct = rParts.reduce((acc, p) => acc + p.correctCount, 0);
      const total = rParts.reduce((acc, p) => acc + p.totalQuestions, 0);
      return total > 0 ? Number(((correct / total) * 100).toFixed(1)) : 0;
    }
    return Number(((res.readingCorrect / Math.max(1, res.totalQuestions / 2)) * 100).toFixed(1));
  });

  readonly avgSpeedPerQuestion = computed(() => {
    const res = this.result();
    if (!res || !res.totalQuestions || !res.timeSpentSeconds) return '36';
    return (res.timeSpentSeconds / res.totalQuestions).toFixed(1);
  });

  readonly avgListeningSpeed = computed(() => {
    const res = this.result();
    if (!res) return '25.0';
    const lTotal = (res.partStats || [])
      .filter(p => p.partNumber <= 4 || p.section === 'LISTENING')
      .reduce((acc, p) => acc + p.totalQuestions, 0) || 100;
    const estSec = (res.timeSpentSeconds || 3600) * 0.42;
    return (estSec / lTotal).toFixed(1);
  });

  readonly avgReadingSpeed = computed(() => {
    const res = this.result();
    if (!res) return '42.0';
    const rTotal = (res.partStats || [])
      .filter(p => p.partNumber > 4 || p.section === 'READING')
      .reduce((acc, p) => acc + p.totalQuestions, 0) || 100;
    const estSec = (res.timeSpentSeconds || 3600) * 0.58;
    return (estSec / rTotal).toFixed(1);
  });

  readonly sortedParts = computed(() => {
    const parts = this.result()?.partStats || [];
    return [...parts].sort((a, b) => a.partNumber - b.partNumber);
  });

  readonly weakestInsights = computed<WeaknessInsight[]>(() => {
    const parts = this.result()?.partStats || [];
    if (!parts.length) return [];
    return [...parts]
      .filter(p => p.accuracyPercentage < 85)
      .sort((a, b) => a.accuracyPercentage - b.accuracyPercentage)
      .slice(0, 3)
      .map(p => ({
        partNumber: p.partNumber,
        partName: this.cleanPartName(p.partName),
        wrongCount: Math.max(1, p.wrongCount || (p.totalQuestions - p.correctCount)),
        potentialPoints: Math.max(5, (p.wrongCount || (p.totalQuestions - p.correctCount)) * 5)
      }));
  });

  readonly totalPotentialPoints = computed(() => {
    return this.weakestInsights().reduce((acc, item) => acc + item.potentialPoints, 0) || 65;
  });

  readonly aiDiagnostics = computed<AIDiagnosticItem[]>(() => {
    const insights = this.weakestInsights();
    const partStats = this.result()?.partStats || [];

    // If fewer than 3 weak parts below 85%, supplement with parts with the most wrong answers
    const targetParts = [...insights];
    if (targetParts.length < 3 && partStats.length > 0) {
      const existingPartNums = new Set(targetParts.map(t => t.partNumber));
      const sortedByWrong = [...partStats]
        .filter(p => !existingPartNums.has(p.partNumber))
        .sort((a, b) => (b.wrongCount || (b.totalQuestions - b.correctCount)) - (a.wrongCount || (a.totalQuestions - a.correctCount)));

      for (const p of sortedByWrong) {
        if (targetParts.length >= 3) break;
        targetParts.push({
          partNumber: p.partNumber,
          partName: this.cleanPartName(p.partName),
          wrongCount: Math.max(1, p.wrongCount || (p.totalQuestions - p.correctCount)),
          potentialPoints: Math.max(5, (p.wrongCount || (p.totalQuestions - p.correctCount)) * 5)
        });
      }
    }

    if (targetParts.length === 0) {
      return [
        {
          order: 1,
          partNumber: 5,
          title: 'Bẫy Thì & Mệnh đề quan hệ rút gọn (Part 5)',
          tag: 'Điểm nghẽn từ loại',
          description: 'Thường nhầm lẫn giữa phân từ hiện tại (V-ing chủ động) và quá khứ phân từ (V-ed/V3 bị động) trong câu phức có nhiều mệnh đề.',
          recommendation: 'Ôn luyện chuyên sâu chuyên đề "Cụm phân từ & Bẫy ngữ pháp Part 5" trong ngân hàng câu hỏi.'
        },
        {
          order: 2,
          partNumber: 3,
          title: 'Nuốt âm & Giọng Anh - Úc (Part 3 & 4)',
          tag: 'Bắt âm đa giọng',
          description: 'Các đoạn hội thoại phát âm nguyên âm /aɪ/ thành /ɔɪ/ và nuốt âm đuôi /t/ khiến bạn mất từ khóa trong bài nói tốc độ nhanh.',
          recommendation: 'Áp dụng phương pháp Shadowing luyện nghe đoạn ngắn với transcript chi tiết.'
        },
        {
          order: 3,
          partNumber: 7,
          title: 'Quản trị thời gian Đọc văn bản kép (Part 7)',
          tag: 'Áp lực thời gian',
          description: 'Mất nhiều thời gian đối chiếu thông tin giữa 2-3 đoạn văn, dẫn đến các câu cuối phải chọn theo xác suất khi sắp hết giờ.',
          recommendation: 'Luyện kỹ năng Skimming & Scanning định vị từ khóa trước khi đọc toàn văn.'
        }
      ];
    }

    const PART_META: Record<number, { title: string; tag: string; desc: string; rec: string }> = {
      1: {
        title: 'Bẫy hành động & Chi tiết tranh mô tả (Part 1)',
        tag: 'Bẫy động từ V-ing',
        desc: 'Thường bị đánh lừa bởi các danh từ xuất hiện trong tranh nhưng động từ mô tả sai hành động, hoặc nhầm lẫn giữa thì Hiện tại tiếp diễn và Bị động.',
        rec: 'Tập trung bắt động từ chính (Verb) và giới từ chỉ vị trí ngay từ những giây đầu nghe audio.'
      },
      2: {
        title: 'Bẫy câu trả lời gián tiếp & Từ đồng âm (Part 2)',
        tag: 'Phản xạ bẫy âm',
        desc: 'Mất điểm ở các câu trả lời tránh né không trực diện (Indirect response) và bẫy lặp lại từ cùng phát âm nhưng khác nghĩa.',
        rec: 'Xác định nhanh loại câu hỏi (Wh-, Yes/No, Choice) và làm quen với các câu trả lời bất quy tắc.'
      },
      3: {
        title: 'Nuốt âm, Nối âm & Giọng Anh - Úc (Part 3)',
        tag: 'Bắt âm đa giọng',
        desc: 'Các đoạn hội thoại phát âm nguyên âm /aɪ/ thành /ɔɪ/ và nuốt âm đuôi /t/ khiến bạn mất từ khóa trong bài nói tốc độ nhanh.',
        rec: 'Tận dụng 30 giây nghỉ giữa 2 đoạn hội thoại để đọc lướt trước câu hỏi và gạch chân từ khóa.'
      },
      4: {
        title: 'Bắt ý bài nói độc thoại & Chi tiết số liệu (Part 4)',
        tag: 'Quản trị thông tin',
        desc: 'Dễ bị nhiễu thông tin khi người nói liên tục đưa ra dữ kiện về thời gian, địa điểm và lý do thay đổi lịch trình.',
        rec: 'Luyện kỹ năng nghe định hướng cấu trúc bài nói thông báo, tin nhắn thoại để bắt trọng tâm.'
      },
      5: {
        title: 'Bẫy Thì & Mệnh đề quan hệ rút gọn (Part 5)',
        tag: 'Điểm nghẽn từ loại',
        desc: 'Thường nhầm lẫn giữa phân từ hiện tại (V-ing chủ động) và quá khứ phân từ (V-ed/V3 bị động) trong câu phức có nhiều mệnh đề.',
        rec: 'Ôn luyện chuyên sâu chuyên đề "Cụm phân từ & Bẫy ngữ pháp Part 5" trong ngân hàng bài tập.'
      },
      6: {
        title: 'Điền câu theo mạch văn & Liên từ chuyển ý (Part 6)',
        tag: 'Mạch văn ngữ cảnh',
        desc: 'Mất nhiều thời gian đối với câu hỏi chọn cả câu hoàn chỉnh và chọn sai liên từ logic (However, Therefore, Although).',
        rec: 'Đọc lướt trọn vẹn đoạn văn để nắm mạch văn trước khi chọn câu chèn vào vị trí trống.'
      },
      7: {
        title: 'Quản trị thời gian Đọc văn bản kép (Part 7)',
        tag: 'Áp lực thời gian',
        desc: 'Mất nhiều thời gian đối chiếu thông tin giữa 2-3 đoạn văn, dẫn đến các câu cuối phải chọn theo xác suất khi sắp hết giờ.',
        rec: 'Áp dụng phương pháp Skimming & Scanning định vị từ khóa trước khi đọc toàn văn.'
      }
    };

    return targetParts.slice(0, 3).map((w, index) => {
      const meta = PART_META[w.partNumber] || {
        title: `Điểm nghẽn kỹ năng Part ${w.partNumber}: ${w.partName}`,
        tag: `Sai ${w.wrongCount} câu`,
        desc: `Cần cải thiện độ chính xác và phản xạ làm bài ở Part ${w.partNumber} để tăng tốc độ làm bài và tối ưu điểm số.`,
        rec: `Ôn tập lại các câu đã làm sai trong Part ${w.partNumber} bằng tính năng Luyện câu sai.`
      };

      return {
        order: index + 1,
        partNumber: w.partNumber,
        title: meta.title,
        tag: `Sai ${w.wrongCount} câu (-${w.potentialPoints}đ)`,
        description: meta.desc,
        recommendation: meta.rec
      };
    });
  });

  // Radar chart polygon points calculation
  readonly radarPolygonPoints = computed(() => {
    const parts = this.sortedParts();
    const getAcc = (pNum: number) => {
      const p = parts.find(item => item.partNumber === pNum);
      return p ? p.accuracyPercentage : 75;
    };

    const p1Acc = getAcc(1);
    const p2Acc = getAcc(2);
    const p3Acc = getAcc(3);
    const p4Acc = getAcc(4);
    const p5Acc = getAcc(5);
    const p6Acc = getAcc(6);
    const p7Acc = getAcc(7);

    // 6 skill values (0 - 100)
    const skills = [
      p5Acc,                      // Top: Vocab (Part 5)
      (p5Acc + p6Acc) / 2,        // Top-Right: Grammar (Part 5+6)
      p7Acc,                      // Bottom-Right: Reading Speed (Part 7)
      p4Acc,                      // Bottom: Short Talks (Part 4)
      p3Acc,                      // Bottom-Left: Accent (Part 3)
      (p1Acc + p2Acc) / 2         // Top-Left: Key Catching (Part 1+2)
    ];

    const cx = 150;
    const cy = 150;
    const maxR = 115;
    const minR = 25;

    // Angles for hexagon (starting top -90 deg, clockwise every 60 deg)
    const angles = [-Math.PI / 2, -Math.PI / 6, Math.PI / 6, Math.PI / 2, (5 * Math.PI) / 6, (7 * Math.PI) / 6];

    return skills
      .map((val, idx) => {
        const r = minR + (Math.min(100, Math.max(10, val)) / 100) * (maxR - minR);
        const x = Math.round(cx + r * Math.cos(angles[idx]));
        const y = Math.round(cy + r * Math.sin(angles[idx]));
        return `${x},${y}`;
      })
      .join(' ');
  });

  ngOnInit(): void {
    if (!this.attemptId || isNaN(this.attemptId)) {
      this.router.navigate(['/exam']);
      return;
    }

    this.loadResult();
  }

  loadResult(): void {
    this.loading.set(true);
    this.examAttemptService.getAttemptResult(this.attemptId).subscribe({
      next: res => {
        this.loading.set(false);
        if (res.data) {
          this.result.set(res.data);
        }
      },
      error: () => {
        this.loading.set(false);
        this.router.navigate(['/exam']);
      }
    });
  }

  cleanPartName(name: string | undefined | null): string {
    if (!name) return '';
    return name.replace(/^(Part\s*\d+\s*[:\-]\s*)+/i, '').trim();
  }

  getPartEvaluation(acc: number): PartEvaluation {
    if (acc >= 90) return { tagKey: 'exam.result.tagExcellent', cssClass: 'tag-excellent' };
    if (acc >= 80) return { tagKey: 'exam.result.tagVeryGood', cssClass: 'tag-verygood' };
    if (acc >= 70) return { tagKey: 'exam.result.tagGood', cssClass: 'tag-good' };
    if (acc >= 50) return { tagKey: 'exam.result.tagAverage', cssClass: 'tag-average' };
    return { tagKey: 'exam.result.tagWeak', cssClass: 'tag-weak' };
  }

  printResult(): void {
    window.print();
  }

  shareResult(): void {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(window.location.href).then(() => {
        this.copiedToast.set(true);
        setTimeout(() => this.copiedToast.set(false), 2500);
      });
    } else {
      this.copiedToast.set(true);
      setTimeout(() => this.copiedToast.set(false), 2500);
    }
  }

  goToReview(): void {
    this.router.navigate(['/exam/review', this.attemptId]);
  }

  practiceWrongQuestions(): void {
    const res = this.result();
    if (!res || this.startingPractice()) return;

    this.startingPractice.set(true);
    this.examAttemptService.getAttemptReview(this.attemptId).subscribe({
      next: reviewRes => {
        const wrongQIds = reviewRes.data?.questions
          ?.filter(q => !q.isCorrect)
          ?.map(q => q.questionId) || [];

        if (wrongQIds.length === 0) {
          this.startingPractice.set(false);
          const msg = this.translationService.translate('exam.result.alertNoWrong');
          alert(msg);
          return;
        }

        this.examAttemptService.startPracticeAttempt({
          testId: res.testId,
          questionIds: wrongQIds
        }).subscribe({
          next: practiceRes => {
            this.startingPractice.set(false);
            if (practiceRes.data) {
              this.router.navigate(['/exam/take', practiceRes.data.attemptId]);
            }
          },
          error: () => {
            this.startingPractice.set(false);
          }
        });
      },
      error: () => {
        this.startingPractice.set(false);
      }
    });
  }

  retakeTest(): void {
    const res = this.result();
    if (res) {
      this.router.navigate(['/exam/start', res.testId]);
    }
  }
}
