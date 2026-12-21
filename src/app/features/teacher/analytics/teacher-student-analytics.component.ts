import { ChangeDetectionStrategy, Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HomeworkService } from '../../../core/services/homework.service';
import { TeacherService } from '../../../core/services/teacher.service';
import {
  StudentAnalytics,
  CreateEvaluationRequest,
  EvaluationPeriod
} from '../../../core/models/homework.model';
import { TeacherClassSummary } from '../../../core/models/teacher.model';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { AdminPageHeaderComponent } from '../../../shared/components/admin-page-header/admin-page-header.component';
import { AdminPageTemplateComponent } from '../../../shared/components/admin-page-template/admin-page-template.component';

interface RadarPoint {
  x: number;
  y: number;
  labelX: number;
  labelY: number;
  partName: string;
  accuracy: number;
}

@Component({
  selector: 'app-teacher-student-analytics',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterLink, TranslatePipe,
    AdminPageHeaderComponent, AdminPageTemplateComponent],
  templateUrl: './teacher-student-analytics.component.html',
  styleUrl: './teacher-student-analytics.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TeacherStudentAnalyticsComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly homeworkService = inject(HomeworkService);
  private readonly teacherService = inject(TeacherService);
  private readonly fb = inject(FormBuilder);

  readonly classId = signal<number>(0);
  readonly studentId = signal<number>(0);
  readonly currentClass = signal<TeacherClassSummary | null>(null);
  readonly analytics = signal<StudentAnalytics | null>(null);
  readonly headerSubtitle = computed(() => {
    const student = this.analytics();
    return student ? `${student.studentName} · ${student.className}` : '';
  });

  readonly isLoading = signal<boolean>(true);
  readonly isSavingEval = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly toastMessage = signal<string | null>(null);

  // Modal KH-M03
  readonly isEvalModalOpen = signal<boolean>(false);
  evalForm!: FormGroup;

  // Radar geometry computed signals
  readonly radarCenter = 160;
  readonly radarRadius = 110;
  readonly concentricLevels = [0.2, 0.4, 0.6, 0.8, 1.0];

  readonly radarPoints = computed<RadarPoint[]>(() => {
    const data = this.analytics();
    const parts = data?.partAccuracies || [];
    const count = 7;
    const cx = this.radarCenter;
    const cy = this.radarCenter;
    const r = this.radarRadius;

    const points: RadarPoint[] = [];

    for (let i = 0; i < count; i++) {
      const angle = (2 * Math.PI * i) / count - Math.PI / 2;
      const part = parts[i] || { partNumber: i + 1, partName: `Part ${i + 1}`, accuracyPercent: 50 };
      const ratio = Math.max(0.05, Math.min(1.0, (part.accuracyPercent || 0) / 100));

      const x = cx + r * ratio * Math.cos(angle);
      const y = cy + r * ratio * Math.sin(angle);

      // Label position slightly outside the radius
      const labelR = r + 26;
      const labelX = cx + labelR * Math.cos(angle);
      const labelY = cy + labelR * Math.sin(angle);

      points.push({
        x,
        y,
        labelX,
        labelY,
        partName: part.partName || `Part ${i + 1}`,
        accuracy: Math.round(part.accuracyPercent || 0)
      });
    }

    return points;
  });

  readonly radarPolygonPoints = computed(() => {
    return this.radarPoints().map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  });

  ngOnInit(): void {
    this.initForm();
    const cidParam = this.route.snapshot.paramMap.get('id');
    const sidParam = this.route.snapshot.paramMap.get('studentId');

    if (cidParam && sidParam) {
      const cid = parseInt(cidParam, 10);
      const sid = parseInt(sidParam, 10);
      this.classId.set(cid);
      this.studentId.set(sid);
      this.loadClassInfo(cid);
      this.loadAnalytics(cid, sid);
    }
  }

  private initForm(): void {
    this.evalForm = this.fb.group({
      period: ['MID_TERM', Validators.required],
      estimatedToeicScore: [650, [Validators.required, Validators.min(10), Validators.max(990)]],
      strengthNotes: ['', [Validators.required, Validators.minLength(5)]],
      weaknessNotes: ['', [Validators.required, Validators.minLength(5)]],
      actionPlan: ['', [Validators.required, Validators.minLength(5)]]
    });
  }

  loadClassInfo(classId: number): void {
    this.teacherService.getTeacherClasses().subscribe({
      next: (res) => {
        const found = res.data?.find((c) => c.classId === classId);
        if (found) {
          this.currentClass.set(found);
        }
      },
      error: () => {}
    });
  }

  loadAnalytics(classId: number, studentId: number): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.homeworkService.getStudentAnalytics(classId, studentId).subscribe({
      next: (res) => {
        this.analytics.set(res.data);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.errorMessage.set(err.error?.message || 'Không thể tải dữ liệu phân tích học viên');
        this.isLoading.set(false);
      }
    });
  }

  getConcentricPolygon(level: number): string {
    const count = 7;
    const cx = this.radarCenter;
    const cy = this.radarCenter;
    const r = this.radarRadius * level;

    const coords: string[] = [];
    for (let i = 0; i < count; i++) {
      const angle = (2 * Math.PI * i) / count - Math.PI / 2;
      const x = cx + r * Math.cos(angle);
      const y = cy + r * Math.sin(angle);
      coords.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return coords.join(' ');
  }

  getAxisLine(index: number): { x1: number; y1: number; x2: number; y2: number } {
    const count = 7;
    const angle = (2 * Math.PI * index) / count - Math.PI / 2;
    return {
      x1: this.radarCenter,
      y1: this.radarCenter,
      x2: this.radarCenter + this.radarRadius * Math.cos(angle),
      y2: this.radarCenter + this.radarRadius * Math.sin(angle)
    };
  }

  openEvalModal(): void {
    this.evalForm.reset({
      period: 'MID_TERM',
      estimatedToeicScore: 650,
      strengthNotes: '',
      weaknessNotes: '',
      actionPlan: ''
    });
    this.isEvalModalOpen.set(true);
  }

  closeEvalModal(): void {
    this.isEvalModalOpen.set(false);
  }

  saveEvaluation(): void {
    if (this.evalForm.invalid) {
      this.evalForm.markAllAsTouched();
      return;
    }

    this.isSavingEval.set(true);
    const classId = this.classId();
    const studentId = this.studentId();
    const val = this.evalForm.value;

    const request: CreateEvaluationRequest = {
      period: val.period as EvaluationPeriod,
      estimatedToeicScore: val.estimatedToeicScore,
      strengthNotes: val.strengthNotes,
      weaknessNotes: val.weaknessNotes,
      actionPlan: val.actionPlan
    };

    this.homeworkService.createStudentEvaluation(classId, studentId, request).subscribe({
      next: () => {
        this.isSavingEval.set(false);
        this.closeEvalModal();
        this.showToast('Lưu đánh giá định kỳ cho học viên thành công');
        this.loadAnalytics(classId, studentId);
      },
      error: (err) => {
        this.isSavingEval.set(false);
        this.showToast(err.error?.message || 'Không thể lưu đánh giá');
      }
    });
  }

  private showToast(msg: string): void {
    this.toastMessage.set(msg);
    setTimeout(() => {
      this.toastMessage.set(null);
    }, 3500);
  }
}
