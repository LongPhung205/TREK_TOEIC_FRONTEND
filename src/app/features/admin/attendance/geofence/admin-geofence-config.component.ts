import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  AdminAttendanceApiService,
  CampusItem,
  UpdateCampusGeofencePayload
} from '../services/admin-attendance-api.service';

@Component({
  selector: 'app-admin-geofence-config',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './admin-geofence-config.component.html',
  styleUrls: ['./admin-geofence-config.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminGeofenceConfigComponent implements OnInit {

  private readonly apiService = inject(AdminAttendanceApiService);
  private readonly fb = inject(FormBuilder);

  readonly isLoading = signal<boolean>(true);
  readonly isSaving = signal<boolean>(false);
  readonly isFetchingIp = signal<boolean>(false);
  readonly campuses = signal<CampusItem[]>([]);
  readonly selectedCampus = signal<CampusItem | null>(null);

  readonly successMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly gpsNotice = signal<string | null>(null);

  geofenceForm!: FormGroup;

  ngOnInit(): void {
    this.initForm();
    this.loadCampuses();
  }

  private initForm(): void {
    this.geofenceForm = this.fb.group({
      latitude: [10.7769, [Validators.required, Validators.min(-90), Validators.max(90)]],
      longitude: [106.7009, [Validators.required, Validators.min(-180), Validators.max(180)]],
      geofenceRadiusMeters: [200, [Validators.required, Validators.min(20), Validators.max(5000)]],
      allowedIpRanges: [''],
      allowedWifiSsid: [''],
      isNetworkEnforced: [false]
    });
  }

  loadCampuses(): void {
    this.isLoading.set(true);
    this.apiService.getAllCampuses().subscribe({
      next: (res) => {
        const list = res.data || [];
        this.campuses.set(list);
        if (list.length > 0) {
          this.selectCampus(list[0]);
        }
        this.isLoading.set(false);
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.message || 'Không thể tải danh sách cơ sở');
        this.isLoading.set(false);
      }
    });
  }

  selectCampus(campus: CampusItem): void {
    this.selectedCampus.set(campus);
    this.clearAlerts();

    this.geofenceForm.patchValue({
      latitude: campus.latitude ?? 10.7769,
      longitude: campus.longitude ?? 106.7009,
      geofenceRadiusMeters: campus.geofenceRadiusMeters ?? 200,
      allowedIpRanges: campus.allowedIpRanges ?? '',
      allowedWifiSsid: campus.allowedWifiSsid ?? '',
      isNetworkEnforced: campus.isNetworkEnforced ?? false
    });
  }

  fetchCurrentGps(): void {
    this.gpsNotice.set(null);
    if (!navigator.geolocation) {
      this.gpsNotice.set('Trình duyệt không hỗ trợ Geolocation');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.geofenceForm.patchValue({
          latitude: parseFloat(pos.coords.latitude.toFixed(6)),
          longitude: parseFloat(pos.coords.longitude.toFixed(6))
        });
        this.gpsNotice.set(`Đã lấy vị trí hiện tại (Độ chính xác: ~${Math.round(pos.coords.accuracy)}m)`);
      },
      () => {
        this.gpsNotice.set('Không thể lấy vị trí GPS hiện tại. Vui lòng cấp quyền truy cập vị trí trên trình duyệt.');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }

  fetchCurrentNetworkIp(): void {
    this.gpsNotice.set(null);
    this.isFetchingIp.set(true);

    this.apiService.getMyCurrentIp().subscribe({
      next: (res) => {
        this.isFetchingIp.set(false);
        const myIp = res.data?.ip;
        if (!myIp) {
          this.fallbackClientPublicIp();
          return;
        }

        this.applyResolvedIp(myIp, res.data?.isPublic, res.data?.source);
      },
      error: () => {
        this.fallbackClientPublicIp();
      }
    });
  }

  private fallbackClientPublicIp(): void {
    fetch('https://api.ipify.org?format=json')
      .then((r) => r.json())
      .then((data: { ip?: string }) => {
        this.isFetchingIp.set(false);
        if (data.ip) {
          this.applyResolvedIp(data.ip, true, 'CLIENT_ECHO');
        } else {
          this.gpsNotice.set('Không thể lấy địa chỉ IP mạng. Vui lòng kiểm tra lại kết nối.');
        }
      })
      .catch(() => {
        this.isFetchingIp.set(false);
        this.gpsNotice.set('Không thể lấy địa chỉ IP mạng. Vui lòng kiểm tra lại kết nối hoặc nhập thủ công.');
      });
  }

  private applyResolvedIp(myIp: string, isPublic?: boolean, source?: string): void {
    const currentIpVal = this.geofenceForm.get('allowedIpRanges')?.value || '';
    let updatedIpVal = currentIpVal.trim();

    if (!updatedIpVal) {
      updatedIpVal = myIp;
    } else if (!updatedIpVal.includes(myIp)) {
      updatedIpVal = `${updatedIpVal}, ${myIp}`;
    }

    this.geofenceForm.patchValue({ allowedIpRanges: updatedIpVal });
    const ipTypeLabel = isPublic !== false ? 'Public WAN IP' : 'Local IP';
    this.gpsNotice.set(`Đã tự động lấy ${ipTypeLabel}: ${myIp}${source ? ` (${source})` : ''}`);
  }

  onSave(): void {
    if (this.geofenceForm.invalid) {
      this.geofenceForm.markAllAsTouched();
      return;
    }

    const campus = this.selectedCampus();
    if (!campus) return;

    this.clearAlerts();
    this.isSaving.set(true);

    const val = this.geofenceForm.value;
    const payload: UpdateCampusGeofencePayload = {
      latitude: Number(val.latitude),
      longitude: Number(val.longitude),
      geofenceRadiusMeters: Number(val.geofenceRadiusMeters),
      allowedIpRanges: val.allowedIpRanges ? val.allowedIpRanges.trim() : undefined,
      allowedWifiSsid: val.allowedWifiSsid ? val.allowedWifiSsid.trim() : undefined,
      isNetworkEnforced: Boolean(val.isNetworkEnforced)
    };

    this.apiService.updateCampusGeofence(campus.id, payload).subscribe({
      next: (res) => {
        this.isSaving.set(false);
        this.successMessage.set(`Đã cập nhật cấu hình Geofence cho cơ sở ${campus.name} thành công`);
        // Update local state
        const updated = res.data;
        if (updated) {
          this.campuses.update(prev => prev.map(c => c.id === updated.id ? updated : c));
          this.selectedCampus.set(updated);
        }
      },
      error: (err) => {
        this.isSaving.set(false);
        this.errorMessage.set(err?.error?.message || 'Không thể lưu cấu hình Geofence');
      }
    });
  }

  private clearAlerts(): void {
    this.successMessage.set(null);
    this.errorMessage.set(null);
    this.gpsNotice.set(null);
  }
}
