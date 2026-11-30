import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe } from '../../../core/pipes/translate.pipe';

@Component({
  selector: 'app-payment-cancel',
  standalone: true,
  imports: [CommonModule, RouterLink, TranslatePipe],
  templateUrl: './payment-cancel.component.html',
  styleUrl: './payment-cancel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PaymentCancelComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);

  readonly enrollmentCode = signal<string | null>(null);

  ngOnInit(): void {
    const params = this.route.snapshot.queryParams;
    const orderCode = params['orderCode'] || params['order_code'];
    if (orderCode) {
      const code = orderCode.replace(/^TOEIC_/, '').replace(/^TOEIC/, '').trim();
      this.enrollmentCode.set(code);
    }
  }
}
