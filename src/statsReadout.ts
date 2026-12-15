/** A small corner readout of the drawing cost: the most triangles in any frame so far, draw calls and the average frame time. */
export class StatsReadout {
  private readonly el = document.createElement('div');
  private frames = 0;
  private time = 0;
  private worst = 0;
  private peakTriangles = 0;
  private sinceUpdate = 0;

  constructor() {
    this.el.id = 'stats';
    this.el.style.cssText = 'position:fixed;right:8px;top:8px;font:11px ui-monospace,monospace;color:#fff;background:#0008;padding:3px 6px;border-radius:4px;z-index:5;pointer-events:none';
    document.body.append(this.el);
  }

  frame(elapsedMs: number, info: { triangles: number; calls: number }): void {
    this.frames++;
    this.time += elapsedMs;
    this.worst = Math.max(this.worst, elapsedMs);
    this.peakTriangles = Math.max(this.peakTriangles, info.triangles);
    this.sinceUpdate += elapsedMs;
    if (this.sinceUpdate < 1000) return;
    const fps = (this.frames * 1000) / this.time;
    this.el.textContent = `tri ${info.triangles} · peak ${this.peakTriangles} · calls ${info.calls} · ${fps.toFixed(1)} fps · worst ${this.worst.toFixed(0)} ms`;
    this.frames = this.time = this.worst = this.sinceUpdate = 0;
  }
}
