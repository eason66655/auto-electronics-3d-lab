import { icon } from './icons';
import {
  workspaceSettings,
  type ExperienceLevel,
  type RenderQuality,
  type StudioBackground,
  type ThemeMode,
  type WorkspaceLayout,
} from './WorkspaceSettings';

/**
 * Industrial Workspace Settings Popover / Modal:
 * Controls Dark/Light Theme, 3D Studio Background, Render Quality,
 * Smooth Camera Transitions, Beginner/Pro Experience Mode, Guided Highlight,
 * Performance Overlay & Reset Default Layout.
 */
export class SettingsModal {
  private readonly backdrop: HTMLElement;

  constructor() {
    this.backdrop = document.createElement('div');
    this.backdrop.className = 'ind-modal-backdrop hidden';
    this.backdrop.id = 'ind-settings-modal';
    this.backdrop.addEventListener('click', (e) => {
      if (e.target === this.backdrop) this.close();
    });
    document.body.appendChild(this.backdrop);
  }

  public open(): void {
    this.backdrop.classList.remove('hidden');
    this.render();
  }

  public close(): void {
    this.backdrop.classList.add('hidden');
  }

  public toggle(): void {
    if (this.backdrop.classList.contains('hidden')) this.open();
    else this.close();
  }

  private render(): void {
    const p = workspaceSettings.get();
    this.backdrop.innerHTML = `
      <div class="ind-modal-dialog ind-settings-dialog" role="dialog" aria-label="工作区设置">
        <div class="ind-modal-head">
          <div class="ind-modal-title">${icon('settings', 15)}<span>工作区与渲染设置</span></div>
          <button type="button" class="ind-icon-btn" id="set-close" aria-label="关闭">${icon('x', 15)}</button>
        </div>

        <div class="ind-settings-body">
          <div class="ind-set-group">
            <div class="ind-set-label">界面主题</div>
            <div class="ind-seg-group" data-set-key="theme">
              <button type="button" class="ind-seg ${p.theme === 'dark' ? 'active' : ''}" data-val="dark">${icon('moon', 13)} 深色工业</button>
              <button type="button" class="ind-seg ${p.theme === 'light' ? 'active' : ''}" data-val="light">${icon('sun', 13)} 浅色工程</button>
            </div>
          </div>

          <div class="ind-set-group">
            <div class="ind-set-label">3D 视窗背景</div>
            <div class="ind-seg-group" data-set-key="studioBg">
              <button type="button" class="ind-seg ${p.studioBg === 'dark' ? 'active' : ''}" data-val="dark">深色影棚</button>
              <button type="button" class="ind-seg ${p.studioBg === 'light' ? 'active' : ''}" data-val="light">浅色影棚</button>
              <button type="button" class="ind-seg ${p.studioBg === 'grid' ? 'active' : ''}" data-val="grid">工程网格</button>
            </div>
          </div>

          <div class="ind-set-group">
            <div class="ind-set-label">3D 渲染画质（普通笔记本建议均衡/性能）</div>
            <div class="ind-seg-group" data-set-key="quality">
              <button type="button" class="ind-seg ${p.quality === 'performance' ? 'active' : ''}" data-val="performance">性能</button>
              <button type="button" class="ind-seg ${p.quality === 'balanced' ? 'active' : ''}" data-val="balanced">均衡</button>
              <button type="button" class="ind-seg ${p.quality === 'high' ? 'active' : ''}" data-val="high">高品质</button>
            </div>
          </div>

          <div class="ind-set-group">
            <div class="ind-set-label">工作区预设布局</div>
            <div class="ind-seg-group" data-set-key="workspaceLayout">
              <button type="button" class="ind-seg ${p.workspaceLayout === 'teaching' ? 'active' : ''}" data-val="teaching">教学布局</button>
              <button type="button" class="ind-seg ${p.workspaceLayout === 'engineering' ? 'active' : ''}" data-val="engineering">工程布局</button>
              <button type="button" class="ind-seg ${p.workspaceLayout === 'immersive' ? 'active' : ''}" data-val="immersive">沉浸布局</button>
            </div>
          </div>

          <div class="ind-set-group">
            <div class="ind-set-label">界面操作层级</div>
            <div class="ind-seg-group" data-set-key="experienceLevel">
              <button type="button" class="ind-seg ${p.experienceLevel === 'beginner' ? 'active' : ''}" data-val="beginner">新手模式（含教学指引）</button>
              <button type="button" class="ind-seg ${p.experienceLevel === 'pro' ? 'active' : ''}" data-val="pro">专业模式（极简大视窗）</button>
            </div>
          </div>

          <div class="ind-set-group">
            <div class="ind-set-label">工程网格透明度（${Math.round(p.gridOpacity * 100)}%）</div>
            <input type="range" id="set-grid-opacity" min="10" max="100" step="5" value="${Math.round(p.gridOpacity * 100)}" />
          </div>

          <div class="ind-set-toggles">
            <label class="ind-toggle-row">
              <span>实验步骤高亮引导模式（高亮下一步需操作器件）</span>
              <input type="checkbox" id="set-guided" ${p.guidedMode ? 'checked' : ''} />
            </label>
            <label class="ind-toggle-row">
              <span>平滑镜头过渡动画</span>
              <input type="checkbox" id="set-smooth-cam" ${p.smoothCamera ? 'checked' : ''} />
            </label>
            <label class="ind-toggle-row">
              <span>减少界面动态效果（无障碍 / 节能）</span>
              <input type="checkbox" id="set-reduced-motion" ${p.reducedMotion ? 'checked' : ''} />
            </label>
            <label class="ind-toggle-row">
              <span>底部显示实时性能监控（FPS / 帧耗时）</span>
              <input type="checkbox" id="set-show-perf" ${p.showPerf ? 'checked' : ''} />
            </label>
          </div>

          <div class="ind-set-footer">
            <button type="button" class="ind-btn" id="set-reset-layout">${icon('reset', 13)} 恢复默认面板与窗口布局</button>
          </div>
        </div>
      </div>
    `;

    this.backdrop.querySelector('#set-close')?.addEventListener('click', () => this.close());
    this.backdrop.querySelectorAll<HTMLElement>('[data-set-key]').forEach((grp) => {
      const key = grp.dataset.setKey!;
      grp.querySelectorAll<HTMLButtonElement>('[data-val]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const val = btn.dataset.val!;
          if (key === 'theme') workspaceSettings.update({ theme: val as ThemeMode });
          else if (key === 'studioBg') workspaceSettings.update({ studioBg: val as StudioBackground });
          else if (key === 'quality') workspaceSettings.update({ quality: val as RenderQuality });
          else if (key === 'workspaceLayout') {
            workspaceSettings.update({ workspaceLayout: val as WorkspaceLayout });
            requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
          } else if (key === 'experienceLevel') workspaceSettings.update({ experienceLevel: val as ExperienceLevel });
          this.render();
        });
      });
    });

    this.backdrop.querySelector<HTMLInputElement>('#set-guided')?.addEventListener('change', (e) => {
      workspaceSettings.update({ guidedMode: (e.target as HTMLInputElement).checked });
    });
    this.backdrop.querySelector<HTMLInputElement>('#set-smooth-cam')?.addEventListener('change', (e) => {
      workspaceSettings.update({ smoothCamera: (e.target as HTMLInputElement).checked });
    });
    this.backdrop.querySelector<HTMLInputElement>('#set-grid-opacity')?.addEventListener('input', (e) => {
      const pct = Number((e.target as HTMLInputElement).value);
      workspaceSettings.update({ gridOpacity: Math.max(0.1, Math.min(1, pct / 100)) });
      const lbl = (e.target as HTMLElement).previousElementSibling;
      if (lbl) lbl.textContent = `工程网格透明度（${pct}%）`;
    });
    this.backdrop.querySelector<HTMLInputElement>('#set-reduced-motion')?.addEventListener('change', (e) => {
      workspaceSettings.update({ reducedMotion: (e.target as HTMLInputElement).checked });
    });
    this.backdrop.querySelector<HTMLInputElement>('#set-show-perf')?.addEventListener('change', (e) => {
      workspaceSettings.update({ showPerf: (e.target as HTMLInputElement).checked });
    });
    this.backdrop.querySelector('#set-reset-layout')?.addEventListener('click', () => {
      workspaceSettings.resetLayout();
      this.close();
    });
  }
}
