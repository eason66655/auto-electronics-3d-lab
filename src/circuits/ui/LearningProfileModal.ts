import { learningProfile } from '../../game/LearningProfile';
import { ALL_EXPERIMENTS } from '../catalog/allExperiments';

export interface LearningProfileModalCallbacks {
  onJumpToExperiment: (expId: string) => void;
  onStartExam: () => void;
}

type ProfileTab = 'overview' | 'experiments' | 'wrong' | 'history';

/**
 * Interactive Local Learning Profile Modal (Stage 6):
 * Displays completed experiments, scores, wrong question log, weak knowledge topics,
 * progress bar, and full experiment/exam timeline stored in localStorage.
 */
export class LearningProfileModal {
  private readonly backdrop: HTMLElement;
  private activeTab: ProfileTab = 'overview';

  constructor(private readonly cbs: LearningProfileModalCallbacks) {
    this.backdrop = document.createElement('div');
    this.backdrop.className = 'kn-modal-backdrop hidden';
    this.backdrop.id = 'cl-profile-modal';
    this.backdrop.addEventListener('click', (e) => {
      if (e.target === this.backdrop) this.close();
    });
    document.body.appendChild(this.backdrop);
  }

  public open(tab: ProfileTab = 'overview'): void {
    this.activeTab = tab;
    this.backdrop.classList.remove('hidden');
    this.render();
  }

  public close(): void {
    this.backdrop.classList.add('hidden');
  }

  private fmtTime(ts: number): string {
    const d = new Date(ts);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  private render(): void {
    const data = learningProfile.getData();
    const sum = learningProfile.getSummary(ALL_EXPERIMENTS.length);

    let bodyHtml = '';
    if (this.activeTab === 'overview') {
      const weakHtml =
        sum.topWeakTopics.length === 0
          ? `<div class="lp-empty">暂无薄弱知识点记录，继续保持！参加【考试模式】或【实训自动评分】后将自动诊断薄弱项。</div>`
          : sum.topWeakTopics
              .map(
                (w) => `
              <div class="lp-weak-row">
                <span class="lp-weak-name">${w.topic}</span>
                <div class="lp-weak-bar"><div style="width:${Math.min(100, w.count * 25)}%"></div></div>
                <span class="lp-weak-cnt">失分 ${w.count} 次</span>
              </div>`
              )
              .join('');

      bodyHtml = `
        <div class="lp-kpi-grid">
          <div class="lp-kpi"><span>已完成实训</span><strong>${sum.completedCount} / ${sum.totalExperiments}</strong><small>总进度 ${sum.completionPct}%</small></div>
          <div class="lp-kpi"><span>实训平均最佳分</span><strong>${sum.averageScore}</strong><small>百分制自动评分</small></div>
          <div class="lp-kpi"><span>考核通过率</span><strong>${sum.examPassRate}%</strong><small>累计交卷 ${sum.examCount} 次</small></div>
          <div class="lp-kpi ${sum.unresolvedWrongCount > 0 ? 'warn' : ''}"><span>待复习错题</span><strong>${sum.unresolvedWrongCount}</strong><small>错题本记录</small></div>
        </div>
        <div class="lp-progress-track">
          <div class="lp-progress-fill" style="width:${sum.completionPct}%"></div>
        </div>
        <div class="lp-section">
          <h4>⚠️ 薄弱知识点画像（自动聚合错题与低分实训）</h4>
          ${weakHtml}
        </div>
        <div class="lp-actions-bar">
          <button class="action-btn primary" id="lp-go-exam">📝 立即抽取随机模拟考试</button>
          <button class="action-btn" id="lp-export-json">💾 导出学习档案 JSON</button>
          <button class="action-btn danger" id="lp-reset-all">🗑️ 清空本地档案</button>
        </div>
      `;
    } else if (this.activeTab === 'experiments') {
      bodyHtml = `
        <div class="lp-exp-grid">
          ${ALL_EXPERIMENTS.map((exp) => {
            const rec = data.completedExperiments[exp.id];
            const cls = !rec ? 'none' : rec.bestScore >= 90 ? 'great' : rec.passed ? 'pass' : 'fail';
            const badge = !rec ? '未测评' : `${rec.bestScore}分 (${rec.attempts}次)`;
            return `
              <div class="lp-exp-card st-${cls}">
                <div class="lp-exp-head">
                  <span class="exp-num">${String(exp.index).padStart(2, '0')}</span>
                  <strong>${exp.title}</strong>
                  <span class="lp-score-pill">${badge}</span>
                </div>
                <div class="lp-exp-foot">
                  <span>${exp.category}</span>
                  <button class="seg-btn" data-lp-jump="${exp.id}">前往实训</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    } else if (this.activeTab === 'wrong') {
      if (data.wrongQuestions.length === 0) {
        bodyHtml = `<div class="lp-empty">目前错题本为空。进入【考试模式】答题交卷后，答错的题目会自动收录于此并提供解析。</div>`;
      } else {
        bodyHtml = `
          <div class="lp-wrong-list">
            ${data.wrongQuestions
              .map(
                (w) => `
              <div class="lp-wrong-card ${w.resolved ? 'resolved' : ''}">
                <div class="lp-wrong-top">
                  <span class="cat-badge">${w.topic}</span>
                  <span class="lp-time">${this.fmtTime(w.timestamp)}</span>
                  <button class="seg-btn ${w.resolved ? 'active' : ''}" data-lp-resolve="${w.id}">${w.resolved ? '✔ 已掌握' : '标记已掌握'}</button>
                </div>
                <p class="lp-wrong-q">${w.question}</p>
                <div class="lp-wrong-ans">
                  <span class="bad">你的选择：${w.userChoice}</span>
                  <span class="ok">正确答案：${w.correctAnswer}</span>
                </div>
                <p class="lp-wrong-exp">解析：${w.explanation}</p>
                ${
                  ALL_EXPERIMENTS.some((e) => e.id === w.sourceId)
                    ? `<button class="seg-btn" data-lp-jump="${w.sourceId}">🔁 重练关联实验</button>`
                    : ''
                }
              </div>`
              )
              .join('')}
          </div>
        `;
      }
    } else {
      const examsHtml =
        data.examRecords.length === 0
          ? `<div class="lp-empty">暂无考试交卷记录。</div>`
          : data.examRecords
              .map(
                (ex) => `
              <div class="lp-hist-row ${ex.passed ? 'ok' : 'bad'}">
                <div>
                  <strong>${ex.paperTitle}</strong>
                  <small>${this.fmtTime(ex.timestamp)} · 用时 ${ex.durationSec}s · 实操 ${ex.practicalScore}/70 + 理论 ${ex.theoryScore}/30</small>
                </div>
                <span class="lp-score-pill">${ex.totalScore} 分</span>
              </div>`
              )
              .join('');

      const timelineHtml =
        data.history.length === 0
          ? `<div class="lp-empty">暂无实验历史轨迹。</div>`
          : data.history
              .slice(0, 30)
              .map(
                (h) => `
              <div class="lp-hist-row">
                <div>
                  <strong>${h.title}</strong>
                  <small>${this.fmtTime(h.timestamp)} · ${h.detail}</small>
                </div>
                ${typeof h.score === 'number' ? `<span class="lp-score-pill">${h.score}分</span>` : ''}
              </div>`
              )
              .join('');

      bodyHtml = `
        <div class="lp-section"><h4>📝 考试交卷成绩单（近 40 次）</h4>${examsHtml}</div>
        <div class="lp-section"><h4>🕒 实验操作与学习轨迹</h4>${timelineHtml}</div>
      `;
    }

    this.backdrop.innerHTML = `
      <div class="kn-modal-dialog lp-modal-dialog">
        <div class="kn-modal-head">
          <div>
            <h3>📊 个人汽车电子学习档案 <small>本地持久化 · 自动记录进度与错题</small></h3>
          </div>
          <button class="tool-close-btn" id="lp-close-btn">✕</button>
        </div>
        <div class="lp-tabs">
          <button class="seg-btn ${this.activeTab === 'overview' ? 'active' : ''}" data-lp-tab="overview">学习总览</button>
          <button class="seg-btn ${this.activeTab === 'experiments' ? 'active' : ''}" data-lp-tab="experiments">28实验成绩 (${sum.completedCount}/28)</button>
          <button class="seg-btn ${this.activeTab === 'wrong' ? 'active' : ''}" data-lp-tab="wrong">错题本 (${sum.unresolvedWrongCount})</button>
          <button class="seg-btn ${this.activeTab === 'history' ? 'active' : ''}" data-lp-tab="history">考试与实验历史</button>
        </div>
        <div class="lp-body">${bodyHtml}</div>
      </div>
    `;

    this.backdrop.querySelector('#lp-close-btn')?.addEventListener('click', () => this.close());
    this.backdrop.querySelectorAll<HTMLButtonElement>('[data-lp-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        this.activeTab = b.dataset.lpTab as ProfileTab;
        this.render();
      });
    });
    this.backdrop.querySelectorAll<HTMLButtonElement>('[data-lp-jump]').forEach((b) => {
      b.addEventListener('click', () => {
        const expId = b.dataset.lpJump!;
        this.close();
        this.cbs.onJumpToExperiment(expId);
      });
    });
    this.backdrop.querySelectorAll<HTMLButtonElement>('[data-lp-resolve]').forEach((b) => {
      b.addEventListener('click', () => {
        learningProfile.resolveWrongQuestion(b.dataset.lpResolve!);
        this.render();
      });
    });
    this.backdrop.querySelector('#lp-go-exam')?.addEventListener('click', () => {
      this.close();
      this.cbs.onStartExam();
    });
    this.backdrop.querySelector('#lp-export-json')?.addEventListener('click', () => {
      const blob = new Blob([learningProfile.exportJson()], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `autolab-v3-learning-profile.json`;
      a.click();
      URL.revokeObjectURL(url);
    });
    this.backdrop.querySelector('#lp-reset-all')?.addEventListener('click', () => {
      if (window.confirm('确认清空全部本地学习档案（已完实验、成绩、错题本、考试记录）？')) {
        learningProfile.resetAll();
        this.render();
      }
    });
  }
}
