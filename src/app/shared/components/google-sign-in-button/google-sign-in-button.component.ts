import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnDestroy,
  Output,
  ViewChild,
  inject,
  signal
} from '@angular/core';
import {Subscription} from 'rxjs';
import {GoogleIdentityService} from '../../../core/services/google-identity.service';
import {TranslatePipe} from '../../../core/pipes/translate.pipe';

@Component({
  selector: 'app-google-sign-in-button',
  standalone: true,
  imports: [TranslatePipe],
  templateUrl: './google-sign-in-button.component.html',
  styles: [':host{display:block;width:100%}.google-button-host{display:flex;justify-content:center;min-height:40px}.google-loading,.google-unavailable{display:flex;align-items:center;justify-content:center;min-height:40px;text-align:center;font-size:12px;line-height:1.35}.google-loading{color:#52627c}.google-unavailable{padding:0 8px;color:#64748b;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px}'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class GoogleSignInButtonComponent implements AfterViewInit, OnDestroy {
  @Input() flow: 'signin' | 'signup' = 'signin';
  @Output() credential = new EventEmitter<string>();
  readonly isReady = signal(false);
  readonly unavailable = signal(false);
  @ViewChild('buttonHost', {static: true}) private buttonHost!: ElementRef<HTMLElement>;
  private readonly googleIdentity = inject(GoogleIdentityService);
  private initialization?: Subscription;

  ngAfterViewInit(): void {
    this.initialization = this.googleIdentity.initializeButton(
      this.buttonHost.nativeElement,
      this.flow,
      value => this.credential.emit(value),
      () => {
        this.isReady.set(true);
        this.unavailable.set(true);
      },
      () => this.isReady.set(true)
    );
  }

  ngOnDestroy(): void {
    this.initialization?.unsubscribe();
  }
}
