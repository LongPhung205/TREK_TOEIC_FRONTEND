import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ClassroomService } from '../../../core/services/classroom.service';
import {
  Campus,
  CampusItem,
  Classroom,
  ClassroomFilter,
  ClassroomStats,
  ClassroomStatus,
  CreateCampusRequest,
  CreateClassroomRequest,
  RoomType,
  UpdateCampusRequest,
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

  // Active Workspace Sub-tab: 'ROOMS' (Phòng học) | 'CAMPUSES' (Cơ sở đào tạo)
  readonly activeTab = signal<'ROOMS' | 'CAMPUSES'>('ROOMS');

  // View Mode: 'GRID' (Lưới thẻ trực quan) | 'TABLE' (Bảng dữ liệu chi tiết)
  readonly viewMode = signal<'GRID' | 'TABLE'>('GRID');

  // Collapsed state for campus accordions: Record<campusCode, boolean>
  readonly collapsedCampuses = signal<Record<string, boolean>>({});

  // ==========================================
  // CLASSROOMS SIGNALS & STATE
  // ==========================================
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

  // Filters for Classrooms
  readonly searchKeyword = signal<string>('');
  readonly campusFilter = signal<string | 'ALL'>('ALL');
  readonly roomTypeFilter = signal<RoomType | 'ALL'>('ALL');
  readonly statusFilter = signal<ClassroomStatus | 'ALL'>('ALL');

  // Pagination for Classrooms
  readonly currentPage = signal<number>(0);
  readonly pageSize = signal<number>(50);
  readonly totalElements = signal<number>(0);
  readonly totalPages = signal<number>(0);

  // Grouped Campus Sections (Card Grid architecture)
  readonly campusSections = computed(() => {
    const campusList = this.campuses();
    const roomList = this.classrooms();
    const collapsedMap = this.collapsedCampuses();

    const roomsByCampus = new Map<string, Classroom[]>();
    for (const r of roomList) {
      const code = r.campus || 'UNKNOWN';
      if (!roomsByCampus.has(code)) {
        roomsByCampus.set(code, []);
      }
      roomsByCampus.get(code)!.push(r);
    }

    const sections = campusList.map(campus => {
      const rooms = roomsByCampus.get(campus.code) || [];
      const totalSeats = rooms.reduce((sum, r) => sum + (r.capacity || 0), 0);
      const availableRooms = rooms.filter(r => r.status === 'AVAILABLE').length;

      return {
        campus,
        rooms,
        totalRooms: rooms.length,
        totalSeats,
        availableRooms,
        isCollapsed: !!collapsedMap[campus.code]
      };
    });

    const knownCodes = new Set(campusList.map(c => c.code));
    for (const [code, rooms] of roomsByCampus.entries()) {
      if (!knownCodes.has(code) && rooms.length > 0) {
        const dummyCampus: CampusItem = {
          id: -1,
          code: code,
          name: this.getCampusLabel(code),
          status: 'ACTIVE',
          classroomCount: rooms.length
        };
        const totalSeats = rooms.reduce((sum, r) => sum + (r.capacity || 0), 0);
        const availableRooms = rooms.filter(r => r.status === 'AVAILABLE').length;

        sections.push({
          campus: dummyCampus,
          rooms,
          totalRooms: rooms.length,
          totalSeats,
          availableRooms,
          isCollapsed: !!collapsedMap[code]
        });
      }
    }

    return sections;
  });

  // Modal Create / Edit Classroom
  readonly isModalOpen = signal<boolean>(false);
  readonly isEditing = signal<boolean>(false);
  readonly selectedClassroomId = signal<number | null>(null);
  readonly isSubmitting = signal<boolean>(false);
  readonly modalError = signal<string | null>(null);

  // Form Fields for Classroom
  formCode: string = '';
  formCampus: string = 'CAU_GIAY';
  formRoomType: RoomType = 'OFFLINE';
  formCapacity: number = 30;
  formStatus: ClassroomStatus = 'AVAILABLE';
  selectedEquipment: Set<string> = new Set<string>();

  // Modal Delete Classroom
  readonly isDeleteModalOpen = signal<boolean>(false);
  readonly classroomToDelete = signal<Classroom | null>(null);
  readonly isDeleting = signal<boolean>(false);

  // ==========================================
  // CAMPUSES (CƠ SỞ) SIGNALS & STATE
  // ==========================================
  readonly campuses = signal<CampusItem[]>([]);
  readonly isCampusLoading = signal<boolean>(false);
  readonly campusSearchKeyword = signal<string>('');
  readonly campusStatusFilter = signal<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');

  // Modal Create / Edit Campus
  readonly isCampusModalOpen = signal<boolean>(false);
  readonly isCampusEditing = signal<boolean>(false);
  readonly selectedCampusId = signal<number | null>(null);
  readonly isCampusSubmitting = signal<boolean>(false);
  readonly campusModalError = signal<string | null>(null);

  // Form Fields for Campus
  formCampusCode: string = '';
  formCampusName: string = '';
  formCampusAddress: string = '';
  formCampusPhone: string = '';
  formCampusStatus: 'ACTIVE' | 'INACTIVE' = 'ACTIVE';

  // Modal Delete Campus
  readonly isDeleteCampusModalOpen = signal<boolean>(false);
  readonly campusToDelete = signal<CampusItem | null>(null);
  readonly isCampusDeleting = signal<boolean>(false);
  readonly deleteCampusError = signal<string | null>(null);

  // Standard Equipment List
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
    this.loadCampuses();
    this.loadClassrooms();
  }

  // ==========================================
  // CAMPUS METHODS (THÊM / SỬA / XÓA CƠ SỞ)
  // ==========================================
  loadCampuses(): void {
    this.isCampusLoading.set(true);
    const kw = this.campusSearchKeyword().trim();
    const st = this.campusStatusFilter();

    this.classroomService.getCampuses(kw, st).subscribe({
      next: res => {
        if (res.code === 1000 && res.data) {
          this.campuses.set(res.data);
          if (res.data.length > 0 && !this.formCampus) {
            this.formCampus = res.data[0].code;
          }
        }
        this.isCampusLoading.set(false);
      },
      error: err => {
        console.error('Lỗi tải danh mục cơ sở:', err);
        this.isCampusLoading.set(false);
      }
    });
  }

  onCampusSearchChange(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.campusSearchKeyword.set(val);
    this.loadCampuses();
  }

  onCampusStatusFilterChange(event: Event): void {
    const val = (event.target as HTMLSelectElement).value as 'ALL' | 'ACTIVE' | 'INACTIVE';
    this.campusStatusFilter.set(val);
    this.loadCampuses();
  }

  openCreateCampusModal(): void {
    this.isCampusEditing.set(false);
    this.selectedCampusId.set(null);
    this.campusModalError.set(null);

    this.formCampusCode = '';
    this.formCampusName = '';
    this.formCampusAddress = '';
    this.formCampusPhone = '';
    this.formCampusStatus = 'ACTIVE';

    this.isCampusModalOpen.set(true);
  }

  openEditCampusModal(campus: CampusItem): void {
    this.isCampusEditing.set(true);
    this.selectedCampusId.set(campus.id);
    this.campusModalError.set(null);

    this.formCampusCode = campus.code;
    this.formCampusName = campus.name;
    this.formCampusAddress = campus.address || '';
    this.formCampusPhone = campus.phone || '';
    this.formCampusStatus = campus.status;

    this.isCampusModalOpen.set(true);
  }

  closeCampusModal(): void {
    this.isCampusModalOpen.set(false);
    this.campusModalError.set(null);
  }

  submitCampusModal(): void {
    const name = this.formCampusName.trim();
    if (!name) {
      this.campusModalError.set('Vui lòng nhập tên cơ sở đào tạo');
      return;
    }

    if (!this.isCampusEditing()) {
      const code = this.formCampusCode.trim().toUpperCase();
      if (!code) {
        this.campusModalError.set('Vui lòng nhập mã cơ sở (VD: CAU_GIAY, MY_DINH)');
        return;
      }

      this.isCampusSubmitting.set(true);
      this.campusModalError.set(null);

      const createReq: CreateCampusRequest = {
        code,
        name,
        address: this.formCampusAddress.trim() || undefined,
        phone: this.formCampusPhone.trim() || undefined,
        status: this.formCampusStatus
      };

      this.classroomService.createCampus(createReq).subscribe({
        next: res => {
          this.isCampusSubmitting.set(false);
          this.closeCampusModal();
          this.successMessage.set(`Tạo mới cơ sở "${res.data?.name}" thành công`);
          this.loadCampuses();
          this.loadStats();
        },
        error: err => {
          this.isCampusSubmitting.set(false);
          this.campusModalError.set(err.error?.message || 'Có lỗi xảy ra khi tạo mới cơ sở');
        }
      });
    } else {
      const id = this.selectedCampusId();
      if (!id) return;

      this.isCampusSubmitting.set(true);
      this.campusModalError.set(null);

      const updateReq: UpdateCampusRequest = {
        name,
        address: this.formCampusAddress.trim() || undefined,
        phone: this.formCampusPhone.trim() || undefined,
        status: this.formCampusStatus
      };

      this.classroomService.updateCampus(id, updateReq).subscribe({
        next: res => {
          this.isCampusSubmitting.set(false);
          this.closeCampusModal();
          this.successMessage.set(`Cập nhật cơ sở "${res.data?.name}" thành công`);
          this.loadCampuses();
          this.loadClassrooms();
        },
        error: err => {
          this.isCampusSubmitting.set(false);
          this.campusModalError.set(err.error?.message || 'Có lỗi xảy ra khi cập nhật cơ sở');
        }
      });
    }
  }

  openDeleteCampusModal(campus: CampusItem): void {
    this.campusToDelete.set(campus);
    this.deleteCampusError.set(null);
    this.isDeleteCampusModalOpen.set(true);
  }

  closeDeleteCampusModal(): void {
    this.campusToDelete.set(null);
    this.deleteCampusError.set(null);
    this.isDeleteCampusModalOpen.set(false);
  }

  confirmDeleteCampus(): void {
    const campus = this.campusToDelete();
    if (!campus) return;

    if (campus.classroomCount && campus.classroomCount > 0) {
      this.deleteCampusError.set(
        `Cơ sở này đang chứa ${campus.classroomCount} phòng học trực thuộc. Không thể xóa cơ sở khi còn phòng học!`
      );
      return;
    }

    this.isCampusDeleting.set(true);
    this.deleteCampusError.set(null);

    this.classroomService.deleteCampus(campus.id).subscribe({
      next: () => {
        this.isCampusDeleting.set(false);
        this.closeDeleteCampusModal();
        this.successMessage.set(`Đã xóa cơ sở "${campus.name}" thành công`);
        this.loadCampuses();
        this.loadStats();
      },
      error: err => {
        this.isCampusDeleting.set(false);
        this.deleteCampusError.set(err.error?.message || 'Không thể xóa cơ sở đào tạo');
      }
    });
  }

  // ==========================================
  // CLASSROOM METHODS
  // ==========================================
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
      filter.campus = this.campusFilter();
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
    const val = (event.target as HTMLSelectElement).value;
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
    const activeCampuses = this.campuses();
    this.formCampus = activeCampuses.length > 0 ? activeCampuses[0].code : 'CAU_GIAY';
    this.formRoomType = 'OFFLINE';
    this.formCapacity = 30;
    this.formStatus = 'AVAILABLE';
    this.selectedEquipment.clear();
    this.isModalOpen.set(true);
  }

  openCreateRoomForCampus(campusCode: string, event?: Event): void {
    if (event) event.stopPropagation();
    this.openCreateModal();
    this.formCampus = campusCode;
  }

  toggleCampusCollapse(campusCode: string): void {
    this.collapsedCampuses.update(map => ({
      ...map,
      [campusCode]: !map[campusCode]
    }));
  }

  toggleRoomStatus(room: Classroom, event?: Event): void {
    if (event) event.stopPropagation();
    const newStatus: ClassroomStatus = room.status === 'AVAILABLE' ? 'MAINTENANCE' : 'AVAILABLE';
    const request: UpdateClassroomRequest = {
      campus: room.campus,
      roomType: room.roomType,
      capacity: room.capacity,
      equipmentTags: room.equipmentTags || [],
      status: newStatus
    };

    this.classroomService.updateClassroom(room.id, request).subscribe({
      next: res => {
        if (res.code === 1000 && res.data) {
          this.classrooms.update(list => list.map(r => r.id === room.id ? res.data : r));
          this.loadStats();
          this.successMessage.set(`Đã đổi trạng thái phòng ${room.code} sang "${newStatus === 'AVAILABLE' ? 'Khả dụng' : 'Đang bảo trì'}"`);
          setTimeout(() => this.successMessage.set(null), 3000);
        }
      },
      error: err => {
        this.errorMessage.set(err?.error?.message || 'Không thể đổi trạng thái phòng học');
        setTimeout(() => this.errorMessage.set(null), 4000);
      }
    });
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

    if (!this.formCampus) {
      this.modalError.set('Vui lòng chọn cơ sở đào tạo');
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
          this.loadCampuses();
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
          this.loadCampuses();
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
        this.loadCampuses();
      },
      error: err => {
        this.isDeleting.set(false);
        this.errorMessage.set(err.error?.message || 'Không thể xóa phòng học');
      }
    });
  }

  readonly Math = Math;

  getCapacityPercent(capacity: number): number {
    return Math.min(100, Math.round((capacity / 50) * 100));
  }

  submitClassroomModal(): void {
    this.submitModal();
  }

  confirmDeleteClassroom(): void {
    this.confirmDelete();
  }

  getCampusLabel(campusCode?: string): string {
    if (!campusCode) return '';
    const found = this.campuses().find(c => c.code === campusCode);
    if (found) {
      return found.name;
    }
    switch (campusCode) {
      case 'CAU_GIAY':
        return 'Cơ sở Cầu Giấy';
      case 'BACH_KHOA':
        return 'Cơ sở Bách Khoa';
      default:
        return campusCode;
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
