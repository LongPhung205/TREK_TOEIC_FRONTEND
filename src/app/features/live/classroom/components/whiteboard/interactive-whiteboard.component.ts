import {
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnDestroy,
  OnInit,
  Output,
  ViewChild,
  inject,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Room, RoomEvent } from 'livekit-client';
import { LiveRoomService } from '../../../../../core/services/live-room.service';
import { WhiteboardStroke, WhiteboardStrokePoint } from '../../../../../core/models/live-room.model';
import { TranslatePipe } from '../../../../../core/pipes/translate.pipe';
import { TranslationService } from '../../../../../core/services/translation.service';

@Component({
  selector: 'app-interactive-whiteboard',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslatePipe],
  templateUrl: './interactive-whiteboard.component.html',
  styleUrls: ['./interactive-whiteboard.component.scss']
})
export class InteractiveWhiteboardComponent implements OnInit, OnDestroy {
  @ViewChild('whiteboardCanvas', { static: true })
  canvasRef!: ElementRef<HTMLCanvasElement>;

  @Input() room!: Room;
  @Input() roomId!: number;
  @Input() isHost = false;
  @Output() close = new EventEmitter<void>();

  private readonly liveRoomService = inject(LiveRoomService);
  private readonly translationService = inject(TranslationService);

  private ctx!: CanvasRenderingContext2D;
  private isDrawing = false;
  private currentPoints: WhiteboardStrokePoint[] = [];
  private strokesHistory: WhiteboardStroke[] = [];

  readonly activeTool = signal<'pen' | 'highlighter' | 'eraser'>('pen');
  readonly selectedColor = signal<string>('#1e293b');
  readonly strokeWidth = signal<number>(3);
  readonly isLoading = signal<boolean>(false);

  readonly colorPalette = [
    '#1e293b', // Dark Slate
    '#dc2626', // Red
    '#2563eb', // Blue
    '#16a34a', // Green
    '#d97706', // Amber
    '#7c3aed'  // Purple
  ];

  readonly strokeWidths = [
    { labelKey: 'live.whiteboard.strokeThin', value: 2 },
    { labelKey: 'live.whiteboard.strokeMedium', value: 4 },
    { labelKey: 'live.whiteboard.strokeThick', value: 8 },
    { labelKey: 'live.whiteboard.strokeExtra', value: 16 }
  ];

  private boundOnDataReceived = this.onDataReceived.bind(this);
  private boundResize = this.handleResize.bind(this);

  ngOnInit(): void {
    this.initCanvas();
    this.setupLiveKitListeners();
    this.loadInitialState();
    window.addEventListener('resize', this.boundResize);
  }

  ngOnDestroy(): void {
    if (this.room) {
      this.room.off(RoomEvent.DataReceived, this.boundOnDataReceived);
    }
    window.removeEventListener('resize', this.boundResize);
  }

  private initCanvas(): void {
    const canvas = this.canvasRef.nativeElement;
    this.ctx = canvas.getContext('2d')!;
    this.handleResize();
  }

  private handleResize(): void {
    const canvas = this.canvasRef.nativeElement;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const dpr = window.devicePixelRatio || 1;
    // Save image before resize
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = canvas.width;
    tempCanvas.height = canvas.height;
    const tempCtx = tempCanvas.getContext('2d');
    if (tempCtx && canvas.width > 0 && canvas.height > 0) {
      tempCtx.drawImage(canvas, 0, 0);
    }

    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    this.ctx.scale(dpr, dpr);

    // Redraw history
    this.redrawAllStrokes();
  }

  private setupLiveKitListeners(): void {
    if (!this.room) return;
    this.room.on(RoomEvent.DataReceived, this.boundOnDataReceived);
  }

  private onDataReceived(data: Uint8Array, _participant?: any, _kind?: any, topic?: string): void {
    if (topic !== 'whiteboard') return;
    try {
      const payload = JSON.parse(new TextDecoder().decode(data));
      if (payload.type === 'stroke') {
        const stroke: WhiteboardStroke = payload.stroke;
        this.strokesHistory.push(stroke);
        this.drawStroke(stroke);
      } else if (payload.type === 'clear') {
        this.clearLocalCanvas();
      }
    } catch (e) {
      console.error('Error handling whiteboard data packet', e);
    }
  }

  private loadInitialState(): void {
    if (!this.roomId) return;
    this.isLoading.set(true);
    this.liveRoomService.getWhiteboardState(this.roomId).subscribe({
      next: (res) => {
        this.isLoading.set(false);
        if (res.data?.strokes) {
          for (const raw of res.data.strokes) {
            try {
              const stroke: WhiteboardStroke = JSON.parse(raw);
              this.strokesHistory.push(stroke);
              this.drawStroke(stroke);
            } catch (err) {
              console.warn('Failed to parse saved stroke', err);
            }
          }
        }
      },
      error: () => this.isLoading.set(false)
    });
  }

  // Pointer events for drawing
  onPointerDown(e: PointerEvent): void {
    const rect = this.canvasRef.nativeElement.getBoundingClientRect();
    this.isDrawing = true;
    this.currentPoints = [{
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    }];
  }

  onPointerMove(e: PointerEvent): void {
    if (!this.isDrawing) return;
    const rect = this.canvasRef.nativeElement.getBoundingClientRect();
    const point: WhiteboardStrokePoint = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    };
    this.currentPoints.push(point);

    // Live preview of current segment
    if (this.currentPoints.length >= 2) {
      const p1 = this.currentPoints[this.currentPoints.length - 2];
      const p2 = this.currentPoints[this.currentPoints.length - 1];
      this.drawLineSegment(p1, p2, this.activeTool(), this.selectedColor(), this.strokeWidth());
    }
  }

  onPointerUp(): void {
    if (!this.isDrawing) return;
    this.isDrawing = false;
    if (this.currentPoints.length < 2) {
      this.currentPoints = [];
      return;
    }

    const stroke: WhiteboardStroke = {
      points: [...this.currentPoints],
      color: this.selectedColor(),
      width: this.strokeWidth(),
      tool: this.activeTool()
    };
    this.strokesHistory.push(stroke);
    this.currentPoints = [];

    // Broadcast stroke over LiveKit DataChannel
    this.broadcastStroke(stroke);

    // Save to Redis if host
    if (this.isHost && this.roomId) {
      this.liveRoomService.saveWhiteboardStroke(this.roomId, JSON.stringify(stroke)).subscribe();
    }
  }

  private drawLineSegment(
    p1: WhiteboardStrokePoint,
    p2: WhiteboardStrokePoint,
    tool: 'pen' | 'highlighter' | 'eraser',
    color: string,
    width: number
  ): void {
    this.ctx.save();
    this.ctx.beginPath();
    this.ctx.moveTo(p1.x, p1.y);
    this.ctx.lineTo(p2.x, p2.y);
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';

    if (tool === 'eraser') {
      this.ctx.strokeStyle = '#ffffff';
      this.ctx.lineWidth = width * 3;
    } else if (tool === 'highlighter') {
      this.ctx.strokeStyle = this.toRgba(color, 0.35);
      this.ctx.lineWidth = width * 3;
    } else {
      this.ctx.strokeStyle = color;
      this.ctx.lineWidth = width;
    }

    this.ctx.stroke();
    this.ctx.restore();
  }

  private drawStroke(stroke: WhiteboardStroke): void {
    if (!stroke.points || stroke.points.length < 2) return;
    for (let i = 0; i < stroke.points.length - 1; i++) {
      this.drawLineSegment(
        stroke.points[i],
        stroke.points[i + 1],
        stroke.tool,
        stroke.color,
        stroke.width
      );
    }
  }

  private redrawAllStrokes(): void {
    const canvas = this.canvasRef.nativeElement;
    this.ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const stroke of this.strokesHistory) {
      this.drawStroke(stroke);
    }
  }

  private clearLocalCanvas(): void {
    this.strokesHistory = [];
    const canvas = this.canvasRef.nativeElement;
    const dpr = window.devicePixelRatio || 1;
    this.ctx.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);
  }

  private broadcastStroke(stroke: WhiteboardStroke): void {
    if (!this.room || !this.room.localParticipant) return;
    try {
      const payload = JSON.stringify({ type: 'stroke', stroke });
      const encoded = new TextEncoder().encode(payload);
      this.room.localParticipant.publishData(encoded, {
        reliable: true,
        topic: 'whiteboard'
      });
    } catch (e) {
      console.warn('Failed to broadcast whiteboard stroke', e);
    }
  }

  setTool(tool: 'pen' | 'highlighter' | 'eraser'): void {
    this.activeTool.set(tool);
  }

  setColor(color: string): void {
    this.selectedColor.set(color);
    if (this.activeTool() === 'eraser') {
      this.activeTool.set('pen');
    }
  }

  setWidth(width: number): void {
    this.strokeWidth.set(width);
  }

  undo(): void {
    if (this.strokesHistory.length === 0) return;
    this.strokesHistory.pop();
    this.redrawAllStrokes();
  }

  clearBoard(): void {
    if (!confirm(this.translationService.translate('live.whiteboard.confirmClear'))) return;
    this.clearLocalCanvas();

    if (this.room && this.room.localParticipant) {
      const payload = JSON.stringify({ type: 'clear' });
      this.room.localParticipant.publishData(new TextEncoder().encode(payload), {
        reliable: true,
        topic: 'whiteboard'
      });
    }

    if (this.isHost && this.roomId) {
      this.liveRoomService.clearWhiteboard(this.roomId).subscribe();
    }
  }

  exportPng(): void {
    const canvas = this.canvasRef.nativeElement;
    const link = document.createElement('a');
    link.download = `whiteboard-${new Date().toISOString().slice(0, 10)}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  private toRgba(hex: string, alpha: number): string {
    const c = hex.replace('#', '');
    if (c.length === 6) {
      const r = parseInt(c.substring(0, 2), 16);
      const g = parseInt(c.substring(2, 4), 16);
      const b = parseInt(c.substring(4, 6), 16);
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
    return hex;
  }
}
