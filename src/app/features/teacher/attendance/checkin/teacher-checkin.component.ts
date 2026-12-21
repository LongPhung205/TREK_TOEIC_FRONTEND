import {ChangeDetectionStrategy, Component, OnInit, computed, inject, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {RouterLink} from '@angular/router';
import {
  TeacherAttendanceApiService,
  TeachingShiftItem,
  WebAuthnCredentialItem
} from '../services/teacher-attendance-api.service';
import {WebAuthnBrowserService} from '../services/webauthn-browser.service';
import {UserStateService} from '../../../../core/services/user-state.service';
import {TranslatePipe} from '../../../../core/pipes/translate.pipe';
import {TranslationService} from '../../../../core/services/translation.service';
import {AdminPageHeaderComponent} from '../../../../shared/components/admin-page-header/admin-page-header.component';
import {AdminPageTemplateComponent} from '../../../../shared/components/admin-page-template/admin-page-template.component';

@Component({
  selector: 'app-teacher-checkin',
  standalone: true,
  imports: [CommonModule, RouterLink, TranslatePipe, AdminPageHeaderComponent, AdminPageTemplateComponent],
  templateUrl: './teacher-checkin.component.html',
  styleUrls: ['./teacher-checkin.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TeacherCheckinComponent implements OnInit {

  private readonly apiService = inject(TeacherAttendanceApiService);
  private readonly webAuthnBrowser = inject(WebAuthnBrowserService);
  readonly userState = inject(UserStateService);
  private readonly translationService = inject(TranslationService);

  readonly isLoading = signal<boolean>(true);
  readonly isActionInProgress = signal<boolean>(false);
  readonly shifts = signal<TeachingShiftItem[]>([]);
  readonly nearestCampusName = computed(() => {
    const latitude = this.currentLat();
    const longitude = this.currentLng();
    if (latitude === null || longitude === null) return null;

    let nearest: {name: string; distance: number} | null = null;
    for (const shift of this.shifts()) {
      if (shift.campusLatitude == null || shift.campusLongitude == null) continue;
      const distance = this.calculateDistanceToCampus(shift.campusLatitude, shift.campusLongitude);
      if (distance !== null && (nearest === null || distance < nearest.distance)) {
        nearest = {name: shift.campusName, distance};
      }
    }
    return nearest?.name ?? this.shifts()[0]?.campusName ?? null;
  });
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
        this.errorMessage.set(err?.error?.message || this.translationService.translate('teacher.checkin.loadError'));
        this.isLoading.set(false);
      }
    });

    this.apiService.getOwnCredentials().subscribe({
      next: res => {
        this.credentials.set(res.data || []);
      },
      error: () => {
      }
    });
  }

  requestGpsLocation(): void {
    this.gpsError.set(null);
    if (!navigator.geolocation) {
      this.gpsError.set(this.translationService.translate('teacher.checkin.gpsUnsupported'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      pos => {
        this.currentLat.set(pos.coords.latitude);
        this.currentLng.set(pos.coords.longitude);
        this.currentAccuracy.set(Math.round(pos.coords.accuracy));
      },
      () => {
        this.gpsError.set(this.translationService.translate('teacher.checkin.gpsPermission'));
      },
      {enableHighAccuracy: true, timeout: 15000, maximumAge: 0}
    );
  }

  async handleCheckIn(shift: TeachingShiftItem): Promise<void> {
    this.clearAlerts();

    if (!this.currentLat() || !this.currentLng()) {
      this.errorMessage.set(this.translationService.translate('teacher.checkin.gpsRequired'));
      return;
    }

    if (this.credentials().length === 0) {
      this.errorMessage.set(this.translationService.translate('teacher.checkin.passkeyRequired'));
      return;
    }

    this.isActionInProgress.set(true);
    try {
      // 1. Get Assertion options from backend
      const optionsRes = await this.apiService.startAssertion(shift.id).toPromise();
      if (!optionsRes?.data) {
        throw new Error(this.translationService.translate('teacher.checkin.assertionInitError'));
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

      this.successMessage.set(this.translationService.translate('teacher.checkin.checkInSuccess', {
        code: shift.shiftCode,
        status: this.getAttendanceStatusLabel(checkInRes?.data?.attendanceStatus)
      }));
      this.loadData();
    } catch (err: any) {
      let msg = err?.error?.message || err?.message || this.translationService.translate('teacher.checkin.checkInFailure');
      if (err?.name === 'NotAllowedError') {
        msg = this.translationService.translate('teacher.checkin.passkeyCancelled');
      }
      this.errorMessage.set(msg);
    } finally {
      this.isActionInProgress.set(false);
    }
  }

  async handleCheckOut(shift: TeachingShiftItem): Promise<void> {
    this.clearAlerts();

    if (!this.currentLat() || !this.currentLng()) {
      this.errorMessage.set(this.translationService.translate('teacher.checkin.gpsRequired'));
      return;
    }

    this.isActionInProgress.set(true);
    try {
      // 1. Get Assertion options
      const optionsRes = await this.apiService.startAssertion(shift.id).toPromise();
      if (!optionsRes?.data) {
        throw new Error(this.translationService.translate('teacher.checkin.assertionInitError'));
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

      this.successMessage.set(this.translationService.translate('teacher.checkin.checkOutSuccess', {
        hours: checkOutRes?.data?.actualTeachingHours
      }));
      this.loadData();
    } catch (err: any) {
      let msg = err?.error?.message || err?.message || this.translationService.translate('teacher.checkin.checkOutFailure');
      if (err?.name === 'NotAllowedError') {
        msg = this.translationService.translate('teacher.checkin.passkeyCancelled');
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
      return this.translationService.translate('teacher.checkin.checkInOpensAt', {time: `${hh}:${mm}`});
    }
    if (now > windowClose && (!shift.attendanceRecord || !shift.attendanceRecord.checkInTime)) {
      return this.translationService.translate('teacher.checkin.checkInOverdue');
    }
    return null;
  }

  getShiftStatusLabel(status: string): string {
    const key = status === 'SCHEDULED' ? 'notStarted' : status === 'IN_PROGRESS' ? 'inProgress' : 'completed';
    return this.translationService.translate(`teacher.checkin.shiftStatus.${key}`);
  }

  getAttendanceStatusLabel(status?: string): string {
    if (!status) return this.translationService.translate('teacher.checkin.attendanceStatus.unknown');
    const labels: Record<string, string> = {
      VALID: 'valid', LATE: 'late', EARLY_LEAVE: 'earlyLeave', INVALID: 'invalid', PENDING: 'pending'
    };
    const key = labels[status.toUpperCase()];
    return key ? this.translationService.translate('teacher.checkin.attendanceStatus.' + key) : this.translationService.translate('teacher.checkin.attendanceStatus.unknown');
  }

  clearAlerts(): void {
    this.successMessage.set(null);
    this.errorMessage.set(null);
  }
}
