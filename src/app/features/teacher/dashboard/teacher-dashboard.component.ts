import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { TeacherService } from '../../../core/services/teacher.service';
import { TeacherDashboardOverview } from '../../../core/models/teacher.model';
import { UserStateService } from '../../../core/services/user-state.service';
import { TranslationService } from '../../../core/services/translation.service';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';

@Component({
  selector: 'app-teacher-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, TranslatePipe],
  templateUrl: './teacher-dashboard.component.html',
  styleUrl: './teacher-dashboard.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TeacherDashboardComponent implements OnInit {
  private readonly teacherService = inject(TeacherService);
  private readonly router = inject(Router);
  readonly userState = inject(UserStateService);
  readonly translationService = inject(TranslationService);

  readonly overview = signal<TeacherDashboardOverview | null>(null);
  readonly isLoading = signal<boolean>(true);
  readonly loadError = signal<string | null>(null);

  ngOnInit(): void {
    this.loadOverview();
  }

  loadOverview(): void {
    this.isLoading.set(true);
    this.loadError.set(null);

    this.teacherService.getDashboardOverview().subscribe({
      next: (res) => {
        this.overview.set(res.data);
        this.isLoading.set(false);
      },
      error: (err) => {
        const msg = err.error?.message || 'Không thể tải dữ liệu tổng quan giảng viên';
        this.loadError.set(msg);
        this.isLoading.set(false);
      }
    });
  }
}
