import {ChangeDetectionStrategy, Component, OnInit, computed, inject, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {RouterLink} from '@angular/router';
import {ClassroomService} from '../../../core/services/classroom.service';
import {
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
import {TranslationService} from '../../../core/services/translation.service';
import {TranslatePipe} from '../../../core/pipes/translate.pipe';
import {forkJoin} from 'rxjs';

interface EquipmentOption {
  code: string;
  label: string;
}

import { AdminPageHeaderComponent } from '../../../shared/components/admin-page-header/admin-page-header.component';
import { AdminPageTemplateComponent } from '../../../shared/components/admin-page-template/admin-page-template.component';
import { AdminStatItem, AdminStatsSectionComponent } from '../../../shared/components/admin-stats-section/admin-stats-section.component';

@Component({
  selector: 'app-admin-classrooms',
  standalone: true,
  imports: [AdminPageHeaderComponent, AdminPageTemplateComponent, AdminStatsSectionComponent, CommonModule, FormsModule, RouterLink, TranslatePipe],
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
  private classroomLoadId = 0;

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
    const selectedCampus = this.campusFilter();
    const campusList = this.campuses().filter(campus => selectedCampus === 'ALL' || campus.code === selectedCampus);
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
  formCode = '';
  formCampus = 'CAU_GIAY';
  formRoomType: RoomType = 'OFFLINE';
  formCapacity = 30;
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
  readonly summaryItems = computed<AdminStatItem[]>(() => [
    { labelKey: 'admin.classroomManagement.campusCount', value: this.campuses().length, icon: 'campus', tone: 'primary' },
    { labelKey: 'admin.classroomManagement.roomCount', value: this.stats().totalRooms, icon: 'room', tone: 'success' },
    { labelKey: 'admin.classroomManagement.availableRooms', value: this.stats().availableRooms, icon: 'clock', tone: 'info' },
    { labelKey: 'admin.classroomManagement.capacity', value: this.stats().totalCapacity, icon: 'learners', tone: 'warning', unitKey: 'admin.classroomManagement.seatUnit' }
  ]);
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
  formCampusCode = '';
  formCampusName = '';
  formCampusAddress = '';
  formCampusPhone = '';
  formCampusStatus: 'ACTIVE' | 'INACTIVE' = 'ACTIVE';
  formCampusImageUrl = '';
  readonly campusImagePreview = signal<string | null>(null);
  readonly isCampusImageUploading = signal(false);

  // Modal Delete Campus
  readonly isDeleteCampusModalOpen = signal<boolean>(false);
  readonly campusToDelete = signal<CampusItem | null>(null);
  readonly isCampusDeleting = signal<boolean>(false);
  readonly deleteCampusError = signal<string | null>(null);

  // Standard Equipment List
  readonly availableEquipment: EquipmentOption[] = [
    {code: 'PROJECTOR', label: 'admin.classroomManagement.equipmentProjector'},
    {code: 'SOUND_SYSTEM', label: 'admin.classroomManagement.equipmentSound'},
    {code: 'AIR_CONDITIONER', label: 'admin.classroomManagement.equipmentAirConditioner'},
    {code: 'CAMERA_360', label: 'admin.classroomManagement.equipmentCamera'},
    {code: 'MIC_WIRELESS', label: 'admin.classroomManagement.equipmentMic'},
    {code: 'LIVEKIT_SERVER', label: 'admin.classroomManagement.equipmentLivekit'},
    {code: 'RECORDING_BOT', label: 'admin.classroomManagement.equipmentRecording'}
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
    this.formCampusImageUrl = '';
    this.campusImagePreview.set(null);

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
    this.formCampusImageUrl = campus.imageUrl || '';
    this.campusImagePreview.set(campus.imageUrl || null);

    this.isCampusModalOpen.set(true);
  }

  closeCampusModal(): void {
    this.isCampusModalOpen.set(false);
    this.campusModalError.set(null);
  }

  onCampusImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type) || file.size > 5 * 1024 * 1024) {
      this.campusModalError.set(this.translationService.translate('admin.classroomManagement.imageInvalid'));
      input.value = '';
      return;
    }

    this.campusModalError.set(null);
    this.isCampusImageUploading.set(true);
    const objectUrl = URL.createObjectURL(file);
    this.campusImagePreview.set(objectUrl);
    this.classroomService.uploadCampusImage(file).subscribe({
      next: response => {
        URL.revokeObjectURL(objectUrl);
        this.formCampusImageUrl = response.data || '';
        this.campusImagePreview.set(this.formCampusImageUrl || null);
        this.isCampusImageUploading.set(false);
        input.value = '';
      },
      error: error => {
        URL.revokeObjectURL(objectUrl);
        this.campusImagePreview.set(this.formCampusImageUrl || null);
        this.campusModalError.set(error.error?.message || this.translationService.translate('admin.classroomManagement.imageUploadError'));
        this.isCampusImageUploading.set(false);
        input.value = '';
      }
    });
  }

  removeCampusImage(): void {
    this.formCampusImageUrl = '';
    this.campusImagePreview.set(null);
  }

  getCampusImage(campusCode: string): string | null {
    return this.campuses().find(campus => campus.code === campusCode)?.imageUrl || null;
  }

  submitCampusModal(): void {
    const name = this.formCampusName.trim();
    if (!name) {
      this.campusModalError.set(this.translationService.translate('admin.classroomManagement.campusNameRequired'));
      return;
    }

    if (!this.isCampusEditing()) {
      const code = this.formCampusCode.trim().toUpperCase();
      if (!code) {
        this.campusModalError.set(this.translationService.translate('admin.classroomManagement.campusCodeRequired'));
        return;
      }

      this.isCampusSubmitting.set(true);
      this.campusModalError.set(null);

      const createReq: CreateCampusRequest = {
        code,
        name,
        address: this.formCampusAddress.trim() || undefined,
        phone: this.formCampusPhone.trim() || undefined,
        imageUrl: this.formCampusImageUrl,
        status: this.formCampusStatus
      };

      this.classroomService.createCampus(createReq).subscribe({
        next: res => {
          this.isCampusSubmitting.set(false);
          this.closeCampusModal();
          this.successMessage.set(this.translationService.translate('admin.classroomManagement.createCampusSuccess', {name: res.data?.name}));
          this.loadCampuses();
          this.loadStats();
        },
        error: err => {
          this.isCampusSubmitting.set(false);
          this.campusModalError.set(err.error?.message || this.translationService.translate('admin.classroomManagement.createCampusError'));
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
        imageUrl: this.formCampusImageUrl,
        status: this.formCampusStatus
      };

      this.classroomService.updateCampus(id, updateReq).subscribe({
        next: res => {
          this.isCampusSubmitting.set(false);
          this.closeCampusModal();
          this.successMessage.set(this.translationService.translate('admin.classroomManagement.updateCampusSuccess', {name: res.data?.name}));
          this.loadCampuses();
          this.loadClassrooms();
        },
        error: err => {
          this.isCampusSubmitting.set(false);
          this.campusModalError.set(err.error?.message || this.translationService.translate('admin.classroomManagement.updateCampusError'));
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
        this.successMessage.set(this.translationService.translate('admin.classroomManagement.deleteCampusSuccess', {name: campus.name}));
        this.loadCampuses();
        this.loadStats();
      },
      error: err => {
        this.isCampusDeleting.set(false);
        this.deleteCampusError.set(err.error?.message || this.translationService.translate('admin.classroomManagement.deleteCampusError'));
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
    const loadId = ++this.classroomLoadId;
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

    this.classroomService.getClassrooms(filter, 0, this.pageSize()).subscribe({
      next: res => {
        if (loadId !== this.classroomLoadId) return;
        if (res.code === 1000 && res.data) {
          this.totalElements.set(res.data.totalElements);
          this.totalPages.set(res.data.totalPages);
          if (res.data.totalPages > 1) {
            const remainingPages = Array.from({length: res.data.totalPages - 1}, (_, index) =>
              this.classroomService.getClassrooms(filter, index + 1, this.pageSize())
            );
            forkJoin(remainingPages).subscribe({
              next: pages => {
                if (loadId !== this.classroomLoadId) return;
                this.classrooms.set([
                  ...res.data!.content,
                  ...pages.flatMap(page => page.data?.content ?? [])
                ]);
                this.isLoading.set(false);
              },
              error: () => {
                if (loadId !== this.classroomLoadId) return;
                this.errorMessage.set(this.translationService.translate('admin.classroomManagement.loadRoomsError'));
                this.isLoading.set(false);
              }
            });
            return;
          }
          this.classrooms.set(res.data.content);
        }
        this.isLoading.set(false);
      },
      error: () => {
        if (loadId !== this.classroomLoadId) return;
        this.errorMessage.set(this.translationService.translate('admin.classroomManagement.loadRoomsError'));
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
          this.successMessage.set(this.translationService.translate('admin.classroomManagement.roomStatusSuccess', {
            code: room.code,
            status: this.translationService.translate(newStatus === 'AVAILABLE' ? 'admin.classroomManagement.available' : 'admin.classroomManagement.maintenance')
          }));
          setTimeout(() => this.successMessage.set(null), 3000);
        }
      },
      error: err => {
        this.errorMessage.set(err?.error?.message || this.translationService.translate('admin.classroomManagement.roomStatusError'));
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
      this.modalError.set(this.translationService.translate('admin.classroomManagement.roomCodeRequired'));
      return;
    }

    if (!this.formCampus) {
      this.modalError.set(this.translationService.translate('admin.classroomManagement.roomCampusRequired'));
      return;
    }

    if (this.formCapacity <= 0 || this.formCapacity > 500) {
      this.modalError.set(this.translationService.translate('admin.classroomManagement.roomCapacityRange'));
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
          this.successMessage.set(this.translationService.translate('admin.classroomManagement.updateRoomSuccess', {code: res.data?.code}));
          this.loadStats();
          this.loadClassrooms();
          this.loadCampuses();
        },
        error: err => {
          this.isSubmitting.set(false);
          this.modalError.set(err.error?.message || this.translationService.translate('admin.classroomManagement.updateRoomError'));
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
          this.successMessage.set(this.translationService.translate('admin.classroomManagement.createRoomSuccess', {code: res.data?.code}));
          this.loadStats();
          this.loadClassrooms();
          this.loadCampuses();
        },
        error: err => {
          this.isSubmitting.set(false);
          this.modalError.set(err.error?.message || this.translationService.translate('admin.classroomManagement.createRoomError'));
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
        this.successMessage.set(this.translationService.translate('admin.classroomManagement.deleteRoomSuccess', {code: room.code}));
        this.loadStats();
        this.loadClassrooms();
        this.loadCampuses();
      },
      error: err => {
        this.isDeleting.set(false);
        this.errorMessage.set(err.error?.message || this.translationService.translate('admin.classroomManagement.deleteRoomError'));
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
        return this.translationService.translate('admin.classroomManagement.campusCauGiayLabel');
      case 'BACH_KHOA':
        return this.translationService.translate('admin.classroomManagement.campusBachKhoaLabel');
      default:
        return campusCode;
    }
  }

  getRoomTypeLabel(type: RoomType): string {
    switch (type) {
      case 'OFFLINE':
        return this.translationService.translate('admin.classroomManagement.offline');
      case 'ONLINE':
        return this.translationService.translate('admin.classroomManagement.online');
      case 'HYBRID':
        return this.translationService.translate('admin.classroomManagement.hybrid');
      default:
        return type;
    }
  }

  getEquipmentLabel(code: string): string {
    const opt = this.availableEquipment.find(e => e.code === code);
    return opt ? this.translationService.translate(opt.label) : code;
  }

  clearAlerts(): void {
    this.successMessage.set(null);
    this.errorMessage.set(null);
  }
}
