export type ThemeMode = 'dark' | 'light';
export type StudioBackground = 'dark' | 'light' | 'grid';
export type RenderQuality = 'performance' | 'balanced' | 'high';
export type ExperienceLevel = 'beginner' | 'pro';
export type WorkspaceLayout = 'teaching' | 'engineering' | 'immersive';

export interface WorkspacePreferences {
  theme: ThemeMode;
  studioBg: StudioBackground;
  quality: RenderQuality;
  smoothCamera: boolean;
  reducedMotion: boolean;
  gridOpacity: number;
  experienceLevel: ExperienceLevel;
  workspaceLayout: WorkspaceLayout;
  guidedMode: boolean;
  showPerf: boolean;
  leftWidth: number;
  rightWidth: number;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  favorites: string[];
  recent: string[];
}

const STORAGE_KEY = 'autolab_v32_workspace_prefs';

const DEFAULTS: WorkspacePreferences = {
  theme: 'dark',
  studioBg: 'dark',
  quality: 'balanced',
  smoothCamera: true,
  reducedMotion: false,
  gridOpacity: 0.55,
  experienceLevel: 'beginner',
  workspaceLayout: 'engineering',
  guidedMode: false,
  showPerf: false,
  leftWidth: 244,
  rightWidth: 280,
  leftCollapsed: false,
  rightCollapsed: true,
  favorites: ['resistor', 'led', 'npn', 'lm358', 'comparator', 'dc_source'],
  recent: [],
};

function safeRead(): Partial<WorkspacePreferences> {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Partial<WorkspacePreferences>) : {};
  } catch {
    return {};
  }
}

function safeWrite(prefs: WorkspacePreferences): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    /* ignore storage limits */
  }
}

class WorkspaceSettingsStore {
  private prefs: WorkspacePreferences;
  private readonly listeners = new Set<(p: WorkspacePreferences) => void>();

  constructor() {
    const saved = safeRead();
    this.prefs = {
      ...DEFAULTS,
      ...saved,
      leftWidth: Math.max(204, Math.min(380, Number(saved.leftWidth ?? DEFAULTS.leftWidth))),
      rightWidth: Math.max(264, Math.min(440, Number(saved.rightWidth ?? DEFAULTS.rightWidth))),
      favorites: Array.isArray(saved.favorites) ? saved.favorites : [...DEFAULTS.favorites],
      recent: Array.isArray(saved.recent) ? saved.recent : [],
    };
    this.applyToDom();
  }

  public get(): WorkspacePreferences {
    return this.prefs;
  }

  public update(patch: Partial<WorkspacePreferences>): void {
    this.prefs = {
      ...this.prefs,
      ...patch,
      leftWidth: Math.max(204, Math.min(380, Number(patch.leftWidth ?? this.prefs.leftWidth))),
      rightWidth: Math.max(264, Math.min(440, Number(patch.rightWidth ?? this.prefs.rightWidth))),
    };
    safeWrite(this.prefs);
    this.applyToDom();
    for (const cb of this.listeners) cb(this.prefs);
  }

  public toggleFavorite(compType: string): void {
    const set = new Set(this.prefs.favorites);
    if (set.has(compType)) set.delete(compType);
    else set.add(compType);
    this.update({ favorites: Array.from(set) });
  }

  public pushRecent(compType: string): void {
    const next = [compType, ...this.prefs.recent.filter((x) => x !== compType)].slice(0, 8);
    this.update({ recent: next });
  }

  public resetLayout(): void {
    this.update({
      leftWidth: DEFAULTS.leftWidth,
      rightWidth: DEFAULTS.rightWidth,
      leftCollapsed: false,
      rightCollapsed: false,
    });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('autolab:reset-layout'));
      requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    }
  }

  public subscribe(cb: (p: WorkspacePreferences) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  public getPixelRatioCap(): number {
    if (typeof window === 'undefined') return 1;
    const dpr = window.devicePixelRatio || 1;
    if (this.prefs.quality === 'performance') return Math.min(dpr, 1.0);
    if (this.prefs.quality === 'high') return Math.min(dpr, 2.0);
    return Math.min(dpr, 1.5);
  }

  public getShadowMapSize(): number {
    if (this.prefs.quality === 'performance') return 1024;
    if (this.prefs.quality === 'high') return 2048;
    return 1536;
  }

  public applyToDom(): void {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.dataset.theme = this.prefs.theme;
    root.dataset.expLevel = this.prefs.experienceLevel;
    root.dataset.studioBg = this.prefs.studioBg;
    root.dataset.layout = this.prefs.workspaceLayout;
    root.dataset.reducedMotion = String(this.prefs.reducedMotion);
    root.style.setProperty('--left-panel-w', `${this.prefs.leftWidth}px`);
    root.style.setProperty('--right-panel-w', `${this.prefs.rightWidth}px`);
  }
}

export const workspaceSettings = new WorkspaceSettingsStore();
