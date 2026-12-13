import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, EventEmitter, Input, OnDestroy, Output, ViewChild, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import { GoogleIdentityService } from '../../../core/services/google-identity.service';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';

@Component({
  selector: 'app-google-sign-in-button',
  standalone: true,
  imports: [TranslatePipe],
  templateUrl: './google-sign-in-button.component.html',
  styles: [':host{display:block;width:100%}.google-button-host{display:flex;justify-content:center;min-height:40px}.google-loading{display:block;text-align:center;color:#52627c;font-size:13px}'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class GoogleSignInButtonComponent implements AfterViewInit, OnDestroy {
  @Input() flow: 'signin' | 'signup' = 'signin';
  @Output() credential = new EventEmitter<string>();
  @Output() failed = new EventEmitter<void>();
  readonly isReady = signal(false);
  @ViewChild('buttonHost', { static: true }) private buttonHost!: ElementRef<HTMLElement>;
  private readonly googleIdentity = inject(GoogleIdentityService);
  private initialization?: Subscription;

  ngAfterViewInit(): void {
    this.initialization = this.googleIdentity.initializeButton(
      this.buttonHost.nativeElement,
      this.flow,
      value => this.credential.emit(value),
      () => this.failed.emit(),
      () => this.isReady.set(true)
    );
  }

  ngOnDestroy(): void {
    this.initialization?.unsubscribe();
  }
}
