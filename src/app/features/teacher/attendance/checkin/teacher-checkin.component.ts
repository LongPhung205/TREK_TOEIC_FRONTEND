import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TeacherAttendanceApiService, TeachingShiftItem, WebAuthnCredentialItem } from '../services/teacher-attendance-api.service';
import { WebAuthnBrowserService } from '../services/webauthn-browser.service';
import { UserStateService } from '../../../../core/services/user-state.service';

@Component({
  selector: 'app-teacher-checkin',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './teacher-checkin.component.html',
  styleUrls: ['./teacher-checkin.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TeacherCheckinComponent implements OnInit {

  private readonly apiService = inject(TeacherAttendanceApiService);
  private readonly webAuthnBrowser = inject(WebAuthnBrowserService);
  readonly userState = inject(UserStateService);

  readonly isLoading = signal<boolean>(true);
  readonly isActionInProgress = signal<boolean>(false);
  readonly shifts = signal<TeachingShiftItem[]>([]);
  readonly credentials = signal<WebAuthnCredentialItem[]>([]);
  readonly currentLat = signal<number | null>(null);
  readonly currentLng = signal<number | null>(null);
  readonly currentAccuracy = signal<number | null>(null);
  readonly gpsError = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    this.requestGpsLocation();
    this.loadData();
  }

  loadData(): void {
    this.isLoading.set(true);
    this.apiService.getTodayShifts().subscribe({
      next: res => {
        this.shifts.set(res.data || []);
        this.isLoading.set(false);
      },
      error: err => {
        this.errorMessage.set(err?.error?.message || 'Không thể tải danh sách ca dạy');
        this.isLoading.set(false);
      }
    });

    this.apiService.getOwnCredentials().subscribe({
      next: res => {
        this.credentials.set(res.data || []);
      },
      error: () => {}
    });
  }

  requestGpsLocation(): void {
    this.gpsError.set(null);
    if (!navigator.geolocation) {
      this.gpsError.set('Trình duyệt không hỗ trợ định vị GPS Geolocation');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      pos => {
        this.currentLat.set(pos.coords.latitude);
        this.currentLng.set(pos.coords.longitude);
        this.currentAccuracy.set(Math.round(pos.coords.accuracy));
      },
      () => {
        this.gpsError.set('Vui lòng bật quyền truy cập vị trí trên trình duyệt để điểm danh');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }

  async handleCheckIn(shift: TeachingShiftItem): Promise<void> {
    this.clearAlerts();

    if (!this.currentLat() || !this.currentLng()) {
      this.errorMessage.set('Chưa có tọa độ GPS. Vui lòng bấm "Lấy lại vị trí GPS" và cho phép truy cập vị trí.');
      return;
    }

    if (this.credentials().length === 0) {
      this.errorMessage.set('Bạn chưa đăng ký thiết bị Passkey nào. Vui lòng vào "Quản lý Passkey" để tạo khóa trước khi điểm danh.');
      return;
    }

    this.isActionInProgress.set(true);
    try {
      // 1. Get Assertion options from backend
      const optionsRes = await this.apiService.startAssertion(shift.id).toPromise();
      if (!optionsRes?.data) {
        throw new Error('Không thể khởi tạo yêu cầu xác thực Passkey');
      }

      // 2. Trigger hardware PIN / Biometric via browser WebAuthn API
      const credentialJson = await this.webAuthnBrowser.getAssertion(optionsRes.data);

      // 3. Send 5-layer check-in payload to backend
      const checkInRes = await this.apiService.checkIn({
        shiftId: shift.id,
        latitude: this.currentLat()!,
        longitude: this.currentLng()!,
        accuracy: this.currentAccuracy() || undefined,
        credentialJson
      }).toPromise();

      this.successMessage.set(`Check-in thành công ca dạy ${shift.shiftCode}! Trạng thái: ${checkInRes?.data?.attendanceStatus}`);
      this.loadData();
    } catch (err: any) {
      let msg = err?.error?.message || err?.message || 'Xác thực Check-in thất bại';
      if (err?.name === 'NotAllowedError') {
        msg = 'Thao tác xác thực Passkey bị hủy hoặc quá thời gian chờ trên thiết bị.';
      }
      this.errorMessage.set(msg);
    } finally {
      this.isActionInProgress.set(false);
    }
  }

  async handleCheckOut(shift: TeachingShiftItem): Promise<void> {
    this.clearAlerts();

    if (!this.currentLat() || !this.currentLng()) {
      this.errorMessage.set('Chưa có tọa độ GPS. Vui lòng bấm "Lấy lại vị trí GPS"');
      return;
    }

    this.isActionInProgress.set(true);
    try {
      // 1. Get Assertion options
      const optionsRes = await this.apiService.startAssertion(shift.id).toPromise();
      if (!optionsRes?.data) {
        throw new Error('Không thể khởi tạo yêu cầu xác thực Passkey');
      }

      // 2. Trigger browser PIN / Biometric
      const credentialJson = await this.webAuthnBrowser.getAssertion(optionsRes.data);

      // 3. Send check-out payload
      const checkOutRes = await this.apiService.checkOut({
        shiftId: shift.id,
        latitude: this.currentLat()!,
        longitude: this.currentLng()!,
        accuracy: this.currentAccuracy() || undefined,
        credentialJson
      }).toPromise();

      this.successMessage.set(`Check-out thành công! Tổng thời lượng giảng dạy: ${checkOutRes?.data?.actualTeachingHours} giờ`);
      this.loadData();
    } catch (err: any) {
      let msg = err?.error?.message || err?.message || 'Xác thực Check-out thất bại';
      if (err?.name === 'NotAllowedError') {
        msg = 'Thao tác xác thực Passkey bị hủy hoặc quá thời gian chờ trên thiết bị.';
      }
      this.errorMessage.set(msg);
    } finally {
      this.isActionInProgress.set(false);
    }
  }

  calculateDistanceToCampus(campusLat?: number, campusLng?: number): number | null {
    if (!campusLat || !campusLng || !this.currentLat() || !this.currentLng()) {
      return null;
    }
    const R = 6371000;
    const dLat = (campusLat - this.currentLat()!) * Math.PI / 180;
    const dLng = (campusLng - this.currentLng()!) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.currentLat()! * Math.PI / 180) * Math.cos(campusLat * Math.PI / 180) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return Math.round(R * 2 * Math.asin(Math.sqrt(a)));
  }

  isCheckInAllowed(shift: TeachingShiftItem): boolean {
    if (!shift.scheduledStartTime) return false;
    const start = new Date(shift.scheduledStartTime).getTime();
    const now = Date.now();
    const windowOpen = start - 30 * 60 * 1000;
    const windowClose = start + 45 * 60 * 1000;
    return now >= windowOpen && now <= windowClose;
  }

  getCheckInWindowNotice(shift: TeachingShiftItem): string | null {
    if (!shift.scheduledStartTime) return null;
    const start = new Date(shift.scheduledStartTime).getTime();
    const now = Date.now();
    const windowOpen = start - 30 * 60 * 1000;
    const windowClose = start + 45 * 60 * 1000;

    if (now < windowOpen) {
      const openDate = new Date(windowOpen);
      const hh = String(openDate.getHours()).padStart(2, '0');
      const mm = String(openDate.getMinutes()).padStart(2, '0');
      return `Chưa mở điểm danh (Mở từ ${hh}:${mm})`;
    }
    if (now > windowClose && (!shift.attendanceRecord || !shift.attendanceRecord.checkInTime)) {
      return 'Đã quá hạn điểm danh (Cần gửi giải trình)';
    }
    return null;
  }

  clearAlerts(): void {
    this.successMessage.set(null);
    this.errorMessage.set(null);
  }
}
