import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import {
  AccountAuditLogItem,
  AccountProfile,
  AccountSessionItem,
  AuditActionType,
  GenderType,
  NotificationSetting,
  RoleType
} from '../../../core/models/account.model';
import { AccountService } from '../../../core/services/account.service';
import { UserStateService } from '../../../core/services/user-state.service';
import { EnrollmentService } from '../../../core/services/enrollment.service';
import { EnrollmentResponse } from '../../../core/models/enrollment.model';

@Component({
  selector: 'app-account-settings',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule],
  templateUrl: './account-settings.component.html',
  styleUrls: ['./account-settings.component.scss']
})
export class AccountSettingsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly accountService = inject(AccountService);
  private readonly userStateService = inject(UserStateService);
  private readonly enrollmentService = inject(EnrollmentService);
  private readonly router = inject(Router);

  // Active Tab
  readonly activeTab = signal<'profile' | 'security' | 'notifications' | 'enrollments' | 'audit-logs'>('profile');

  // Loading & Feedback signals
  readonly isLoading = signal<boolean>(false);
  readonly isSaving = signal<boolean>(false);
  readonly successMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);

  // Profile Data
  readonly profile = signal<AccountProfile | null>(null);

  // My Course Enrollments
  readonly myEnrollments = signal<EnrollmentResponse[]>([]);
  readonly isEnrollmentLoading = signal<boolean>(false);

  // Form Groups
  profileForm!: FormGroup;
  passwordForm!: FormGroup;
  notificationForm!: FormGroup;

  // Active Sessions
  readonly sessions = signal<AccountSessionItem[]>([]);
  readonly isSessionLoading = signal<boolean>(false);

  // Audit Logs & Pagination
  readonly auditLogs = signal<AccountAuditLogItem[]>([]);
  readonly auditLogPage = signal<number>(0);
  readonly auditLogTotalPages = signal<number>(0);
  readonly auditLogTotalElements = signal<number>(0);
  readonly selectedActionType = signal<string>('');
  readonly startDate = signal<string>('');
  readonly endDate = signal<string>('');

  // Avatar Upload & Crop Modal
  readonly isAvatarModalOpen = signal<boolean>(false);
  readonly selectedAvatarFile = signal<File | null>(null);
  readonly avatarPreviewUrl = signal<string | null>(null);
  readonly isUploadingAvatar = signal<boolean>(false);

  // Password Visibility
  readonly showCurrentPassword = signal<boolean>(false);
  readonly showNewPassword = signal<boolean>(false);
  readonly showConfirmPassword = signal<boolean>(false);

  // Computed Role & Helpers
  readonly userRole = computed<RoleType | undefined>(() => this.profile()?.role);
  readonly isStudent = computed<boolean>(() => this.userRole() === 'STUDENT');
  readonly isTeacher = computed<boolean>(() => this.userRole() === 'TEACHER');
  readonly isAdmin = computed<boolean>(() => this.userRole() === 'ADMIN');
  readonly isRegularUser = computed<boolean>(() => this.userRole() === 'USER');

  // Password strength calculation
  readonly passwordStrength = computed(() => {
    const pw = this.passwordForm?.get('newPassword')?.value || '';
    if (!pw) return { score: 0, label: 'Chưa nhập', color: '#94a3b8', percent: 0 };

    let score = 0;
    if (pw.length >= 8) score++;
    if (/[A-Z]/.test(pw)) score++;
    if (/[0-9]/.test(pw)) score++;
    if (/[@$!%*?&]/.test(pw)) score++;

    switch (score) {
      case 1:
      case 2:
        return { score, label: 'Yếu', color: '#ef4444', percent: 35 };
      case 3:
        return { score, label: 'Trung bình', color: '#f59e0b', percent: 70 };
      case 4:
        return { score, label: 'Mạnh', color: '#10b981', percent: 100 };
      default:
        return { score: 0, label: 'Yếu', color: '#ef4444', percent: 20 };
    }
  });

  ngOnInit(): void {
    this.initForms();
    this.loadProfile();
  }

  setTab(tab: 'profile' | 'security' | 'notifications' | 'enrollments' | 'audit-logs'): void {
    this.activeTab.set(tab);
    this.clearAlerts();

    if (tab === 'security') {
      this.loadSessions();
    } else if (tab === 'notifications') {
      this.loadNotifications();
    } else if (tab === 'enrollments') {
      this.loadMyEnrollments();
    } else if (tab === 'audit-logs') {
      this.loadAuditLogs();
    }
  }

  loadMyEnrollments(): void {
    this.isEnrollmentLoading.set(true);
    this.enrollmentService.getMyEnrollments(0, 50).subscribe({
      next: res => {
        this.isEnrollmentLoading.set(false);
        this.myEnrollments.set(res.data?.content || []);
      },
      error: () => {
        this.isEnrollmentLoading.set(false);
        this.myEnrollments.set([]);
      }
    });
  }

  formatCurrency(value?: number): string {
    if (value == null) return '0 đ';
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value);
  }

  private initForms(): void {
    this.profileForm = this.fb.group({
      fullName: ['', [Validators.required, Validators.maxLength(100)]],
      email: [{ value: '', disabled: true }],
      phoneNumber: ['', [Validators.required, Validators.pattern(/^0\d{9}$/)]],
      gender: ['MALE'],
      dateOfBirth: [''],
      address: ['', [Validators.maxLength(255)]],
      bio: ['', [Validators.maxLength(500)]],
      targetScore: [null],
      specialization: [''],
      experienceYears: [null],
      certificateDetails: ['']
    });

    this.passwordForm = this.fb.group({
      currentPassword: ['', [Validators.required]],
      newPassword: [
        '',
        [
          Validators.required,
          Validators.minLength(8),
          Validators.maxLength(50),
          Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/)
        ]
      ],
      confirmPassword: ['', [Validators.required]]
    });

    this.notificationForm = this.fb.group({
      notifyScheduleEmail: [true],
      notifyExamEmail: [true],
      notifyMarketingEmail: [false],
      notifyWebPush: [true]
    });
  }

  // ================= 1. PROFILE (TK01) =================

  loadProfile(): void {
    this.isLoading.set(true);
    this.accountService.getProfile().subscribe({
      next: res => {
        this.isLoading.set(false);
        const data = res.data;
        this.profile.set(data);

        // Đồng bộ fullName và avatar mới nhất vào UserStateService (localStorage)
        const current = this.userStateService.currentUser();
        if (current && (current.fullName !== data.fullName || current.avatarUrl !== data.avatarUrl)) {
          this.userStateService.setUser({
            ...current,
            fullName: data.fullName,
            avatarUrl: data.avatarUrl
          });
        }

        this.profileForm.patchValue({
          fullName: data.fullName,
          email: data.email,
          phoneNumber: data.phoneNumber,
          gender: data.gender || 'MALE',
          dateOfBirth: data.dateOfBirth || '',
          address: data.address || '',
          bio: data.bio || '',
          targetScore: data.studentProfile?.targetScore || null,
          specialization: data.teacherProfile?.specialization || '',
          experienceYears: data.teacherProfile?.experienceYears || null,
          certificateDetails: data.teacherProfile?.certificateDetails || ''
        });
      },
      error: err => {
        this.isLoading.set(false);
        this.errorMessage.set(err.error?.message || 'Không thể tải thông tin hồ sơ.');
      }
    });
  }

  onSaveProfile(): void {
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      this.errorMessage.set('Vui lòng kiểm tra lại các trường thông tin không hợp lệ.');
      return;
    }

    this.isSaving.set(true);
    this.clearAlerts();

    const raw = this.profileForm.getRawValue();
    const payload = {
      fullName: raw.fullName,
      phoneNumber: raw.phoneNumber,
      gender: raw.gender as GenderType,
      dateOfBirth: raw.dateOfBirth || null,
      address: raw.address || null,
      bio: raw.bio || null,
      targetScore: this.isStudent() ? raw.targetScore : undefined,
      specialization: this.isTeacher() ? raw.specialization : undefined,
      experienceYears: this.isTeacher() ? raw.experienceYears : undefined,
      certificateDetails: this.isTeacher() ? raw.certificateDetails : undefined
    };

    this.accountService.updateProfile(payload).subscribe({
      next: res => {
        this.isSaving.set(false);
        this.profile.set(res.data);
        this.successMessage.set('Cập nhật hồ sơ cá nhân thành công!');

        // Cập nhật trạng thái người dùng trong UserStateService
        const current = this.userStateService.currentUser();
        if (current) {
          this.userStateService.setUser({
            ...current,
            fullName: res.data.fullName,
            phoneNumber: res.data.phoneNumber
          });
        }
      },
      error: err => {
        this.isSaving.set(false);
        this.errorMessage.set(err.error?.message || 'Cập nhật hồ sơ thất bại. Vui lòng thử lại.');
      }
    });
  }

  // ================= AVATAR UPLOAD (TK01) =================

  onAvatarFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;

    const file = input.files[0];
    if (file.size > 5 * 1024 * 1024) {
      this.errorMessage.set('Dung lượng ảnh vượt quá 5MB. Vui lòng chọn ảnh nhỏ hơn.');
      return;
    }

    this.selectedAvatarFile.set(file);
    const reader = new FileReader();
    reader.onload = () => {
      this.avatarPreviewUrl.set(reader.result as string);
      this.isAvatarModalOpen.set(true);
    };
    reader.readAsDataURL(file);
  }

  closeAvatarModal(): void {
    this.isAvatarModalOpen.set(false);
    this.selectedAvatarFile.set(null);
    this.avatarPreviewUrl.set(null);
  }

  confirmAvatarUpload(): void {
    const file = this.selectedAvatarFile();
    if (!file) return;

    this.isUploadingAvatar.set(true);
    this.clearAlerts();

    this.accountService.uploadAvatar(file).subscribe({
      next: res => {
        this.isUploadingAvatar.set(false);
        const newAvatarUrl = res.data;

        // Cập nhật profile hiện tại
        if (this.profile()) {
          this.profile.set({ ...this.profile()!, avatarUrl: newAvatarUrl });
        }

        // Cập nhật UserStateService
        const current = this.userStateService.currentUser();
        if (current) {
          this.userStateService.setUser({ ...current, avatarUrl: newAvatarUrl });
        }

        this.closeAvatarModal();
        this.successMessage.set('Đổi ảnh đại diện thành công!');
      },
      error: err => {
        this.isUploadingAvatar.set(false);
        this.errorMessage.set(err.error?.message || 'Tải ảnh lên thất bại. Vui lòng thử lại.');
      }
    });
  }

  // ================= 2. SECURITY & SESSIONS (TK02) =================

  onChangePassword(): void {
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      this.errorMessage.set('Vui lòng nhập mật khẩu mới đúng yêu cầu bảo mật.');
      return;
    }

    const { currentPassword, newPassword, confirmPassword } = this.passwordForm.value;

    if (newPassword !== confirmPassword) {
      this.errorMessage.set('Mật khẩu xác nhận không trùng khớp.');
      return;
    }

    this.isSaving.set(true);
    this.clearAlerts();

    this.accountService.changePassword({ currentPassword, newPassword, confirmPassword }).subscribe({
      next: () => {
        this.isSaving.set(false);
        this.passwordForm.reset();
        this.successMessage.set('Đổi mật khẩu thành công! Hệ thống đã gửi email cảnh báo an toàn tới hòm thư của bạn.');
      },
      error: err => {
        this.isSaving.set(false);
        this.errorMessage.set(err.error?.message || 'Đổi mật khẩu thất bại. Vui lòng kiểm tra lại mật khẩu hiện tại.');
      }
    });
  }

  loadSessions(): void {
    this.isSessionLoading.set(true);
    this.accountService.getActiveSessions().subscribe({
      next: res => {
        this.isSessionLoading.set(false);
        this.sessions.set(res.data);
      },
      error: () => {
        this.isSessionLoading.set(false);
      }
    });
  }

  onRevokeSession(sessionId: number): void {
    if (!confirm('Bạn có chắc muốn đăng xuất khỏi thiết bị này?')) return;

    this.accountService.revokeSession(sessionId).subscribe({
      next: () => {
        this.successMessage.set('Đã thu hồi phiên đăng nhập thành công.');
        this.loadSessions();
      },
      error: err => {
        this.errorMessage.set(err.error?.message || 'Không thể thu hồi phiên làm việc.');
      }
    });
  }

  onRevokeOtherSessions(): void {
    if (!confirm('Bạn có chắc muốn đăng xuất khỏi TẤT CẢ các thiết bị khác?')) return;

    this.accountService.revokeOtherSessions().subscribe({
      next: () => {
        this.successMessage.set('Đã đăng xuất khỏi toàn bộ các thiết bị khác thành công.');
        this.loadSessions();
      },
      error: err => {
        this.errorMessage.set(err.error?.message || 'Thu hồi phiên thất bại.');
      }
    });
  }

  // ================= 3. NOTIFICATIONS (TK03) =================

  loadNotifications(): void {
    this.accountService.getNotificationSettings().subscribe({
      next: res => {
        const data = res.data;
        this.notificationForm.patchValue({
          notifyScheduleEmail: data.notifyScheduleEmail,
          notifyExamEmail: data.notifyExamEmail,
          notifyMarketingEmail: data.notifyMarketingEmail,
          notifyWebPush: data.notifyWebPush
        });
      }
    });
  }

  onSaveNotifications(): void {
    this.isSaving.set(true);
    this.clearAlerts();

    this.accountService.updateNotificationSettings(this.notificationForm.value).subscribe({
      next: () => {
        this.isSaving.set(false);
        this.successMessage.set('Đã lưu cấu hình nhận thông báo thành công!');
      },
      error: err => {
        this.isSaving.set(false);
        this.errorMessage.set(err.error?.message || 'Lưu cấu hình thông báo thất bại.');
      }
    });
  }

  // ================= 4. AUDIT LOGS (TK04) =================

  loadAuditLogs(page = 0): void {
    this.auditLogPage.set(page);
    this.accountService
      .getAuditLogs({
        actionType: this.selectedActionType() || undefined,
        startDate: this.startDate() || undefined,
        endDate: this.endDate() || undefined,
        page,
        size: 15
      })
      .subscribe({
        next: res => {
          this.auditLogs.set(res.data.content);
          this.auditLogTotalPages.set(res.data.totalPages);
          this.auditLogTotalElements.set(res.data.totalElements);
        }
      });
  }

  onFilterAuditLogs(action: string, start: string, end: string): void {
    this.selectedActionType.set(action);
    this.startDate.set(start);
    this.endDate.set(end);
    this.loadAuditLogs(0);
  }

  // Helper formatting
  getActionLabel(type: AuditActionType): string {
    switch (type) {
      case 'LOGIN_SUCCESS':
        return 'Đăng nhập thành công';
      case 'LOGIN_FAILED':
        return 'Đăng nhập thất bại';
      case 'CHANGE_PASSWORD':
        return 'Đổi mật khẩu';
      case 'UPDATE_PROFILE':
        return 'Cập nhật hồ sơ';
      case 'UPDATE_AVATAR':
        return 'Đổi ảnh đại diện';
      case 'REVOKE_SESSION':
        return 'Thu hồi phiên thiết bị';
      case 'UPDATE_NOTIFICATION_SETTING':
        return 'Cập nhật thông báo';
      case 'ADMIN_LOCK_ACCOUNT':
        return 'Admin khóa tài khoản';
      case 'ADMIN_UNLOCK_ACCOUNT':
        return 'Admin mở khóa';
      case 'ADMIN_CHANGE_ROLE':
        return 'Admin đổi vai trò';
      default:
        return type;
    }
  }

  getRoleLabel(role?: RoleType): string {
    switch (role) {
      case 'ADMIN':
        return 'Quản trị viên';
      case 'TEACHER':
        return 'Giảng viên';
      case 'STUDENT':
        return 'Học viên';
      default:
        return 'Người dùng';
    }
  }

  clearAlerts(): void {
    this.successMessage.set(null);
    this.errorMessage.set(null);
  }
}

