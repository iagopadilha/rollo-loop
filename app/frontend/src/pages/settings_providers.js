/* Settings > AI providers: Claude Code, Gemini CLI, Codex, Antigravity (agy), OpenCode, Shell/Custom CLI and API tokens,
   in priority order. Auto-detected CLIs can be added (even when not on PATH, to set a custom path) or hidden/restored. */
import { html, useState, useEffect } from '../util/preact.js';
import { appApi } from '../api/api_client.js';
import { toast } from '../components/toast.js';
import { maskHome } from '../util/format.js';
import { readStored, writeStored } from '../util/storage.js';
import { SettingsGroup, SettingsRow, SettingsBlock, Toggle, SelectField, TextField, Note, Loading } from '../components/settings_ui.js';

const HIDDEN_CLIS_KEY = 'rollo.hidden_clis.v1';

const KIND_INFO = {
  'claude-subscription': { label: 'Claude Code (subscription)', cmd: 'claude', desc: 'CLI `claude` autenticado no seu plano (Pro, Max, Team). Rode `claude` uma vez para fazer login.' },
  'claude-oauth-token': { label: 'Claude Code (OAuth token)', cmd: 'claude', desc: 'Token de longa duração gerado via `claude setup-token`.' },
  'anthropic-api-key': { label: 'Anthropic API key', cmd: 'claude', desc: 'Cobrança por token usando chave da Anthropic Console (ANTHROPIC_API_KEY).' },
  'anthropic-gateway': { label: 'Gateway (Anthropic compatible)', cmd: 'claude', desc: 'Endpoint compatível com a API Anthropic (LiteLLM, Bedrock, Vertex ou proxy local).' },
  'gemini-cli': { label: 'Gemini CLI', cmd: 'gemini', desc: 'CLI `gemini` (Google). Usa login do navegador ou GEMINI_API_KEY opcional.' },
  'codex-cli': { label: 'Codex', cmd: 'codex', args: ['--no-daemon'], desc: 'CLI `codex --no-daemon` (OpenAI). Usa login local ou OPENAI_API_KEY opcional.' },
  'agy-cli': { label: 'Antigravity (agy)', cmd: 'agy', desc: 'CLI `agy` (Antigravity) instalado localmente.' },
  'opencode-cli': { label: 'OpenCode', cmd: 'opencode', desc: 'CLI `opencode` com seus provedores e modelos locais.' },
  'custom-cli': { label: 'Shell / Custom CLI', cmd: '', desc: 'Qualquer comando local compatível no PATH ou caminho completo com argumentos próprios.' },
};

const MODEL_BY_KIND = {
  'gemini-cli': { '': 'Default', 'gemini-2.5-pro': 'Gemini 2.5 Pro', 'gemini-2.5-flash': 'Gemini 2.5 Flash', 'gemini-2.0-flash': 'Gemini 2.0 Flash' },
  'codex-cli': { '': 'Default', o3: 'OpenAI o3', 'o4-mini': 'OpenAI o4-mini', 'gpt-5': 'GPT-5' },
  'agy-cli': { '': 'Default', 'gemini-2.5-pro': 'Gemini 2.5 Pro', 'claude-sonnet-4-5': 'Claude Sonnet 4.5', 'claude-opus-4-1': 'Claude Opus 4.1', 'gemini-2.5-flash': 'Gemini 2.5 Flash' },
  'opencode-cli': { '': 'Default', 'anthropic/claude-sonnet-4-5': 'Claude Sonnet 4.5', 'openai/o3': 'OpenAI o3', 'google/gemini-2.5-pro': 'Gemini 2.5 Pro' },
  default: { '': 'Default', opus: 'Opus', sonnet: 'Sonnet', haiku: 'Haiku' },
};

const CLI_KINDS = new Set(['gemini-cli', 'codex-cli', 'agy-cli', 'opencode-cli', 'custom-cli']);
const SECRET_KINDS = new Set(['claude-oauth-token', 'anthropic-api-key', 'anthropic-gateway', 'gemini-cli', 'codex-cli']);
const newId = (kind, taken) => { let n = 1; const base = kind.split('-')[0]; while (taken.includes(base + '-' + n)) n += 1; return base + '-' + n; };

function ProviderCard({ p, index, count, saved, onChange, onMove, onRemove, onSecretSaved }) {
  const [secret, setSecret] = useState('');
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState(null);
  const info = KIND_INFO[p.kind] || { label: p.kind, cmd: '', desc: '' };
  const set = (patch) => onChange({ ...p, ...patch });
  const models = p.models || { orchestrator: '', agents: '' };
  const modelMap = MODEL_BY_KIND[p.kind] || MODEL_BY_KIND.default;
  const saveSecret = async () => {
    try { await appApi.post('settings/providers/' + encodeURIComponent(p.id) + '/secret', { value: secret }); setSecret(''); toast(secret ? 'Key saved (encrypted).' : 'Key removed.', 'ok'); onSecretSaved(); }
    catch (e) { toast(e.message, 'err'); }
  };
  const test = async () => {
    setTesting(true); setResult(null);
    try { setResult(await appApi.post('settings/providers/' + encodeURIComponent(p.id) + '/test', {}, 150000)); }
    catch (e) { setResult({ ok: false, error: e.message }); }
    finally { setTesting(false); }
  };
  const status = !p.enabled ? 'Off' : (p.problems || []).length ? 'Needs setup' : 'Ready';
  const secretLabel = p.kind === 'claude-oauth-token' ? 'OAuth token'
    : p.kind === 'anthropic-gateway' ? 'Gateway key (optional)'
    : p.kind === 'gemini-cli' ? 'GEMINI_API_KEY (optional)'
    : p.kind === 'codex-cli' ? 'OPENAI_API_KEY (optional)' : 'Anthropic API key';
  return html`<${SettingsGroup} id=${'pv-' + p.id} title=${(index + 1) + '. ' + (p.name || info.label)} desc=${info.desc}>
    <${SettingsRow} label="Status" desc=${(p.problems || []).join(' · ') || (p.path ? 'Binary: ' + maskHome(p.path) : '')}
      tags=${[{ text: status, tone: status === 'Ready' ? 'ok' : status === 'Off' ? '' : 'warn' }]}>
      <div class="st-actions">
        <button type="button" class="btn btn-sm" disabled=${index === 0} aria-label="Move up" title="Run earlier" onClick=${() => onMove(-1)}>↑</button>
        <button type="button" class="btn btn-sm" disabled=${index === count - 1} aria-label="Move down" title="Run later" onClick=${() => onMove(1)}>↓</button>
        <${Toggle} id=${'pv-on-' + p.id} checked=${p.enabled} label="Enabled" onChange=${(v) => set({ enabled: v })} />
      </div>
    <//>
    <${SettingsRow} label="Name" labelFor=${'pv-name-' + p.id}><${TextField} id=${'pv-name-' + p.id} value=${p.name} placeholder=${info.label} onInput=${(v) => set({ name: v })} /><//>
    <${SettingsRow} label="Type" labelFor=${'pv-kind-' + p.id}>
      <${SelectField} id=${'pv-kind-' + p.id} value=${p.kind} options=${Object.keys(KIND_INFO).map((k) => ({ value: k, label: KIND_INFO[k].label }))}
        onChange=${(v) => set({ kind: v, args: (KIND_INFO[v] && KIND_INFO[v].args) ? KIND_INFO[v].args.slice() : p.args })} /><//>
    ${CLI_KINDS.has(p.kind) ? html`
      <${SettingsRow} label="Binary / path" desc="Leave blank for default on PATH, or paste the full path to the executable." labelFor=${'pv-cmd-' + p.id}>
        <${TextField} id=${'pv-cmd-' + p.id} mono=${true} value=${p.command} placeholder=${info.cmd || 'C:\\path\\to\\cli.exe'} onInput=${(v) => set({ command: v })} /><//>
      <${SettingsRow} label="Extra arguments" desc="Optional flags passed right after the binary, separated by spaces." labelFor=${'pv-args-' + p.id}>
        <${TextField} id=${'pv-args-' + p.id} mono=${true} value=${(p.args || []).join(' ')} placeholder=${(info.args || []).join(' ') || '--no-daemon'} onInput=${(v) => set({ args: v.split(/\s+/).filter(Boolean) })} /><//>` : null}
    ${p.kind === 'anthropic-gateway' ? html`
      <${SettingsRow} label="Base URL" desc="ANTHROPIC_BASE_URL of the gateway." labelFor=${'pv-url-' + p.id}><${TextField} id=${'pv-url-' + p.id} mono=${true} value=${p.base_url} placeholder="http://localhost:4000" onInput=${(v) => set({ base_url: v })} /><//>` : null}
    ${!saved && SECRET_KINDS.has(p.kind) ? html`<${SettingsBlock}><${Note}>Save providers first to store an encrypted key or run Test.<//><//>` : null}
    ${saved && SECRET_KINDS.has(p.kind) ? html`
      <${SettingsRow} label=${secretLabel}
        desc=${p.secret && p.secret.set ? 'Saved: ' + p.secret.masked + '. Paste a new value to replace.' : 'Stored encrypted for your Windows user.'} labelFor=${'pv-secret-' + p.id}>
        <div class="st-actions"><${TextField} id=${'pv-secret-' + p.id} type="password" mono=${true} value=${secret} placeholder=${p.secret && p.secret.set ? p.secret.masked : 'sk-...'} onInput=${setSecret} />
          <button type="button" class="btn btn-sm" disabled=${!secret && !(p.secret && p.secret.set)} onClick=${saveSecret}>${secret ? 'Save key' : 'Remove'}</button></div><//>` : null}
    <${SettingsRow} label="Models" desc="Default orchestrator and subagent models for this provider." labelFor=${'pv-mo-' + p.id}>
      <div class="st-actions">
        <${SelectField} id=${'pv-mo-' + p.id} label="Orchestrator model" value=${models.orchestrator || ''} options=${Object.keys(modelMap).map((m) => ({ value: m, label: 'Orchestrator: ' + modelMap[m] }))}
          onChange=${(v) => set({ models: { ...models, orchestrator: v } })} />
        <${SelectField} id=${'pv-ma-' + p.id} label="Agents model" value=${models.agents || ''} options=${Object.keys(modelMap).map((m) => ({ value: m, label: 'Agents: ' + modelMap[m] }))}
          onChange=${(v) => set({ models: { ...models, agents: v } })} /></div><//>
    <${SettingsBlock}>
      <div class="st-actions st-actions-end">
        ${result ? html`<span class=${'st-test ' + (result.ok ? 'is-ok' : 'is-err')} role="status">${result.ok ? `OK in ${result.seconds}s${result.model ? ' · ' + result.model : ''}` : 'Failed: ' + (result.error || 'no answer')}</span>` : null}
        <button type="button" class="btn btn-sm" disabled=${testing || !saved} onClick=${test}>${testing ? 'Testing…' : 'Test'}</button>
        <button type="button" class="btn btn-sm btn-danger" disabled=${count === 1} onClick=${onRemove}>Remove</button>
      </div><//>
  <//>`;
}

export function ProvidersSection() {
  const [data, setData] = useState(null);
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState('anthropic-api-key');
  const [hiddenClis, setHiddenClis] = useState(() => readStored(HIDDEN_CLIS_KEY, []));
  const load = async () => { try { const r = await appApi.get('settings/providers'); setData(r); setDraft(r.providers); setError(''); } catch (e) { setError(e.message); } };
  useEffect(() => { load(); }, []);
  if (error) return html`<${Note} kind="err">${error}<//>`;
  if (!draft) return html`<${Loading} text="Reading the providers…" />`;
  const dirty = JSON.stringify(draft.map(strip)) !== JSON.stringify(data.providers.map(strip));
  const update = (i, p) => setDraft(draft.map((x, j) => (j === i ? p : x)));
  const move = (i, step) => { const next = draft.slice(); const [item] = next.splice(i, 1); next.splice(i + step, 0, item); setDraft(next); };
  const save = async () => {
    try { const r = await appApi.post('settings/providers', { providers: draft.map(strip) }); setData(r); setDraft(r.providers); toast('Providers saved. The next loop uses this order.', 'ok'); }
    catch (e) { toast(e.message, 'err'); }
  };
  const add = () => {
    const info = KIND_INFO[adding] || {};
    setDraft([...draft, { id: newId(adding, draft.map((p) => p.id)), name: info.label || adding, kind: adding, enabled: true, command: '', args: (info.args || []).slice(), base_url: '', models: { orchestrator: '', agents: '' }, problems: [] }]);
  };
  const detected = (data.detected_clis || []).filter((c) => !hiddenClis.includes(c.id));
  const hideCli = (id) => { const next = [...new Set([...hiddenClis, id])]; setHiddenClis(next); writeStored(HIDDEN_CLIS_KEY, next); };
  const restoreClis = () => { setHiddenClis([]); writeStored(HIDDEN_CLIS_KEY, []); };
  const addDetected = (cli) => setDraft([...draft, {
    id: newId(cli.id, draft.map((p) => p.id)), name: cli.label, kind: cli.kind, enabled: true,
    command: '', args: (cli.default_args || []).slice(), base_url: '', models: { orchestrator: '', agents: '' }, problems: [],
  }]);
  return html`
    <${SettingsGroup} id="pv-detected" title="CLIs on this machine" desc=${'Active: ' + ((data.active && (data.active.cli_label + (data.active.auto_detected ? ' (auto-detected)' : ''))) || 'none') + '. Add any CLI to configure its path/key, or hide ones you do not use.'}>
      ${detected.map((cli) => {
        const already = draft.some((p) => p.kind === cli.kind);
        return html`<${SettingsRow} key=${cli.id} label=${cli.label} desc=${cli.found ? maskHome(cli.path) : 'Not found on PATH — add to set a custom binary path'}
          tags=${[{ text: cli.found ? 'Found' : 'Not found', tone: cli.found ? 'ok' : 'warn' }]}>
          <div class="st-actions">
            ${already ? html`<span class="st-state is-ok">Added</span>`
              : html`<button type="button" class="btn btn-sm" onClick=${() => addDetected(cli)}>${cli.found ? 'Add' : 'Configure'}</button>`}
            ${!already ? html`<button type="button" class="btn btn-sm btn-ghost" title="Hide from this list" onClick=${() => hideCli(cli.id)}>Hide</button>` : null}
          </div><//>`;
      })}
      ${hiddenClis.length ? html`<${SettingsBlock}><button type="button" class="btn btn-sm btn-ghost" onClick=${restoreClis}>Show ${hiddenClis.length} hidden CLI(s)</button><//>` : null}
    <//>
    <${SettingsGroup} id="pv-order" title="Run order" desc="The loop uses the first enabled provider. On a usage limit or sign-in error, it moves to the next automatically.">
      <${SettingsBlock}><ol class="st-order">${draft.map((p, i) => html`<li key=${p.id} class=${p.enabled ? '' : 'is-off'}>${p.name || p.id}<span class="st-order-kind">${(KIND_INFO[p.kind] || {}).label || p.kind}</span></li>`)}</ol><//>
      <${SettingsRow} label="Add a provider" labelFor="pv-add-kind">
        <div class="st-actions"><${SelectField} id="pv-add-kind" value=${adding} options=${Object.keys(KIND_INFO).map((k) => ({ value: k, label: KIND_INFO[k].label }))} onChange=${setAdding} />
          <button type="button" class="btn btn-sm" onClick=${add}>Add</button></div><//>
    <//>
    ${draft.map((p, i) => html`<${ProviderCard} key=${p.id} p=${p} index=${i} count=${draft.length} saved=${data.providers.some((x) => x.id === p.id)} onChange=${(next) => update(i, next)} onMove=${(step) => move(i, step)}
      onRemove=${() => setDraft(draft.filter((_, j) => j !== i))} onSecretSaved=${load} />`)}
    <div class="st-savebar" hidden=${!dirty}>
      <button type="button" class="btn btn-sm btn-ghost" onClick=${() => setDraft(data.providers)}>Discard</button>
      <button type="button" class="btn btn-sm btn-primary" id="pv-save" onClick=${save}>Save providers</button></div>`;
}

function strip(p) {
  return { id: p.id, name: p.name, kind: p.kind, enabled: !!p.enabled, command: p.command || '', args: p.args || [], base_url: p.base_url || '', models: p.models || { orchestrator: '', agents: '' } };
}
