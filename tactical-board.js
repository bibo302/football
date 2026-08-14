// tactical-board.js — Interactive pitch using Canvas 2D. Supports mouse, touch, and
// stylus/Apple Pencil input via Pointer Events (no paid PencilKit-equivalent needed).

const FORMATIONS = {
  '4-3-3': [1, 4, 3, 3], '4-4-2': [1, 4, 4, 2], '4-2-3-1': [1, 4, 2, 3, 1],
  '3-5-2': [1, 3, 5, 2], '3-4-3': [1, 3, 4, 3], '5-3-2': [1, 5, 3, 2]
};

function relativePositionsForFormation(shape) {
  const lines = FORMATIONS[shape];
  const points = [];
  const rows = lines.length;
  lines.forEach((count, rowIndex) => {
    const y = 0.92 - (rowIndex / (rows - 1)) * 0.82;
    for (let col = 0; col < count; col++) {
      const x = count === 1 ? 0.5 : 0.12 + (col / (count - 1)) * 0.76;
      points.push({ x, y });
    }
  });
  return points;
}

class TacticalBoard {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.elements = [];
    this.undoStack = [];
    this.redoStack = [];
    this.activeTool = 'player';
    this.draggingIndex = null;
    this.drawingStart = null;
    this.boardName = 'New Board';
    this.planCategory = 'Build-up';
    this.formation = '4-3-3';

    canvas.addEventListener('pointerdown', this.onPointerDown.bind(this));
    canvas.addEventListener('pointermove', this.onPointerMove.bind(this));
    canvas.addEventListener('pointerup', this.onPointerUp.bind(this));
    canvas.style.touchAction = 'none'; // enables Pencil/touch precision without scroll interference
  }

  loadFormation(shape) {
    this.pushUndo();
    this.formation = shape;
    const rel = relativePositionsForFormation(shape);
    this.elements = rel.map((p, i) => ({
      id: crypto.randomUUID(), kind: 'player',
      x: p.x * this.canvas.width, y: p.y * this.canvas.height,
      label: `Player ${i + 1}`, number: i + 1, color: '#22C55E', points: []
    }));
    this.render();
  }

  pushUndo() {
    this.undoStack.push(JSON.stringify(this.elements));
    this.redoStack = [];
  }
  undo() {
    if (!this.undoStack.length) return;
    this.redoStack.push(JSON.stringify(this.elements));
    this.elements = JSON.parse(this.undoStack.pop());
    this.render();
  }
  redo() {
    if (!this.redoStack.length) return;
    this.undoStack.push(JSON.stringify(this.elements));
    this.elements = JSON.parse(this.redoStack.pop());
    this.render();
  }
  clear() {
    this.pushUndo();
    this.elements = [];
    this.render();
  }

  canvasPoint(evt) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width / rect.width;
    const scaleY = this.canvas.height / rect.height;
    return { x: (evt.clientX - rect.left) * scaleX, y: (evt.clientY - rect.top) * scaleY };
  }

  onPointerDown(evt) {
    const p = this.canvasPoint(evt);
    if (this.activeTool === 'player' || this.activeTool === 'text') {
      const idx = this.elements.findIndex(e => (e.kind === 'player' || e.kind === 'text') && Math.hypot(e.x - p.x, e.y - p.y) < 20);
      if (idx >= 0) { this.draggingIndex = idx; return; }
      if (this.activeTool === 'text') {
        const label = prompt('Note text:', 'Note') || 'Note';
        this.pushUndo();
        this.elements.push({ id: crypto.randomUUID(), kind: 'text', x: p.x, y: p.y, label, points: [] });
        this.render();
      }
    } else {
      this.drawingStart = p;
    }
  }

  onPointerMove(evt) {
    const p = this.canvasPoint(evt);
    if (this.draggingIndex != null) {
      this.elements[this.draggingIndex].x = p.x;
      this.elements[this.draggingIndex].y = p.y;
      this.render();
    } else if (this.drawingStart) {
      this.render();
      this.drawGhost(this.drawingStart, p);
    }
  }

  onPointerUp(evt) {
    const p = this.canvasPoint(evt);
    if (this.draggingIndex != null) {
      this.draggingIndex = null;
      this.pushUndo();
    } else if (this.drawingStart) {
      const kind = this.activeTool;
      const colorMap = { arrow: '#22C55E', line: '#3B82F6', zone: '#F59E0B', pressingTrigger: '#EF4444', attackingMovement: '#22C55E', defensiveMovement: '#3B82F6' };
      this.pushUndo();
      this.elements.push({ id: crypto.randomUUID(), kind, x: 0, y: 0, label: '', points: [this.drawingStart, p], color: colorMap[kind] || '#22C55E' });
      this.drawingStart = null;
      this.render();
    }
  }

  drawGhost(a, b) {
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.restore();
  }

  render() {
    const ctx = this.ctx;
    const { width, height } = this.canvas;
    ctx.clearRect(0, 0, width, height);

    // Pitch markings
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2;
    ctx.strokeRect(4, 4, width - 8, height - 8);
    ctx.beginPath(); ctx.moveTo(4, height / 2); ctx.lineTo(width - 4, height / 2); ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.stroke();
    ctx.beginPath(); ctx.arc(width / 2, height / 2, 40, 0, Math.PI * 2); ctx.stroke();

    for (const el of this.elements) {
      if (el.kind === 'player') this.drawPlayer(el);
      else if (el.kind === 'text') this.drawText(el);
      else if (['arrow', 'attackingMovement', 'defensiveMovement'].includes(el.kind)) this.drawArrow(el);
      else if (['line', 'pressingTrigger'].includes(el.kind)) this.drawLine(el, el.kind === 'pressingTrigger');
      else if (el.kind === 'zone') this.drawZone(el);
    }
  }

  drawPlayer(el) {
    const ctx = this.ctx;
    ctx.beginPath(); ctx.arc(el.x, el.y, 16, 0, Math.PI * 2);
    ctx.fillStyle = el.color || '#22C55E'; ctx.fill();
    ctx.fillStyle = 'white'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(el.number || ''), el.x, el.y);
    ctx.font = '10px sans-serif';
    ctx.fillText(el.label, el.x, el.y + 26);
  }

  drawText(el) {
    const ctx = this.ctx;
    ctx.font = '12px sans-serif';
    const w = ctx.measureText(el.label).width + 10;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillRect(el.x - w / 2, el.y - 10, w, 20);
    ctx.fillStyle = '#0a0f1e';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(el.label, el.x, el.y);
  }

  drawArrow(el) {
    if (el.points.length < 2) return;
    const [a, b] = el.points;
    const ctx = this.ctx;
    ctx.strokeStyle = el.color; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(angle);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-10, -5); ctx.lineTo(-10, 5); ctx.closePath();
    ctx.fillStyle = el.color; ctx.fill(); ctx.restore();
  }

  drawLine(el, dashed) {
    if (el.points.length < 2) return;
    const [a, b] = el.points;
    const ctx = this.ctx;
    ctx.strokeStyle = el.color; ctx.lineWidth = 2;
    ctx.setLineDash(dashed ? [6, 4] : []);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.setLineDash([]);
  }

  drawZone(el) {
    if (el.points.length < 2) return;
    const [a, b] = el.points;
    const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
    const ctx = this.ctx;
    ctx.fillStyle = el.color + '40';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = el.color; ctx.strokeRect(x, y, w, h);
  }

  exportPNG() {
    return this.canvas.toDataURL('image/png');
  }

  toJSON() {
    return { name: this.boardName, planCategory: this.planCategory, formation: this.formation, elements: this.elements };
  }

  loadJSON(data) {
    this.boardName = data.name; this.planCategory = data.planCategory; this.formation = data.formation;
    this.elements = data.elements; this.render();
  }
}
