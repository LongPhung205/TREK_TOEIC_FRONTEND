export type Campus = string;
export type RoomType = 'OFFLINE' | 'ONLINE' | 'HYBRID';
export type ClassroomStatus = 'AVAILABLE' | 'MAINTENANCE';

export interface CampusItem {
  id: number;
  code: string;
  name: string;
  address?: string;
  phone?: string;
  imageUrl?: string;
  status: 'ACTIVE' | 'INACTIVE';
  classroomCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateCampusRequest {
  code: string;
  name: string;
  address?: string;
  phone?: string;
  imageUrl?: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface UpdateCampusRequest {
  name: string;
  address?: string;
  phone?: string;
  imageUrl?: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface Classroom {
  id: number;
  code: string;
  campus: Campus;
  roomType: RoomType;
  capacity: number;
  equipmentTags: string[];
  status: ClassroomStatus;
  createdAt?: string;
  updatedAt?: string;
}

export interface ClassroomStats {
  totalRooms: number;
  availableRooms: number;
  maintenanceRooms: number;
  totalCapacity: number;
}

export interface CreateClassroomRequest {
  code: string;
  campus: Campus;
  roomType: RoomType;
  capacity: number;
  equipmentTags: string[];
}

export interface UpdateClassroomRequest {
  campus: Campus;
  roomType: RoomType;
  capacity: number;
  equipmentTags: string[];
  status: ClassroomStatus;
}

export interface ClassroomFilter {
  keyword?: string;
  campus?: Campus;
  roomType?: RoomType;
  status?: ClassroomStatus;
  minCapacity?: number;
}
