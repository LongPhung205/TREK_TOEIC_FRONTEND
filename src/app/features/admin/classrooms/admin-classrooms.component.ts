import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ClassroomService } from '../../../core/services/classroom.service';
import {
  Campus,
  Classroom,
  ClassroomFilter,
  ClassroomStats,
  ClassroomStatus,
  CreateClassroomRequest,
  RoomType,
  UpdateClassroomRequest
} from '../../../core/models/classroom.model';
import { TranslationService } from '../../../core/services/translation.service';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';

interface EquipmentOption {
  code: string;
  label: string;
}

@Component({
  selector: 'app-admin-classrooms',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, TranslatePipe],
  templateUrl: './admin-classrooms.component.html',
  styleUrl: './admin-classrooms.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminClassroomsComponent implements OnInit {
  private readonly classroomService = inject(ClassroomService);
  readonly translationService = inject(TranslationService);

  readonly classrooms = signal<Classroom[]>([]);
  readonly stats = signal<ClassroomStats>({
    totalRooms: 0,
    availableRooms: 0,
    maintenanceRooms: 0,
    totalCapacity: 0
  });
  readonly isLoading = signal<boolean>(true);

  readonly successMessage = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);

  // Filters
  readonly searchKeyword = signal<string>('');
  readonly campusFilter = signal<Campus | 'ALL'>('ALL');
  readonly roomTypeFilter = signal<RoomType | 'ALL'>('ALL');
  readonly statusFilter = signal<ClassroomStatus | 'ALL'>('ALL');

  // Pagination
  readonly currentPage = signal<number>(0);
  readonly pageSize = signal<number>(10);
  readonly totalElements = signal<number>(0);
  readonly totalPages = signal<number>(0);

  // Modal Create / Edit
  readonly isModalOpen = signal<boolean>(false);
  readonly isEditing = signal<boolean>(false);
  readonly selectedClassroomId = signal<number | null>(null);
  readonly isSubmitting = signal<boolean>(false);
  readonly modalError = signal<string | null>(null);

  // Form Fields
  formCode: string = '';
  formCampus: Campus = 'CAU_GIAY';
  formRoomType: RoomType = 'OFFLINE';
  formCapacity: number = 30;
  formStatus: ClassroomStatus = 'AVAILABLE';
  selectedEquipment: Set<string> = new Set<string>();

  // Modal Delete
  readonly isDeleteModalOpen = signal<boolean>(false);
  readonly classroomToDelete = signal<Classroom | null>(null);
  readonly isDeleting = signal<boolean>(false);

  // Danh mục tiện ích chuẩn hóa
  readonly availableEquipment: EquipmentOption[] = [
    { code: 'PROJECTOR', label: 'Máy chiếu / Màn LED' },
    { code: 'SOUND_SYSTEM', label: 'Hệ thống âm thanh' },
    { code: 'AIR_CONDITIONER', label: 'Điều hòa 2 chiều' },
    { code: 'CAMERA_360', label: 'Camera góc rộng 360' },
    { code: 'MIC_WIRELESS', label: 'Micro không dây' },
    { code: 'LIVEKIT_SERVER', label: 'LiveKit Media Server' },
    { code: 'RECORDING_BOT', label: 'Bot ghi hình bài giảng' }
  ];

  ngOnInit(): void {
    this.loadStats();
    this.loadClassrooms();
  }

  loadStats(): void {
    this.classroomService.getStats().subscribe({
      next: res => {
        if (res.code === 1000 && res.data) {
          this.stats.set(res.data);
        }
      },
      error: err => {
        console.error('Lỗi tải thống kê phòng học:', err);
      }
    });
  }

  loadClassrooms(): void {
    this.isLoading.set(true);
    const filter: ClassroomFilter = {};

    if (this.searchKeyword().trim()) {
      filter.keyword = this.searchKeyword().trim();
    }
    if (this.campusFilter() !== 'ALL') {
      filter.campus = this.campusFilter() as Campus;
    }
    if (this.roomTypeFilter() !== 'ALL') {
      filter.roomType = this.roomTypeFilter() as RoomType;
    }
    if (this.statusFilter() !== 'ALL') {
      filter.status = this.statusFilter() as ClassroomStatus;
    }

    this.classroomService.getClassrooms(filter, this.currentPage(), this.pageSize()).subscribe({
      next: res => {
        if (res.code === 1000 && res.data) {
          this.classrooms.set(res.data.content);
          this.totalElements.set(res.data.totalElements);
          this.totalPages.set(res.data.totalPages);
        }
        this.isLoading.set(false);
      },
      error: err => {
        this.errorMessage.set('Không thể tải danh sách phòng học');
        this.isLoading.set(false);
      }
    });
  }

  onSearchChange(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.searchKeyword.set(val);
    this.currentPage.set(0);
    this.loadClassrooms();
  }

  onCampusChange(event: Event): void {
    const val = (event.target as HTMLSelectElement).value as Campus | 'ALL';
    this.campusFilter.set(val);
    this.currentPage.set(0);
    this.loadClassrooms();
  }

  onRoomTypeChange(event: Event): void {
    const val = (event.target as HTMLSelectElement).value as RoomType | 'ALL';
    this.roomTypeFilter.set(val);
    this.currentPage.set(0);
    this.loadClassrooms();
  }

  onStatusChange(event: Event): void {
    const val = (event.target as HTMLSelectElement).value as ClassroomStatus | 'ALL';
    this.statusFilter.set(val);
    this.currentPage.set(0);
    this.loadClassrooms();
  }

  goToPage(page: number): void {
    if (page >= 0 && page < this.totalPages()) {
      this.currentPage.set(page);
      this.loadClassrooms();
    }
  }

  openCreateModal(): void {
    this.isEditing.set(false);
    this.selectedClassroomId.set(null);
    this.modalError.set(null);

    this.formCode = '';
    this.formCampus = 'CAU_GIAY';
    this.formRoomType = 'OFFLINE';
    this.formCapacity = 30;
    this.formStatus = 'AVAILABLE';
    this.selectedEquipment = new Set(['PROJECTOR', 'SOUND_SYSTEM', 'AIR_CONDITIONER']);

    this.isModalOpen.set(true);
  }

  openEditModal(room: Classroom): void {
    this.isEditing.set(true);
    this.selectedClassroomId.set(room.id);
    this.modalError.set(null);

    this.formCode = room.code;
    this.formCampus = room.campus;
    this.formRoomType = room.roomType;
    this.formCapacity = room.capacity;
    this.formStatus = room.status;
    this.selectedEquipment = new Set(room.equipmentTags || []);

    this.isModalOpen.set(true);
  }

  closeModal(): void {
    this.isModalOpen.set(false);
    this.modalError.set(null);
  }

  toggleEquipment(code: string): void {
    if (this.selectedEquipment.has(code)) {
      this.selectedEquipment.delete(code);
    } else {
      this.selectedEquipment.add(code);
    }
  }

  isEquipmentSelected(code: string): boolean {
    return this.selectedEquipment.has(code);
  }

  submitModal(): void {
    if (!this.formCode.trim()) {
      this.modalError.set('Vui lòng nhập mã phòng học');
      return;
    }

    if (this.formCapacity <= 0 || this.formCapacity > 500) {
      this.modalError.set('Sức chứa phòng học phải từ 1 đến 500');
      return;
    }

    this.isSubmitting.set(true);
    this.modalError.set(null);

    const tags = Array.from(this.selectedEquipment);

    if (this.isEditing()) {
      const updateReq: UpdateClassroomRequest = {
        campus: this.formCampus,
        roomType: this.formRoomType,
        capacity: this.formCapacity,
        equipmentTags: tags,
        status: this.formStatus
      };

      this.classroomService.updateClassroom(this.selectedClassroomId()!, updateReq).subscribe({
        next: res => {
          this.isSubmitting.set(false);
          this.closeModal();
          this.successMessage.set(`Cập nhật phòng học ${res.data?.code} thành công`);
          this.loadStats();
          this.loadClassrooms();
        },
        error: err => {
          this.isSubmitting.set(false);
          this.modalError.set(err.error?.message || 'Có lỗi xảy ra khi cập nhật phòng học');
        }
      });
    } else {
      const createReq: CreateClassroomRequest = {
        code: this.formCode.trim().toUpperCase(),
        campus: this.formCampus,
        roomType: this.formRoomType,
        capacity: this.formCapacity,
        equipmentTags: tags
      };

      this.classroomService.createClassroom(createReq).subscribe({
        next: res => {
          this.isSubmitting.set(false);
          this.closeModal();
          this.successMessage.set(`Tạo mới phòng học ${res.data?.code} thành công`);
          this.loadStats();
          this.loadClassrooms();
        },
        error: err => {
          this.isSubmitting.set(false);
          this.modalError.set(err.error?.message || 'Có lỗi xảy ra khi tạo phòng học');
        }
      });
    }
  }

  openDeleteModal(room: Classroom): void {
    this.classroomToDelete.set(room);
    this.isDeleteModalOpen.set(true);
  }

  closeDeleteModal(): void {
    this.classroomToDelete.set(null);
    this.isDeleteModalOpen.set(false);
  }

  confirmDelete(): void {
    const room = this.classroomToDelete();
    if (!room) return;

    this.isDeleting.set(true);
    this.classroomService.deleteClassroom(room.id).subscribe({
      next: () => {
        this.isDeleting.set(false);
        this.closeDeleteModal();
        this.successMessage.set(`Đã xóa phòng học ${room.code} thành công`);
        this.loadStats();
        this.loadClassrooms();
      },
      error: err => {
        this.isDeleting.set(false);
        this.errorMessage.set(err.error?.message || 'Không thể xóa phòng học');
      }
    });
  }

  getCampusLabel(campus: Campus): string {
    switch (campus) {
      case 'CAU_GIAY':
        return 'Cầu Giấy';
      case 'BACH_KHOA':
        return 'Bách Khoa';
      default:
        return campus;
    }
  }

  getRoomTypeLabel(type: RoomType): string {
    switch (type) {
      case 'OFFLINE':
        return 'Trực tiếp (Offline)';
      case 'ONLINE':
        return 'Trực tuyến (Online)';
      case 'HYBRID':
        return 'Kết hợp (Hybrid)';
      default:
        return type;
    }
  }

  getEquipmentLabel(code: string): string {
    const opt = this.availableEquipment.find(e => e.code === code);
    return opt ? opt.label : code;
  }

  clearAlerts(): void {
    this.successMessage.set(null);
    this.errorMessage.set(null);
  }
}
