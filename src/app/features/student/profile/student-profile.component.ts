import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';
import { AccountService } from '../../../core/services/account.service';
import { AccountProfile } from '../../../core/models/account.model';
import { UserStateService } from '../../../core/services/user-state.service';

@Component({
  selector: 'app-student-profile', standalone: true, imports: [CommonModule, ReactiveFormsModule, TranslatePipe],
  templateUrl: './student-profile.component.html', styleUrl: './student-profile.component.scss'
})
export class StudentProfileComponent {
  private readonly api = inject(AccountService);
  private readonly fb = inject(FormBuilder);
  private readonly userState = inject(UserStateService);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal(false);
  readonly saved = signal(false);
  readonly editing = signal(false);
  readonly avatarUploading = signal(false);
  readonly profile = signal<AccountProfile | null>(null);
  readonly form = this.fb.group({
    fullName: ['', [Validators.required, Validators.maxLength(100)]],
    phoneNumber: ['', [Validators.required, Validators.pattern(/^\d{10}$/)]],
    gender: [''], dateOfBirth: [''], address: ['', [Validators.maxLength(255)]], bio: ['', [Validators.maxLength(1000)]],
    targetScore: [null as number | null, [Validators.min(10), Validators.max(990)]]
  });
  constructor() { this.load(); }
  load(): void {
    this.loading.set(true); this.error.set(false);
    this.api.getProfile().subscribe({ next: response => { const data = response.data; this.profile.set(data); this.form.patchValue({ fullName: data.fullName, phoneNumber: data.phoneNumber, gender: data.gender ?? '', dateOfBirth: data.dateOfBirth ?? '', address: data.address ?? '', bio: data.bio ?? '', targetScore: data.studentProfile?.targetScore ?? null }); this.loading.set(false); }, error: () => { this.error.set(true); this.loading.set(false); } });
  }
  cancelEdit(): void {
    const data = this.profile();
    if (data) this.form.patchValue({ fullName: data.fullName, phoneNumber: data.phoneNumber, gender: data.gender ?? '', dateOfBirth: data.dateOfBirth ?? '', address: data.address ?? '', bio: data.bio ?? '', targetScore: data.studentProfile?.targetScore ?? null });
    this.editing.set(false);
  }
  save(): void {
    if (this.form.invalid || this.saving()) { this.form.markAllAsTouched(); return; }
    this.saving.set(true); this.saved.set(false); this.error.set(false);
    const values = this.form.getRawValue();
    this.api.updateProfile({ fullName: values.fullName ?? '', phoneNumber: values.phoneNumber ?? '', gender: (values.gender || null) as 'MALE' | 'FEMALE' | 'OTHER' | null, dateOfBirth: values.dateOfBirth || null, address: values.address || null, bio: values.bio || null, targetScore: values.targetScore }).subscribe({
      next: response => {
        this.profile.set(response.data);
        const current = this.userState.currentUser();
        if (current) this.userState.setUser({ ...current, fullName: response.data.fullName, avatarUrl: response.data.avatarUrl ?? current.avatarUrl });
        this.saving.set(false); this.saved.set(true); this.editing.set(false);
      },
      error: () => { this.saving.set(false); this.error.set(true); }
    });
  }
  uploadAvatar(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) { this.error.set(true); input.value = ''; return; }
    this.avatarUploading.set(true); this.error.set(false);
    this.api.uploadAvatar(file).subscribe({
      next: response => {
        const avatarUrl = response.data;
        const currentProfile = this.profile();
        if (currentProfile) this.profile.set({ ...currentProfile, avatarUrl });
        const current = this.userState.currentUser();
        if (current) this.userState.setUser({ ...current, avatarUrl });
        this.avatarUploading.set(false); input.value = '';
      },
      error: () => { this.avatarUploading.set(false); this.error.set(true); input.value = ''; }
    });
  }
}
