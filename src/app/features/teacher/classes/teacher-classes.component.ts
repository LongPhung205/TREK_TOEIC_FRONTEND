import {ChangeDetectionStrategy, Component, OnInit, computed, inject, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {RouterLink} from '@angular/router';
import {TeacherService} from '../../../core/services/teacher.service';
import {UserStateService} from '../../../core/services/user-state.service';
import {TeacherClassSummary} from '../../../core/models/teacher.model';
import {AttendanceService} from '../../../core/services/attendance.service';
import {AtRiskStudent} from '../../../core/models/attendance.model';
import {forkJoin, of} from 'rxjs';
import {catchError} from 'rxjs/operators';
import {TranslatePipe} from '../../../core/pipes/translate.pipe';
import {AdminPageHeaderComponent} from '../../../shared/components/admin-page-header/admin-page-header.component';
import {AdminPageTemplateComponent} from '../../../shared/components/admin-page-template/admin-page-template.component';
import {AdminPaginationComponent} from '../../../shared/components/admin-pagination/admin-pagination.component';
import {AdminStatItem, AdminStatsSectionComponent} from '../../../shared/components/admin-stats-section/admin-stats-section.component';

@Component({
  selector: 'app-teacher-classes',
  standalone: true,
  imports: [CommonModule, RouterLink, TranslatePipe, AdminPageHeaderComponent, AdminPageTemplateComponent,
    AdminPaginationComponent, AdminStatsSectionComponent],
  template: `
    <div class="teacher-classes-page">
      <app-admin-page-template>
        <app-admin-page-header admin-page-header
          [headerTitle]="'teacher.classesTitle' | translate"
          [headerSubtitle]="'teacher.classesSubtitle' | translate"
          headerIcon="groups"
          [breadcrumbLink]="isAdmin() ? '/admin' : '/teacher'"
          [breadcrumbLinkLabel]="'teacher.dashboard' | translate"
          [breadcrumbLabel]="'teacher.classesTitle' | translate"/>

      @if (!isLoading()) {
        <app-admin-stats-section admin-page-stats [items]="classStatItems()" [ariaLabel]="'teacher.classesTitle' | translate"/>
      }

      @if (isLoading()) {
        <div class="loading-state" role="status" admin-page-content><span class="spinner"></span><span>{{ 'common.loading' | translate }}</span></div>
      } @else {
        <section class="classes-workspace" admin-page-content>
          <nav class="classes-tabs" [attr.aria-label]="'teacher.classesTitle' | translate">
            <a class="tab active" [routerLink]="isAdmin() ? '/admin/classes' : '/teacher/classes'"><span class="material-symbols-outlined" aria-hidden="true">format_list_bulleted</span>{{ 'teacher.classesTabList' | translate }}</a>
            <span class="tab-summary">{{ classes().length }} {{ 'teacher.classesTabCount' | translate }}</span>
          </nav>

          <div class="class-toolbar">
            <label class="search-box"><span class="material-symbols-outlined" aria-hidden="true">search</span><input type="search" [placeholder]="'teacher.classesSearch' | translate" [value]="searchTerm()" (input)="setSearch($event)" /></label>
            <label class="select-box"><span class="sr-only">{{ 'teacher.classesFilterCourse' | translate }}</span><select [value]="courseFilter()" (change)="setCourse($event)"><option value="ALL">{{ 'teacher.classesAllCourses' | translate }}</option>@for (course of courses(); track course) { <option [value]="course">{{ course }}</option> }</select><span class="material-symbols-outlined" aria-hidden="true">expand_more</span></label>
            <label class="select-box"><span class="sr-only">{{ 'teacher.classesFilterStatus' | translate }}</span><select [value]="statusFilter()" (change)="setStatus($event)"><option value="ALL">{{ 'teacher.classesAllStatuses' | translate }}</option><option value="OPEN">{{ 'teacher.classStatusOpen' | translate }}</option><option value="IN_PROGRESS">{{ 'teacher.classStatusInProgress' | translate }}</option><option value="FULL">{{ 'teacher.classStatusFull' | translate }}</option><option value="CLOSED">{{ 'teacher.classStatusClosed' | translate }}</option></select><span class="material-symbols-outlined" aria-hidden="true">expand_more</span></label>
            <div class="view-switch" role="group" [attr.aria-label]="'teacher.classesViewMode' | translate"><button type="button" [class.selected]="viewMode() === 'grid'" (click)="viewMode.set('grid')" [attr.aria-label]="'teacher.classesGridView' | translate"><span class="material-symbols-outlined">grid_view</span></button><button type="button" [class.selected]="viewMode() === 'list'" (click)="viewMode.set('list')" [attr.aria-label]="'teacher.classesListView' | translate"><span class="material-symbols-outlined">view_list</span></button></div>
          </div>

          @if (filteredClasses().length === 0) {
            <div class="empty-state"><span class="material-symbols-outlined" aria-hidden="true">search_off</span><strong>{{ 'teacher.classesEmptyTitle' | translate }}</strong><span>{{ 'teacher.classesEmptyHint' | translate }}</span></div>
          } @else if (viewMode() === 'list') {
            <div class="table-scroll"><table class="classes-table"><thead><tr><th>#</th><th>{{ 'teacher.classesCode' | translate }}</th><th>{{ 'teacher.classesName' | translate }}</th><th>{{ 'teacher.courseColumn' | translate }}</th><th>{{ 'teacher.studentsColumn' | translate }}</th><th>{{ 'teacher.classesProgress' | translate }}</th><th>{{ 'teacher.classesAtRisk' | translate }}</th><th>{{ 'teacher.classesStatus' | translate }}</th><th>{{ 'teacher.actionsColumn' | translate }}</th></tr></thead><tbody>
              @for (c of pagedClasses(); track c.classId; let i = $index) {
                <tr><td class="row-number">{{ (page() - 1) * pageSize() + i + 1 }}</td><td><span class="class-course-image" [title]="c.courseTitle || c.className">@if (c.bannerUrl) {<img [src]="c.bannerUrl" [alt]="c.courseTitle || c.className" loading="lazy"/>} @else {<span class="material-symbols-outlined course-image-fallback" aria-hidden="true">menu_book</span>}</span></td><td><a class="class-name-link" [routerLink]="classRoute(c.classId, 'roster')"><strong>{{ c.className }}</strong><small>{{ c.targetScore ? ('teacher.targetScore' | translate) + ' ' + c.targetScore + '+' : c.learningFormat === 'ONLINE' ? ('teacher.learningFormatOnline' | translate) : ('teacher.learningFormatOffline' | translate) }}</small></a></td><td><span class="course-pill">{{ c.courseTitle || ('teacher.courseFallback' | translate) }}</span></td><td>{{ c.currentStudents }}<small class="capacity-total">/ {{ c.maxStudents }}</small></td><td><div class="table-progress"><div class="bar-track"><span [style.width.%]="c.progressPercent" [class.progress-high]="c.progressPercent >= 70" [class.progress-low]="c.progressPercent < 40"></span></div><strong>{{ c.progressPercent }}%</strong></div></td><td><a class="risk-pill" [routerLink]="classRoute(c.classId, 'roster')" [attr.aria-label]="'teacher.classesAtRisk' | translate"><span class="material-symbols-outlined" aria-hidden="true">notifications</span>{{ riskCountForClass(c.classId) }}</a></td><td><span class="status-pill" [class]="'status-pill status-' + c.status.toLowerCase()"><i></i>{{ statusKey(c.status) | translate }}</span></td><td><div class="row-actions"><a [routerLink]="classRoute(c.classId, 'roster')" [title]="'teacher.viewStudents' | translate" [attr.aria-label]="'teacher.viewStudents' | translate"><span class="material-symbols-outlined" aria-hidden="true">groups</span></a></div></td></tr>
              }
            </tbody></table></div>
          } @else {
            <div class="class-grid">@for (c of pagedClasses(); track c.classId) {<article class="class-tile"><div class="tile-top"><span class="class-course-image" [title]="c.courseTitle || c.className">@if (c.bannerUrl) {<img [src]="c.bannerUrl" [alt]="c.courseTitle || c.className" loading="lazy"/>} @else {<span class="material-symbols-outlined course-image-fallback" aria-hidden="true">menu_book</span>}</span><span class="status-pill" [class]="'status-pill status-' + c.status.toLowerCase()"><i></i>{{ statusKey(c.status) | translate }}</span></div><a class="class-name-link" [routerLink]="classRoute(c.classId, 'roster')"><strong>{{ c.className }}</strong><small>{{ c.courseTitle || ('teacher.courseFallback' | translate) }}</small></a><div class="tile-stats"><span><strong>{{ c.currentStudents }}/{{ c.maxStudents }}</strong>{{ 'teacher.studentsColumn' | translate }}</span><span><strong>{{ c.progressPercent }}%</strong>{{ 'teacher.classesProgress' | translate }}</span><span><strong>{{ riskCountForClass(c.classId) }}</strong>{{ 'teacher.classesAtRisk' | translate }}</span></div><div class="table-progress"><div class="bar-track"><span [style.width.%]="c.progressPercent"></span></div><strong>{{ c.progressPercent }}%</strong></div><div class="tile-actions"><a [routerLink]="classRoute(c.classId, 'roster')"><span class="material-symbols-outlined" aria-hidden="true">groups</span>{{ 'teacher.viewStudents' | translate }}</a></div></article>}</div>
          }

        </section>
      }
      @if (!isLoading()) {
        <app-admin-pagination admin-page-footer
          [currentPage]="page() - 1" [totalPages]="pageCount()"
          [previousLabel]="'teacher.classesPreviousPage' | translate"
          [nextLabel]="'teacher.classesNextPage' | translate"
          (pageChange)="changePage($event + 1)">
          {{ 'teacher.classesShowing' | translate:{from: filteredClasses().length ? (page() - 1) * pageSize() + 1 : 0, to: min(page() * pageSize(), filteredClasses().length), total: filteredClasses().length} }}
          <select admin-pagination-size [value]="pageSize()" (change)="setPageSize($event)" [attr.aria-label]="'teacher.classesPageSize' | translate"><option value="10">10 / {{ 'teacher.classesPerPage' | translate }}</option><option value="20">20 / {{ 'teacher.classesPerPage' | translate }}</option><option value="50">50 / {{ 'teacher.classesPerPage' | translate }}</option></select>
        </app-admin-pagination>
      }
      </app-admin-page-template>
    </div>
  `,
  styles: [`
    :host { display: block; color: #10234c; }
    .teacher-classes-page { max-width: 1440px; margin: 0 auto; display: grid; gap: 14px; }
    .classes-hero { position: relative; display: flex; min-height: 108px; align-items: center; overflow: hidden; padding: 18px 24px; border: 1px solid #d8e9ff; border-radius: 14px; background: linear-gradient(110deg,#e7f2ff 0%,#cce5ff 55%,#d7edff 100%); }
    .hero-copy { position: relative; z-index: 1; }.hero-copy h1 { margin: 0; color: #101c52; font-size: clamp(1.2rem,2vw,1.55rem); font-weight: 850; letter-spacing: -.03em; }.hero-copy p { margin: 6px 0 0; color: #31496d; font-size: .82rem; }.hero-icon { display: inline-block; margin-right: 8px; color: #2780ee; font-size: 25px; vertical-align: middle; }.hero-art { position: absolute; right: 6%; bottom: -17px; display: flex; align-items: end; gap: 5px; color: #2785e8; opacity: .32; transform: rotate(-5deg); }.hero-art span:nth-child(1) { font-size: 85px; }.hero-art span:nth-child(2) { font-size: 66px; color: #164a91; }.hero-art span:nth-child(3) { font-size: 55px; color: #31a897; }
    .class-kpis { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: 12px; }.kpi-card { display: flex; min-width: 0; min-height: 74px; align-items: center; gap: 12px; padding: 12px 15px; border: 1px solid #dce8f6; border-radius: 12px; background: linear-gradient(145deg,#fff,#f0f6ff); box-shadow: 0 3px 8px rgba(45,89,148,.08); }.kpi-icon { display: grid; width: 44px; height: 44px; flex: 0 0 44px; place-items: center; border-radius: 11px; background: #e3efff; color: #1474ef; font-size: 26px; }.kpi-card>div { display: grid; min-width: 0; gap: 2px; }.kpi-card strong { color: #101945; font-size: 1.45rem; font-weight: 850; line-height: 1.05; }.kpi-card>div>span { color: #263753; font-size: .72rem; }.kpi-green .kpi-icon { background: #def8eb; color: #08a750; }.kpi-mint .kpi-icon { background: #e0f7ef; color: #13a864; }.kpi-red { background: linear-gradient(145deg,#fff,#fff0f1); }.kpi-red .kpi-icon { background: #ffe0e4; color: #ec314a; }.kpi-red strong { color: #bf182f; }
    .classes-workspace { overflow: hidden; border: 1px solid #d9e4f2; border-radius: 13px; background: #fff; box-shadow: 0 5px 18px rgba(28,69,121,.07); }.classes-tabs { display: flex; min-height: 50px; align-items: stretch; gap: 8px; padding: 0 14px; border-bottom: 1px solid #e6edf5; }.tab { display: inline-flex; align-items: center; gap: 7px; padding: 0 9px; border-bottom: 3px solid transparent; color: #384b6a; font-size: .76rem; font-weight: 650; text-decoration: none; }.tab .material-symbols-outlined { color: #677992; font-size: 19px; }.tab.active { border-color: #1476f5; color: #123d8f; }.tab.active .material-symbols-outlined { color: #1476f5; }.tab-summary { display: none; margin-left: auto; align-items: center; color: #66768d; font-size: .7rem; }
    .class-toolbar { display: flex; align-items: center; gap: 10px; padding: 10px 12px; }.search-box,.select-box { display: flex; min-height: 36px; align-items: center; gap: 8px; padding: 0 10px; border: 1px solid #d7e0ed; border-radius: 7px; background: #fff; color: #596d89; }.search-box { width: min(260px,28%); }.search-box .material-symbols-outlined { font-size: 18px; }.search-box input,.select-box select { width: 100%; min-width: 0; border: 0; outline: 0; background: transparent; color: #344663; font: inherit; font-size: .68rem; }.select-box { width: 170px; }.select-box select { appearance: none; cursor: pointer; }.select-box>.material-symbols-outlined { pointer-events: none; font-size: 18px; }.view-switch { display: flex; gap: 3px; margin-left: auto; padding: 3px; border: 1px solid #e0e8f3; border-radius: 7px; background: #f8faff; }.view-switch button { display: grid; width: 29px; height: 27px; place-items: center; border: 0; border-radius: 5px; background: transparent; color: #71819a; cursor: pointer; }.view-switch button.selected { background: #e2efff; color: #176ef0; }.view-switch .material-symbols-outlined { font-size: 18px; }
    .table-scroll { overflow-x: auto; padding: 0 8px; }.classes-table { width: 100%; border-collapse: separate; border-spacing: 0; font-size: .68rem; }.classes-table th { padding: 10px 8px; background: #edf3fc; color: #14264b; font-size: .62rem; font-weight: 800; text-align: left; white-space: nowrap; }.classes-table th:first-child { border-radius: 8px 0 0 0; }.classes-table th:last-child { border-radius: 0 8px 0 0; }.classes-table td { padding: 8px; border-bottom: 1px solid #edf1f7; color: #253652; white-space: nowrap; }.classes-table tbody tr:hover { background: #f7faff; }.row-number { width: 36px; text-align: center; }.class-course-image { display: inline-grid; width: 58px; height: 38px; overflow: hidden; place-items: center; border: 1px solid #dbe6f4; border-radius: 7px; background: linear-gradient(145deg,#e8f2ff,#d6e7ff); } .class-course-image img { width: 100%; height: 100%; object-fit: cover; } .course-image-fallback { color: #3973b9; font-size: 22px; } .class-grid .class-course-image { width: 92px; height: 56px; border-radius: 9px; }.class-name-link { display: grid; max-width: 205px; gap: 3px; color: #1c2b49; text-decoration: none; }.class-name-link:hover strong { color: #176ef0; }.class-name-link strong { overflow: hidden; text-overflow: ellipsis; }.class-name-link small,.capacity-total { color: #74829a; font-size: .6rem; }.course-pill { display: inline-block; max-width: 130px; overflow: hidden; padding: 4px 8px; border-radius: 5px; background: #eef3ff; color: #365388; text-overflow: ellipsis; }.table-progress { display: flex; min-width: 95px; align-items: center; gap: 7px; }.table-progress .bar-track { width: 68px; height: 7px; overflow: hidden; border-radius: 99px; background: #e8eef6; }.bar-track span { display: block; height: 100%; border-radius: inherit; background: #16c47f; }.bar-track span.progress-low { background: #ffa632; }.bar-track span.progress-high { background: #17bd76; }.table-progress strong { font-size: .62rem; }.risk-pill { display: inline-flex; align-items: center; gap: 4px; padding: 4px 8px; border-radius: 999px; background: #fff0f1; color: #d52b42; font-size: .65rem; font-weight: 750; text-decoration: none; }.risk-pill .material-symbols-outlined { font-size: 15px; }.status-pill { display: inline-flex; align-items: center; gap: 5px; padding: 5px 9px; border-radius: 99px; background: #edf1f6; color: #52627b; font-size: .62rem; font-weight: 700; }.status-pill i { width: 7px; height: 7px; border-radius: 50%; background: #8391a5; }.status-in_progress,.status-open { background: #e1f8eb; color: #12834a; }.status-in_progress i,.status-open i { background: #18b666; }.status-full { background: #fff4df; color: #aa6a0a; }.status-full i { background: #f2a51f; }.row-actions { display: flex; gap: 4px; }.row-actions a { display: grid; width: 28px; height: 28px; place-items: center; border-radius: 6px; background: #eaf2ff; color: #1471e9; text-decoration: none; }.row-actions a:hover { background: #d4e6ff; }.row-actions .material-symbols-outlined { font-size: 17px; }
    .table-footer { display: flex; min-height: 53px; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 12px; color: #596a84; font-size: .68rem; }.pagination { display: flex; align-items: center; gap: 6px; }.pagination button { display: grid; width: 30px; height: 29px; place-items: center; border: 1px solid #dde5f0; border-radius: 6px; background: #fff; color: #37516f; cursor: pointer; }.pagination button:disabled { opacity: .45; cursor: default; }.pagination select { margin-left: 7px; padding: 6px 7px; border: 1px solid #dce4ef; border-radius: 6px; background: #fff; color: #243a5a; font-size: .65rem; }.empty-state,.loading-state { display: grid; min-height: 210px; place-content: center; justify-items: center; gap: 9px; color: #718099; font-size: .8rem; }.empty-state .material-symbols-outlined { color: #92a6c0; font-size: 36px; }.empty-state strong { color: #263958; }.spinner { width: 34px; height: 34px; border: 3px solid #e4ecf6; border-top-color: #3184ed; border-radius: 50%; animation: spin .8s linear infinite; }.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; }
    .class-grid { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 12px; padding: 2px 12px 12px; }.class-tile { display: grid; gap: 12px; padding: 14px; border: 1px solid #e2eaf4; border-radius: 10px; }.tile-top { display: flex; justify-content: space-between; }.tile-stats { display: flex; justify-content: space-between; color: #74829a; font-size: .65rem; }.tile-stats span { display: grid; gap: 3px; }.tile-stats strong { color: #203758; font-size: .85rem; }.tile-actions { display: flex; gap: 8px; }.tile-actions a { color: #176ef0; font-size: .65rem; font-weight: 700; text-decoration: none; }
    .classes-workspace { border: 0; border-radius: 0; box-shadow: none; overflow: visible; }
    select[admin-pagination-size] { margin-right: 10px; padding: 6px 7px; border: 1px solid #dce4ef; border-radius: 6px; background: #fff; color: #243a5a; font-size: .68rem; }
    @keyframes spin { to { transform: rotate(360deg); } }
    @media (max-width: 900px) { .class-kpis { grid-template-columns: repeat(2,minmax(0,1fr)); }.classes-table { min-width: 900px; }.class-grid { grid-template-columns: repeat(2,minmax(0,1fr)); } }
    @media (max-width: 620px) { .teacher-classes-page { gap: 10px; }.classes-hero { min-height: 94px; padding: 14px; }.hero-copy p { max-width: 72%; font-size: .7rem; }.hero-art { right: -2%; opacity: .22; }.hero-art span:nth-child(1) { font-size: 65px; }.hero-art span:nth-child(2) { font-size: 50px; }.class-kpis { gap: 8px; }.kpi-card { min-height: 66px; gap: 8px; padding: 9px; }.kpi-icon { width: 35px; height: 35px; flex-basis: 35px; font-size: 21px; }.kpi-card strong { font-size: 1.2rem; }.kpi-card>div>span { font-size: .62rem; }.classes-tabs { gap: 3px; padding: 0 7px; }.tab { gap: 4px; padding: 0 6px; font-size: .65rem; }.tab .material-symbols-outlined { font-size: 17px; }.tab-summary { display: none; }.class-toolbar { flex-wrap: wrap; gap: 7px; padding: 9px; }.search-box { width: 100%; }.select-box { flex: 1; width: auto; }.view-switch { margin-left: 0; }.table-footer { align-items: flex-start; flex-direction: column; }.pagination { width: 100%; justify-content: flex-end; }.class-grid { grid-template-columns: 1fr; }.classes-table { min-width: 900px; } }
    .teacher-classes-page { max-width: none; margin: -1.5rem; display: block; }
    :host ::ng-deep app-admin-page-header [admin-page-header-content] { max-width: none !important; }
    @media (max-width: 768px) { .teacher-classes-page { margin: -1rem -0.75rem; } }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TeacherClassesComponent implements OnInit {
  private readonly teacherService = inject(TeacherService);
  private readonly attendanceService = inject(AttendanceService);
  private readonly userState = inject(UserStateService);
  readonly isAdmin = computed(() => this.userState.currentUser()?.role === 'ADMIN');
  readonly classes = signal<TeacherClassSummary[]>([]);
  readonly atRiskStudents = signal<AtRiskStudent[]>([]);
  readonly isLoading = signal<boolean>(true);
  readonly searchTerm = signal('');
  readonly courseFilter = signal('ALL');
  readonly statusFilter = signal('ALL');
  readonly viewMode = signal<'list' | 'grid'>('list');
  readonly page = signal(1);
  readonly pageSize = signal(10);
  readonly courses = computed(() => [...new Set(this.classes().map((item) => item.courseTitle).filter((course): course is string => !!course))].sort());
  readonly activeClassCount = computed(() => this.classes().filter((item) => item.status === 'OPEN' || item.status === 'IN_PROGRESS').length);
  readonly totalStudents = computed(() => this.classes().reduce((total, item) => total + item.currentStudents, 0));
  readonly averageProgress = computed(() => {
    const list = this.classes();
    return list.length ? Math.round(list.reduce((total, item) => total + item.progressPercent, 0) / list.length) : 0;
  });
  readonly atRiskCount = computed(() => this.atRiskStudents().length);
  readonly classStatItems = computed<AdminStatItem[]>(() => [
    {labelKey: 'teacher.classesKpiActive', value: this.activeClassCount(), icon: 'classes', tone: 'primary'},
    {labelKey: 'teacher.kpiTotalStudents', value: this.totalStudents(), icon: 'learners', tone: 'success'},
    {labelKey: 'teacher.classesKpiProgress', value: `${this.averageProgress()}%`, icon: 'utilization', tone: 'info'},
    {labelKey: 'teacher.classesKpiAtRisk', value: this.atRiskCount(), icon: 'warning', tone: 'warning'}
  ]);
  readonly filteredClasses = computed(() => {
    const term = this.searchTerm().trim().toLocaleLowerCase();
    const course = this.courseFilter();
    const status = this.statusFilter();
    return this.classes().filter((item) => {
      const matchesTerm = !term || [item.className, item.classCode, item.courseTitle ?? ''].some((value) => value.toLocaleLowerCase().includes(term));
      return matchesTerm && (course === 'ALL' || item.courseTitle === course) && (status === 'ALL' || item.status === status);
    });
  });
  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.filteredClasses().length / this.pageSize())));
  readonly pagedClasses = computed(() => {
    const start = (this.page() - 1) * this.pageSize();
    return this.filteredClasses().slice(start, start + this.pageSize());
  });

  ngOnInit(): void {
    this.teacherService.getTeacherClasses().subscribe({
      next: (res) => {
        this.classes.set(res.data);
        this.isLoading.set(false);
        this.loadAtRiskStudents(res.data.map((item) => item.classId));
      },
      error: () => this.isLoading.set(false)
    });
  }

  setSearch(event: Event): void {
    this.searchTerm.set((event.target as HTMLInputElement).value);
    this.page.set(1);
  }

  setCourse(event: Event): void {
    this.courseFilter.set((event.target as HTMLSelectElement).value);
    this.page.set(1);
  }

  setStatus(event: Event): void {
    this.statusFilter.set((event.target as HTMLSelectElement).value);
    this.page.set(1);
  }

  setPageSize(event: Event): void {
    this.pageSize.set(Number((event.target as HTMLSelectElement).value));
    this.page.set(1);
  }

  changePage(next: number): void {
    this.page.set(Math.max(1, Math.min(this.pageCount(), next)));
  }

  min(a: number, b: number): number {
    return Math.min(a, b);
  }

  classRoute(classId: number, section: string): (string | number)[] {
    return this.isAdmin() ? ['/admin/classes', classId, section] : ['/teacher/classes', classId, section];
  }

  statusKey(status: string): string {
    const keys: Record<string, string> = {
      OPEN: 'teacher.classStatusOpen',
      IN_PROGRESS: 'teacher.classStatusInProgress',
      FULL: 'teacher.classStatusFull',
      CLOSED: 'teacher.classStatusClosed'
    };
    return keys[status] ?? 'teacher.classStatusUnknown';
  }

  riskCountForClass(classId: number): number {
    return this.atRiskStudents().filter((student) => student.courseClassId === classId).length;
  }

  private loadAtRiskStudents(classIds: number[]): void {
    if (!classIds.length) {
      this.atRiskStudents.set([]);
      return;
    }
    forkJoin(classIds.map((id) => this.attendanceService.getAtRiskStudents(id).pipe(catchError(() => of({data: []}))))).subscribe((results) => {
      this.atRiskStudents.set(results.flatMap((result) => result.data ?? []).filter((student) => student.riskLevel && student.riskLevel !== 'SAFE'));
    });
  }
}
