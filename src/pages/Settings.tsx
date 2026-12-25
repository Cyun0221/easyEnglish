import { useEffect, useRef, useState } from 'react';
import { Check, KeyRound, Save, Volume2 } from 'lucide-react';
import { post, put } from '../api';
import type { Settings, Status } from '../types';
import { ErrorBanner, PageHeader, Spinner } from '../components/ui';
import { englishVoices, loadVoices, speak } from '../lib/speech';

const MODEL_OPTIONS: { id: string; label: string }[] = [
  { id: 'deepseek-v4.1-flash', label: 'DeepSeek V4.1 Flash · 经济快速（默认）' },
  { id: 'glm-5.3-flash', label: 'GLM-5.3-Flash · 经济' },
  { id: 'qwen3.8-flash', label: 'Qwen3.8 Flash · 经济' },
  { id: 'hy4-flash', label: 'Hy4.1 flash · 经济' },
  { id: 'minimax-m3.1-flash', label: 'MiniMax M3.1 Flash' },
  { id: 'kimi-k3.2-flash', label: 'Kimi K3.2 Flash' },
  { id: 'gpt-6-luna', label: 'GPT-6 Luna · 均衡' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 · 均衡' },
  { id: 'kimi-k3.1-pro', label: 'Kimi K3.1 Pro · 旗舰' },
  { id: 'deepseek-v4-pro', label: 'DeepSeek V4 Pro · 旗舰' },
];

export default function SettingsPage({
  settings,
  status,
  active = true,
  onSettingsChange,
  onStatusChange,
  onBack,
}: {
  settings: Settings;
  status: Status;
  active?: boolean;
  onSettingsChange: (s: Settings) => void;
  onStatusChange: (s: Status) => void;
  onBack?: () => void;
}) {
  const [form, setForm] = useState<Settings>(settings);
  const [savingSetting, setSavingSetting] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  const [keyInput, setKeyInput] = useState('');
  const [savingKey, setSavingKey] = useState(false);
  const [keyMsg, setKeyMsg] = useState('');
  const [keyError, setKeyError] = useState('');

  const apiSectionRef = useRef<HTMLElement | null>(null);
  const shouldFocusKey = !status.keyConfigured;

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  useEffect(() => {
    void loadVoices().then((all) => setVoices(englishVoices(all)));
  }, []);

  useEffect(() => {
    if (!shouldFocusKey || !active) return;
    const timer = window.setTimeout(() => {
      apiSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 180);
    return () => window.clearTimeout(timer);
  }, [shouldFocusKey, active]);

  const modelOptions = MODEL_OPTIONS.some((m) => m.id === form.model)
    ? MODEL_OPTIONS
    : [{ id: form.model, label: `${form.model}（自定义）` }, ...MODEL_OPTIONS];

  const save = async () => {
    setSavingSetting(true);
    setError('');
    setSaved(false);
    try {
      const res = await put<{ settings: Settings; status: Status }>('/settings', form);
      onSettingsChange(res.settings);
      onStatusChange(res.status);
      setForm(res.settings);
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2200);
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSavingSetting(false);
    }
  };

  const saveKey = async () => {
    if (!keyInput.trim()) {
      setKeyError('请先粘贴 API Key。');
      return;
    }
    setSavingKey(true);
    setKeyError('');
    setKeyMsg('');
    try {
      const res = await post<{ status: Status }>('/settings/key', { apiKey: keyInput.trim() });
      onStatusChange(res.status);
      setKeyInput('');
      setKeyMsg('API Key 已保存并连接成功');
    } catch (err) {
      setKeyError(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSavingKey(false);
    }
  };

  return (
    <div className="page settings-page">
      <PageHeader
        eyebrow="SETTINGS"
        title="我的"
        desc="调整学习偏好、语音与模型连接。"
        onBack={onBack}
        corner={
          <div className="settings-header-actions">
            {saved && (
              <span className="save-success">
                <Check size={15} aria-hidden="true" /> 已保存
              </span>
            )}
            <button
              className="btn primary small"
              onClick={() => void save()}
              disabled={savingSetting}
            >
              {savingSetting ? (
                <>
                  <Spinner size={14} /> 保存中
                </>
              ) : (
                <>
                  <Save size={15} aria-hidden="true" /> 保存
                </>
              )}
            </button>
          </div>
        }
      />

      <ErrorBanner message={error} onClose={() => setError('')} />

      <div className="settings-layout">
        <section className="surface settings-section" aria-labelledby="settings-profile">
          <div className="settings-section-head">
            <div>
              <h2 id="settings-profile">个人学习偏好</h2>
              <p>用于首页问候和个性化称呼。</p>
            </div>
          </div>
          <div className="field settings-field-narrow">
            <label htmlFor="set-name">怎么称呼你</label>
            <input
              id="set-name"
              value={form.userName}
              onChange={(e) => setForm({ ...form, userName: e.target.value })}
              placeholder="昵称（可选）"
              maxLength={40}
            />
          </div>
        </section>

        <section className="surface settings-section" aria-labelledby="settings-goal">
          <div className="settings-section-head">
            <div>
              <h2 id="settings-goal">学习目标与等级</h2>
              <p>难度会影响 AI 的词包和对话用词，每日目标用于首页进度。</p>
            </div>
          </div>
          <div className="field-row">
            <div className="field">
              <label htmlFor="set-level">当前英语等级（CEFR）</label>
              <select
                id="set-level"
                value={form.level}
                onChange={(e) => setForm({ ...form, level: e.target.value })}
              >
                <option value="A2">A2 · 基础</option>
                <option value="B1">B1 · 进阶</option>
                <option value="B2">B2 · 中高级</option>
                <option value="C1">C1 · 高级</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="set-goal">每日目标（练习次数）</label>
              <input
                id="set-goal"
                type="number"
                min={3}
                max={50}
                value={form.dailyGoal}
                onChange={(e) => setForm({ ...form, dailyGoal: Number(e.target.value) })}
              />
            </div>
          </div>
          <p className="field-hint">每日目标按复习、口语消息和写作批改次数合计，可设置 3–50 次。</p>
        </section>

        <section className="surface settings-section" aria-labelledby="settings-voice">
          <div className="settings-section-head">
            <div>
              <h2 id="settings-voice">语音与朗读</h2>
              <p>控制口语对练中的朗读方式和声音。</p>
            </div>
          </div>

          <div className="switch-field">
            <div>
              <label htmlFor="set-auto">自动朗读 AI 回复</label>
              <span className="field-hint">收到 AI 回复后自动播放语音，也可以在对话中随时切换。</span>
            </div>
            <label className="switch-label">
              <input
                id="set-auto"
                type="checkbox"
                checked={form.autoSpeak}
                onChange={(e) => setForm({ ...form, autoSpeak: e.target.checked })}
              />
              <span className="switch" />
              <span className="sr-only">自动朗读 AI 回复</span>
            </label>
          </div>

          <div className="field-row">
            <div className="field">
              <label htmlFor="set-rate">朗读语速：{form.voiceRate.toFixed(2)}x</label>
              <input
                id="set-rate"
                type="range"
                min={0.6}
                max={1.3}
                step={0.05}
                value={form.voiceRate}
                onChange={(e) => setForm({ ...form, voiceRate: Number(e.target.value) })}
              />
            </div>
            <div className="field">
              <label htmlFor="set-voice">朗读声音</label>
              <select
                id="set-voice"
                value={form.voiceName}
                onChange={(e) => setForm({ ...form, voiceName: e.target.value })}
              >
                <option value="">自动选择英语声音</option>
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="settings-inline-actions">
            <button
              className="btn ghost small"
              type="button"
              onClick={() =>
                speak('Hello! This is how I sound. Let us practice English together.', {
                  rate: form.voiceRate,
                  voiceName: form.voiceName,
                })
              }
            >
              <Volume2 size={15} aria-hidden="true" /> 试听语音
            </button>
            <span className="field-hint">试听使用当前选择，保存后应用到口语对练。</span>
          </div>
          {voices.length === 0 && (
            <p className="field-hint">
              当前浏览器没有提供本地语音列表，将使用服务器合成的英语语音朗读。
            </p>
          )}
        </section>

        <section
          id="api-config"
          ref={apiSectionRef}
          className={`surface settings-section ${!status.keyConfigured ? 'is-highlighted' : ''}`}
          aria-labelledby="settings-ai"
        >
          <div className="settings-section-head">
            <div>
              <h2 id="settings-ai">AI 模型与 API 配置</h2>
              <p>连接 OpenCode Go，用于口语对话、词包生成和写作批改。</p>
            </div>
            <span className={`status-label ${status.keyConfigured ? 'ok' : ''}`}>
              <span className="status-dot" aria-hidden="true" />
              {status.keyConfigured ? 'API 已连接' : 'API 未配置'}
            </span>
          </div>

          <div className="field">
            <label htmlFor="set-model">模型</label>
            <select
              id="set-model"
              value={form.model}
              onChange={(e) => setForm({ ...form, model: e.target.value })}
            >
              {modelOptions.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
            <span className="field-hint">
              点击右上角「保存」后生效。不同模型价格不同，消耗 Go 额度的速度也不同。
            </span>
          </div>

          <div className="settings-divider" />

          <div className="settings-subsection">
            <h3>OpenCode Go API Key</h3>
            <p className="field-hint">
              在{' '}
              <a href="https://opencode.ai/console" target="_blank" rel="noreferrer">
                OpenCode Console
              </a>{' '}
              → API keys 获取个人 API Key。Key 只会写入本地项目目录的 <code>.env</code>{' '}
              文件，不会上传到别处。
            </p>
            <div className="field">
              <label htmlFor="set-key">API Key</label>
              <input
                id="set-key"
                type="password"
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                placeholder={
                  status.keyConfigured
                    ? '已配置（如需更换请粘贴新 Key）'
                    : '粘贴 sk-... 开头的 API Key'
                }
                autoComplete="off"
              />
            </div>
            <div className="settings-inline-actions">
              <button className="btn primary" onClick={() => void saveKey()} disabled={savingKey}>
                {savingKey ? (
                  <>
                    <Spinner size={15} /> 保存中…
                  </>
                ) : (
                  <>
                    <KeyRound size={16} aria-hidden="true" /> 保存 API Key
                  </>
                )}
              </button>
              <span className="field-hint">API Key 保存后立即生效</span>
              {keyMsg && (
                <span className="save-success">
                  <Check size={15} aria-hidden="true" /> {keyMsg}
                </span>
              )}
            </div>
            <ErrorBanner message={keyError} onClose={() => setKeyError('')} />
            <p className="field-hint">当前模型：{status.model}</p>
          </div>
        </section>

        <section className="surface settings-section" aria-labelledby="settings-tips">
          <div className="settings-section-head">
            <div>
              <h2 id="settings-tips">使用说明</h2>
              <p>几件小事，让学习体验更顺畅。</p>
            </div>
          </div>
          <ul className="tips-list">
            <li>语音输入和朗读推荐使用 Chrome 或 Edge；语音识别依赖网络，识别失败时可直接打字，不影响其他功能。</li>
            <li>口语对练结束对话后点「结束复盘」，会生成评分、亮点和练习建议；被纠正的表达会自动进入错题本。</li>
            <li>学习记录保存在运行 LingoLoop 的电脑上。</li>
          </ul>
        </section>
      </div>
    </div>
  );
}
