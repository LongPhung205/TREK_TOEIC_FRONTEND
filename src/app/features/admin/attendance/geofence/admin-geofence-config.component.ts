import {ChangeDetectionStrategy, Component, OnInit, inject, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormBuilder, FormGroup, ReactiveFormsModule, Validators} from '@angular/forms';
import {DomSanitizer, SafeResourceUrl} from '@angular/platform-browser';
import {TranslatePipe} from '../../../../core/pipes/translate.pipe';
import {TranslationService} from '../../../../core/services/translation.service';
import {
  AdminAttendanceApiService,
  CampusItem,
  UpdateCampusGeofencePayload
} from '../services/admin-attendance-api.service';

import { AdminPageHeaderComponent } from '../../../../shared/components/admin-page-header/admin-page-header.component';

@Component({
  selector: 'app-admin-geofence-config',
  standalone: true,
  imports: [AdminPageHeaderComponent, CommonModule, ReactiveFormsModule, TranslatePipe],
  templateUrl: './admin-geofence-config.component.html',
  styleUrls: ['./admin-geofence-config.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminGeofenceConfigComponent implements OnInit {

  private readonly apiService = inject(AdminAttendanceApiService);
  private readonly fb = inject(FormBuilder);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly translationService = inject(TranslationService);

  readonly isLoading = signal<boolean>(true);
  readonly isSaving = signal<boolean>(false);
  readonly isFetchingIp = signal<boolean>(false);
  readonly campuses = signal<CampusItem[]>([]);
  readonly selectedCampus = signal<CampusItem | null>(null);
  readonly activeTab = signal<'configuration' | 'map' | 'history'>('configuration');
  readonly successMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly gpsNotice = signal<string | null>(null);

  geofenceForm!: FormGroup;
  private cachedMapLocation = '';
  private cachedMapUrl: SafeResourceUrl | null = null;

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
        this.errorMessage.set(err?.error?.message || this.translationService.translate('admin.attendanceGeofence.loadError'));
        this.isLoading.set(false);
      }
    });
  }

  selectCampus(campus: CampusItem): void {
    this.selectedCampus.set(campus);
    this.activeTab.set('configuration');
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

  setTab(tab: 'configuration' | 'map' | 'history'): void {
    this.activeTab.set(tab);
  }

  cancelChanges(): void {
    const campus = this.selectedCampus();
    if (campus) this.selectCampus(campus);
  }

  radiusPreviewSize(): number {
    const radius = Number(this.geofenceForm?.get('geofenceRadiusMeters')?.value) || 200;
    return Math.min(236, Math.max(92, Math.round(Math.sqrt(radius / 50) * 92)));
  }

  mapEmbedUrl(): SafeResourceUrl {
    const latitude = Number(this.geofenceForm?.get('latitude')?.value);
    const longitude = Number(this.geofenceForm?.get('longitude')?.value);
    const lat = Number.isFinite(latitude) ? latitude : 10.7769;
    const lon = Number.isFinite(longitude) ? longitude : 106.7009;
    const locationKey = `${lat.toFixed(6)},${lon.toFixed(6)}`;
    if (locationKey !== this.cachedMapLocation || !this.cachedMapUrl) {
      const params = new URLSearchParams({q: locationKey, z: '16', output: 'embed'});
      this.cachedMapLocation = locationKey;
      this.cachedMapUrl = this.sanitizer.bypassSecurityTrustResourceUrl(
        `https://maps.google.com/maps?${params.toString()}`
      );
    }
    return this.cachedMapUrl;
  }

  fetchCurrentGps(): void {
    this.gpsNotice.set(null);
    if (!navigator.geolocation) {
      this.gpsNotice.set(this.translationService.translate('admin.attendanceGeofence.gpsUnsupported'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.geofenceForm.patchValue({
          latitude: parseFloat(pos.coords.latitude.toFixed(6)),
          longitude: parseFloat(pos.coords.longitude.toFixed(6))
        });
        this.gpsNotice.set(this.translationService.translate('admin.attendanceGeofence.gpsSuccess', {accuracy: Math.round(pos.coords.accuracy)}));
      },
      () => {
        this.gpsNotice.set(this.translationService.translate('admin.attendanceGeofence.gpsError'));
      },
      {enableHighAccuracy: true, timeout: 10000, maximumAge: 0}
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
          this.gpsNotice.set(this.translationService.translate('admin.attendanceGeofence.ipUnavailable'));
        }
      })
      .catch(() => {
        this.isFetchingIp.set(false);
        this.gpsNotice.set(this.translationService.translate('admin.attendanceGeofence.ipManual'));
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

    this.geofenceForm.patchValue({allowedIpRanges: updatedIpVal});
    const ipTypeLabel = isPublic !== false ? this.translationService.translate('admin.attendanceGeofence.publicIp') : this.translationService.translate('admin.attendanceGeofence.localIp');
    this.gpsNotice.set(this.translationService.translate('admin.attendanceGeofence.ipDetected', {
      type: ipTypeLabel,
      ip: myIp,
      source: source ? ' (' + source + ')' : ''
    }));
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
        this.successMessage.set(this.translationService.translate('admin.attendanceGeofence.saveSuccess', {campus: campus.name}));
        // Update local state
        const updated = res.data;
        if (updated) {
          this.campuses.update(prev => prev.map(c => c.id === updated.id ? updated : c));
          this.selectedCampus.set(updated);
        }
      },
      error: (err) => {
        this.isSaving.set(false);
        this.errorMessage.set(err?.error?.message || this.translationService.translate('admin.attendanceGeofence.loadError'));
      }
    });
  }

  private clearAlerts(): void {
    this.successMessage.set(null);
    this.errorMessage.set(null);
    this.gpsNotice.set(null);
  }
}
