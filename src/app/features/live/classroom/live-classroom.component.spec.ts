import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { DisconnectReason } from 'livekit-client';
import { LiveRoomService } from '../../../core/services/live-room.service';
import { TranslationService } from '../../../core/services/translation.service';
import { LiveClassroomComponent } from './live-classroom.component';

describe('LiveClassroomComponent duplicate identity handling', () => {
  let fixture: ComponentFixture<LiveClassroomComponent>;
  let router: Router;
  let translationService: jasmine.SpyObj<TranslationService>;

  beforeEach(() => {
    translationService = jasmine.createSpyObj<TranslationService>('TranslationService', ['translate']);
    translationService.translate.and.returnValue('Account joined in another browser');

    TestBed.configureTestingModule({
      imports: [LiveClassroomComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: { get: () => null } } }
        },
        { provide: LiveRoomService, useValue: {} },
        { provide: TranslationService, useValue: translationService }
      ]
    });
    TestBed.overrideComponent(LiveClassroomComponent, { set: { template: '' } });
    fixture = TestBed.createComponent(LiveClassroomComponent);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
  });

  it('shows the duplicate identity message and returns to the meeting lobby', () => {
    const component = fixture.componentInstance;
    component.sessionId.set(42);

    (component as any).handleRoomDisconnected(DisconnectReason.DUPLICATE_IDENTITY);

    expect(component.isDuplicateIdentityDisconnect()).toBeTrue();
    expect(component.connectionError()).toBe('Account joined in another browser');
    expect(translationService.translate).toHaveBeenCalledWith('live.classroom.duplicateIdentityDisconnected');

    component.returnToLobby();

    expect(router.navigate).toHaveBeenCalledWith(['/live/sessions', 42, 'lobby']);
  });

  it('does not show the duplicate identity message for another disconnect reason', () => {
    const component = fixture.componentInstance;

    (component as any).handleRoomDisconnected(DisconnectReason.CLIENT_INITIATED);

    expect(component.isDuplicateIdentityDisconnect()).toBeFalse();
    expect(component.connectionError()).toBeNull();
  });
});
