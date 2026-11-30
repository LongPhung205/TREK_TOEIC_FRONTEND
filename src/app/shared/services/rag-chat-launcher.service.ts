import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class RagChatLauncherService {
  private readonly prompts = new Subject<string>();
  readonly prompts$ = this.prompts.asObservable();

  openWithPrompt(prompt: string): void {
    this.prompts.next(prompt);
  }
}
