import { icon } from './icons';

interface ShortcutRow {
  keys: string[];
  desc: string;
}

interface ShortcutGroup {
  title: string;
  items: ShortcutRow[];
}

const GROUPS: ShortcutGroup[] = [
  {
    title: '全局工作区与布局',
    items: [
      { keys: ['1', '–', '5'], desc: '快速切换五大汽车电子实验模块' },
      { keys: ['['], desc: '折叠 / 展开左侧导航栏' },
      { keys: [']'], desc: '折叠 / 展开右侧属性检查器' },
      { keys: ['?'], desc: '打开 / 关闭快捷键总览面板' },
      { keys: ['Esc'], desc: '取消当前连线 / 表笔挂载 / 关闭弹窗' },
      { keys: ['双击分隔条'], desc: '恢复左右侧栏默认黄金比例宽度' },
    ],
  },
  {
    title: '3D 模型视窗与视角控制',
    items: [
      { keys: ['左键拖拽'], desc: '围绕目标 360° 轨道旋转' },
      { keys: ['右键拖拽'], desc: '平移观察平面' },
      { keys: ['滚轮'], desc: '平滑缩放视距' },
      { keys: ['双击零件'], desc: '平滑聚焦并选中目标部件' },
      { keys: ['双击空白'], desc: '一键复位整体工程视角' },
      { keys: ['点击坐标轴'], desc: '快速对齐等轴 / 顶 / 前 / 右正交视图' },
    ],
  },
  {
    title: '3D 电子实验台与搭线',
    items: [
      { keys: ['R'], desc: '顺时针旋转选中元器件 90°' },
      { keys: ['Del'], desc: '删除当前选中元器件或导线' },
      { keys: ['Ctrl', 'Z'], desc: '撤销上一步电路编辑或自动整理' },
      { keys: ['Ctrl', 'Y'], desc: '重做已撤销的操作' },
      { keys: ['Ctrl', 'D'], desc: '复制当前选中元器件' },
      { keys: ['V'], desc: '切换 3D 俯视搭线视角' },
      { keys: ['Space'], desc: '运行 / 暂停实时电路仿真' },
    ],
  },
  {
    title: '2D 原理图与虚拟仪器',
    items: [
      { keys: ['中键 / 空格拖拽'], desc: '2D 原理图画布平移' },
      { keys: ['框选拖拽'], desc: '2D 原理图批量选中与移动元件' },
      { keys: ['旋钮拖拽 / 滚轮'], desc: '精细调节示波器 V/div、时基与触发电平' },
      { keys: ['方向键 ↑↓'], desc: '聚焦仪器旋钮后单步微调挡位' },
      { keys: ['双击窗口标题栏'], desc: '放大 / 还原浮动仪器窗口' },
    ],
  },
];

/**
 * Unified Industrial Keyboard Shortcuts Reference Modal (V3.2).
 */
export class ShortcutsModal {
  private readonly backdrop: HTMLElement;

  constructor() {
    this.backdrop = document.createElement('div');
    this.backdrop.className = 'ind-modal-backdrop hidden';
    this.backdrop.id = 'ind-shortcuts-modal';
    this.backdrop.addEventListener('click', (e) => {
      if (e.target === this.backdrop) this.close();
    });
    this.render();
    document.body.appendChild(this.backdrop);
  }

  public open(): void {
    this.backdrop.classList.remove('hidden');
  }

  public close(): void {
    this.backdrop.classList.add('hidden');
  }

  public toggle(): void {
    if (this.backdrop.classList.contains('hidden')) this.open();
    else this.close();
  }

  public isOpen(): boolean {
    return !this.backdrop.classList.contains('hidden');
  }

  private render(): void {
    const groupsHtml = GROUPS.map(
      (g) => `
        <section class="sc-group">
          <h4>${g.title}</h4>
          <div class="sc-list">
            ${g.items
              .map(
                (it) => `
              <div class="sc-row">
                <span class="sc-desc">${it.desc}</span>
                <span class="sc-keys">${it.keys.map((k) => (k === '–' ? `<em>${k}</em>` : `<kbd>${k}</kbd>`)).join('')}</span>
              </div>`
              )
              .join('')}
          </div>
        </section>`
    ).join('');

    this.backdrop.innerHTML = `
      <div class="ind-modal-dialog ind-shortcuts-dialog" role="dialog" aria-label="快捷键与操作指南">
        <div class="ind-modal-head">
          <div class="ind-modal-title">${icon('compass', 15)}<span>快捷键与工作区操作说明</span></div>
          <button type="button" class="ind-icon-btn" id="sc-close" aria-label="关闭">${icon('x', 15)}</button>
        </div>
        <div class="sc-grid">${groupsHtml}</div>
      </div>
    `;
    this.backdrop.querySelector('#sc-close')?.addEventListener('click', () => this.close());
  }
}
