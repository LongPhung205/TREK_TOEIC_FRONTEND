import {ChangeDetectionStrategy, Component, OnInit, inject, signal, computed} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, FormArray, Validators} from '@angular/forms';
import {ActivatedRoute, RouterLink} from '@angular/router';
import {HomeworkService} from '../../../core/services/homework.service';
import {TeacherService} from '../../../core/services/teacher.service';
import {UserStateService} from '../../../core/services/user-state.service';
import {
  HomeworkAssignment,
  HomeworkTestPartSelection,
  HomeworkSubmission,
  CreateHomeworkRequest,
  UpdateHomeworkRequest,
  GradeSubmissionRequest,
  AssignmentType,
  AssignmentStatus
} from '../../../core/models/homework.model';
import {TeacherClassSummary} from '../../../core/models/teacher.model';
import {TranslatePipe} from '../../../core/pipes/translate.pipe';
import {TranslationService} from '../../../core/services/translation.service';
import {ExamService} from '../../../core/services/exam.service';
import {ToeicTest} from '../../../core/models/exam.model';

@Component({
  selector: 'app-teacher-homework',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterLink, TranslatePipe],
  templateUrl: './teacher-homework.component.html',
  styleUrl: './teacher-homework.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TeacherHomeworkComponent implements OnInit {
  readonly activeClassTab: string = 'homework';
  readonly Math = Math;
  private readonly route = inject(ActivatedRoute);
  private readonly homeworkService = inject(HomeworkService);
  private readonly teacherService = inject(TeacherService);
  private readonly userState = inject(UserStateService);
  private readonly translationService = inject(TranslationService);
  private readonly examService = inject(ExamService);
  private readonly fb = inject(FormBuilder);

  readonly isAdmin = computed(() => this.userState.currentUser()?.role === 'ADMIN');
  readonly classId = signal<number>(0);
  readonly currentClass = signal<TeacherClassSummary | null>(null);
  readonly assignments = signal<HomeworkAssignment[]>([]);
  readonly selectedAssignment = signal<HomeworkAssignment | null>(null);

  // Submissions & Grading
  readonly submissions = signal<HomeworkSubmission[]>([]);
  readonly selectedSubmission = signal<HomeworkSubmission | null>(null);
  readonly submissionFilter = signal<string>('ALL');
  readonly submissionSearch = signal<string>('');

  // States
  readonly isLoadingAssignments = signal<boolean>(true);
  readonly isLoadingSubmissions = signal<boolean>(false);
  readonly isSavingGrade = signal<boolean>(false);
  readonly isSavingAssignment = signal<boolean>(false);
  readonly isUploadingFile = signal<boolean>(false);
  readonly selectedFileName = signal<string>('');
  readonly availableTests = signal<ToeicTest[]>([]);
  readonly availablePartsByTest = signal<Record<number, number[]>>({});
  readonly errorMessage = signal<string | null>(null);
  readonly toastMessage = signal<string | null>(null);

  // Grading Form
  gradeForm!: FormGroup;

  // Assignment Modal KH-M02
  readonly isAssignmentModalOpen = signal<boolean>(false);
  readonly editingAssignmentId = signal<number | null>(null);
  assignmentForm!: FormGroup;

  readonly filteredSubmissions = computed(() => {
    const list = this.submissions();
    const filter = this.submissionFilter();
    const query = this.submissionSearch().toLowerCase().trim();

    return list.filter((sub) => {
      const matchQuery =
        !query ||
        sub.studentName.toLowerCase().includes(query) ||
        sub.studentEmail.toLowerCase().includes(query);

      let matchFilter = true;
      if (filter === 'UNGRADED') {
        matchFilter = sub.status === 'SUBMITTED' || sub.status === 'LATE';
      } else if (filter === 'GRADED') {
        matchFilter = sub.status === 'GRADED';
      } else if (filter === 'LATE') {
        matchFilter = sub.status === 'LATE';
      }

      return matchQuery && matchFilter;
    });
  });

  ngOnInit(): void {
    this.initForms();
    const idParam = this.route.snapshot.paramMap.get('id');
    if (idParam) {
      const id = parseInt(idParam, 10);
      this.classId.set(id);
      this.loadClassInfo(id);
      this.loadAssignments(id);
      this.loadAvailableTests();
    }
  }

  private initForms(): void {
    this.assignmentForm = this.fb.group({
      lessonNumber: [1, [Validators.required, Validators.min(1), Validators.max(24)]],
      title: ['', [Validators.required, Validators.minLength(3)]],
      description: [''],
      assignmentType: ['MIXED', Validators.required],
      deadline: [''],
      maxScore: [100, [Validators.required, Validators.min(1)]],
      status: ['DRAFT', Validators.required],
      resourceUrls: [''],
      testId: [null],
      testParts: this.fb.array([])
    });

    this.gradeForm = this.fb.group({
      score: [null, [Validators.required, Validators.min(0)]],
      teacherFeedback: ['']
    });
  }

  get testPartsArray(): FormArray {
    return this.assignmentForm.get('testParts') as FormArray;
  }

  addTestPart(testId: number | null = null, partNumber: number | null = null): void {
    this.testPartsArray.push(this.fb.group({testId: [testId], partNumber: [partNumber]}));
    if (testId) this.loadPartsForTest(testId);
  }

  removeTestPart(index: number): void {
    this.testPartsArray.removeAt(index);
  }

  onTestPartTestChanged(index: number, value: string): void {
    const testId = value ? Number(value) : null;
    this.testPartsArray.at(index).patchValue({testId, partNumber: null});
    if (testId) this.loadPartsForTest(testId);
  }

  private loadPartsForTest(testId: number): void {
    if (this.availablePartsByTest()[testId]) return;
    this.examService.getTestDetail(testId).subscribe({
      next: response => {
        const parts = [...new Set((response.data?.questions || []).map(item => item.question?.partNumber).filter((part): part is number => Number.isInteger(part)))].sort((a, b) => a - b);
        this.availablePartsByTest.update(current => ({...current, [testId]: parts}));
      },
      error: () => this.availablePartsByTest.update(current => ({...current, [testId]: []}))
    });
  }

  partsForTest(testId: number | null): number[] {
    return testId ? (this.availablePartsByTest()[testId] || []) : [];
  }

  hasValidSelectedTestParts(): boolean {
    return (this.testPartsArray?.value || []).some((item: any) => !!item.testId && !!item.partNumber);
  }

  private loadAvailableTests(): void {
    this.examService.getTests('PUBLISHED', 'ALL', undefined, undefined, 0, 100).subscribe({
      next: response => this.availableTests.set(response.data?.content || []),
      error: () => this.availableTests.set([])
    });
  }

  loadClassInfo(classId: number): void {
    this.teacherService.getTeacherClasses().subscribe({
      next: (res) => {
        const found = res.data?.find((c) => c.classId === classId);
        if (found) {
          this.currentClass.set(found);
        }
      },
      error: () => {
      }
    });
  }

  loadAssignments(classId: number): void {
    this.isLoadingAssignments.set(true);
    this.errorMessage.set(null);

    this.homeworkService.getAssignments(classId).subscribe({
      next: (res) => {
        const list = res.data || [];
        this.assignments.set(list);
        this.isLoadingAssignments.set(false);

        if (list.length > 0 && !this.selectedAssignment()) {
          this.selectAssignment(list[0]);
        }
      },
      error: (err) => {
        this.errorMessage.set(err.error?.message || 'Không thể tải danh sách bài tập');
        this.isLoadingAssignments.set(false);
      }
    });
  }

  selectAssignment(assignment: HomeworkAssignment): void {
    this.selectedAssignment.set(assignment);
    this.selectedSubmission.set(null);
    this.loadSubmissions(this.classId(), assignment.id);
  }

  loadSubmissions(classId: number, homeworkId: number): void {
    this.isLoadingSubmissions.set(true);
    this.homeworkService.getSubmissions(classId, homeworkId).subscribe({
      next: (res) => {
        const list = res.data || [];
        this.submissions.set(list);
        this.isLoadingSubmissions.set(false);
        if (list.length > 0) {
          this.selectSubmission(list[0]);
        }
      },
      error: () => {
        this.isLoadingSubmissions.set(false);
      }
    });
  }

  selectSubmission(sub: HomeworkSubmission): void {
    this.selectedSubmission.set(sub);
    this.gradeForm.patchValue({
      score: sub.score !== undefined && sub.score !== null ? sub.score : null,
      teacherFeedback: sub.teacherFeedback || ''
    });
  }

  setQuickScore(score: number): void {
    this.gradeForm.patchValue({score});
  }

  saveGrade(): void {
    const sub = this.selectedSubmission();
    if (!sub || this.gradeForm.invalid) {
      this.gradeForm.markAllAsTouched();
      return;
    }

    this.isSavingGrade.set(true);
    const classId = this.classId();
    const val = this.gradeForm.value;

    const request: GradeSubmissionRequest = {
      score: val.score,
      teacherFeedback: val.teacherFeedback
    };

    this.homeworkService.gradeSubmission(classId, sub.id, request).subscribe({
      next: (res) => {
        this.isSavingGrade.set(false);
        this.showToast(`Đã lưu điểm cho học viên ${sub.studentName}`);

        // Update submission in list
        const updated = this.submissions().map((item) =>
          item.id === sub.id ? {...res.data} : item
        );
        this.submissions.set(updated);
        this.selectedSubmission.set(res.data);

        // Refresh assignment to update graded counts
        const assign = this.selectedAssignment();
        if (assign) {
          this.loadAssignments(classId);
        }
      },
      error: (err) => {
        this.isSavingGrade.set(false);
        this.showToast(err.error?.message || 'Không thể lưu điểm bài tập');
      }
    });
  }

  openCreateAssignmentModal(): void {
    this.editingAssignmentId.set(null);
    this.selectedFileName.set('');
    this.assignmentForm.reset({
      lessonNumber: this.assignments().length + 1 <= 24 ? this.assignments().length + 1 : 1,
      title: '',
      description: '',
      assignmentType: 'MIXED',
      deadline: '',
      maxScore: 100,
      status: 'PUBLISHED',
      resourceUrls: '',
      testId: null
    });
    this.testPartsArray.clear();
    this.isAssignmentModalOpen.set(true);
  }

  openEditAssignmentModal(assign: HomeworkAssignment): void {
    this.editingAssignmentId.set(assign.id);
    this.selectedFileName.set(assign.resourceUrls ? this.fileNameFromUrl(assign.resourceUrls) : '');
    this.assignmentForm.patchValue({
      lessonNumber: assign.lessonNumber,
      title: assign.title,
      description: assign.description || '',
      assignmentType: assign.assignmentType,
      deadline: assign.deadline ? assign.deadline.substring(0, 16) : '',
      maxScore: assign.maxScore,
      status: assign.status,
      resourceUrls: assign.resourceUrls || '',
      testId: assign.testParts?.length ? null : (assign.testId || null)
    });
    this.testPartsArray.clear();
    (assign.testParts || []).forEach(selection => this.addTestPart(selection.testId, selection.partNumber));
    this.isAssignmentModalOpen.set(true);
  }

  closeAssignmentModal(): void {
    this.isAssignmentModalOpen.set(false);
    this.editingAssignmentId.set(null);
    this.selectedFileName.set('');
  }

  onAssignmentFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.isUploadingFile.set(true);
    this.homeworkService.uploadMaterial(this.classId(), file).subscribe({
      next: (res) => {
        this.assignmentForm.patchValue({resourceUrls: res.data || '', testId: null});
        this.selectedFileName.set(file.name);
        this.isUploadingFile.set(false);
      },
      error: (err) => {
        this.isUploadingFile.set(false);
        this.showToast(err.error?.message || this.translationService.translate('teacher.materialUploadFailed'));
      }
    });
    input.value = '';
  }

  private fileNameFromUrl(url: string): string {
    try {
      return decodeURIComponent(url.split('/').pop()?.split('?')[0] || url);
    } catch {
      return url;
    }
  }

  saveAssignment(): void {
    const selectedParts = this.testPartsArray.value as HomeworkTestPartSelection[];
    const hasValidParts = selectedParts.some(selection => !!selection.testId && !!selection.partNumber);
    if (!this.editingAssignmentId() && !this.assignmentForm.value.resourceUrls && !this.assignmentForm.value.testId && !hasValidParts) {
      this.showToast('Chọn ít nhất một Part từ thư viện đề hoặc tải tệp bài tập lên trước khi lưu.');
      return;
    }
    if (this.isUploadingFile()) return;
    if (this.assignmentForm.invalid) {
      this.assignmentForm.markAllAsTouched();
      return;
    }

    this.isSavingAssignment.set(true);
    const classId = this.classId();
    const val = this.assignmentForm.value;
    const editingId = this.editingAssignmentId();

    if (editingId) {
      const updateReq: UpdateHomeworkRequest = {
        title: val.title,
        description: val.description,
        assignmentType: val.assignmentType as AssignmentType,
        deadline: val.deadline ? val.deadline : undefined,
        maxScore: val.maxScore,
        status: val.status as AssignmentStatus,
        resourceUrls: val.resourceUrls,
        testId: selectedParts[0]?.testId || (val.testId ? Number(val.testId) : undefined),
        testParts: selectedParts.filter(selection => selection.testId && selection.partNumber)
      };

      this.homeworkService.updateAssignment(classId, editingId, updateReq).subscribe({
        next: () => {
          this.isSavingAssignment.set(false);
          this.closeAssignmentModal();
          this.showToast('Cập nhật bài tập thành công');
          this.loadAssignments(classId);
        },
        error: (err) => {
          this.isSavingAssignment.set(false);
          this.showToast(err.error?.message || 'Lỗi khi cập nhật bài tập');
        }
      });
    } else {
      const createReq: CreateHomeworkRequest = {
        lessonNumber: val.lessonNumber,
        title: val.title,
        description: val.description,
        assignmentType: val.assignmentType as AssignmentType,
        deadline: val.deadline ? val.deadline : undefined,
        maxScore: val.maxScore,
        status: val.status as AssignmentStatus,
        resourceUrls: val.resourceUrls,
        testId: selectedParts[0]?.testId || (val.testId ? Number(val.testId) : undefined),
        testParts: selectedParts.filter(selection => selection.testId && selection.partNumber)
      };

      this.homeworkService.createAssignment(classId, createReq).subscribe({
        next: () => {
          this.isSavingAssignment.set(false);
          this.closeAssignmentModal();
          this.showToast('Thêm bài tập mới thành công');
          this.loadAssignments(classId);
        },
        error: (err) => {
          this.isSavingAssignment.set(false);
          this.showToast(err.error?.message || 'Lỗi khi tạo bài tập');
        }
      });
    }
  }

  deleteAssignment(assign: HomeworkAssignment): void {
    if (!confirm(`Bạn có chắc muốn xóa bài tập Buổi ${assign.lessonNumber}: ${assign.title}?`)) {
      return;
    }

    this.homeworkService.deleteAssignment(this.classId(), assign.id).subscribe({
      next: () => {
        this.showToast(`Đã xóa bài tập Buổi ${assign.lessonNumber}`);
        this.loadAssignments(this.classId());
      },
      error: (err) => {
        this.showToast(err.error?.message || 'Không thể xóa bài tập');
      }
    });
  }

  private showToast(msg: string): void {
    this.toastMessage.set(msg);
    setTimeout(() => {
      this.toastMessage.set(null);
    }, 3500);
  }
}
