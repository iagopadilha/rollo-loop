/* Settings > Agents and Quality Gate:
   - Agents: model selector populated dynamically from the user's enabled AI providers (+ custom model option).
   - Quality Gate: checks (block/warn/off) + clear link to Skills (base coding standards) + editable custom naming/code rules sent in policy.json. */
import { html, useState, useEffect } from '../util/preact.js';
import { appApi } from '../api/api_client.js';
import { toast } from '../components/toast.js';
import { navigate } from './panel/router.js';
import { SettingsGroup, SettingsRow, SettingsBlock, Toggle, SelectField, TextField, TextArea, Note, Loading } from '../components/settings_ui.js';

const ROLE = {
  'brownfield-mapper': 'Maps an existing codebase once (stack, architecture, conventions) so the other agents read it on demand.',
  'spec-writer': 'Writes the spec of one feature: requirements with IDs, acceptance criteria, design and tasks.',
  'spec-reviewer': 'Reviews the spec before any code (gate). Off: the spec is checked by code only (harness spec-lint).',
  executor: 'Implements the feature from the approved spec, inside its paths, using the configured stage skills.',
  verifier: 'Runs verification (tests, build, typecheck, lint).',
  'verifier-flow': 'Validates the user flow end to end (API with curl, UI with Playwright) when E2E is on.',
  'quality-gate': 'Reviews the finished diff: spec, security, standards, naming, size and patterns. Blocks or warns per check.',
};
const STEPS = [
  ['Spec', 'spec-writer'], ['Review', 'spec-reviewer'], ['Build', 'executor'], ['Verify', 'verifier'], ['Quality', 'quality-gate'], ['Commit', null],
];
const LEVEL_LABEL = { block: 'Block', warn: 'Warn', off: 'Off' };

function Pipeline({ agents }) {
  const byName = Object.fromEntries(agents.map((a) => [a.name, a]));
  return html`<ol class="st-pipeline" aria-label="What one feature goes through">${STEPS.map(([step, name]) => {
    const agent = name ? byName[name] : null;
    const off = agent && !agent.enabled;
    const model = agent ? (agent.model || agent.default_model || 'default') : 'the loop';
    return html`<li key=${step} class=${off ? 'is-off' : ''}><span class="st-pipeline-step">${step}</span>
      <span class="st-pipeline-who">${name ? (off ? 'skipped' : name) : 'engine'}</span><span class="st-pipeline-model">${off ? '' : model}</span></li>`;
  })}</ol>`;
}

export function AgentsSection() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [customFor, setCustomFor] = useState({});
  useEffect(() => { appApi.get('settings/agents').then(setData).catch((e) => setError(e.message)); }, []);
  if (error) return html`<${Note} kind="err">${error}<//>`;
  if (!data) return html`<${Loading} text="Reading the agents…" />`;
  const available = data.available_models || [{ id: 'opus', label: 'Opus' }, { id: 'sonnet', label: 'Sonnet' }, { id: 'haiku', label: 'Haiku' }];
  const knownIds = new Set(available.map((m) => m.id));
  const save = async (name, patch) => {
    const next = data.agents.map((a) => (a.name === name ? { ...a, ...patch } : a));
    const body = { agents: Object.fromEntries(next.map((a) => [a.name, { enabled: a.enabled, model: a.model || '' }])) };
    try { setData(await appApi.post('settings/agents', body)); toast('Saved. The next turn follows it.', 'ok'); } catch (e) { toast(e.message, 'err'); }
  };
  return html`
    <${SettingsGroup} id="ag-preview" title="What a loop runs" desc="Each feature goes through these steps, one lane per feature, several lanes at once.">
      <${SettingsBlock}><${Pipeline} agents=${data.agents} /><//>
    <//>
    <${SettingsGroup} id="ag-list" title="Agents & models" desc="Models are populated from your enabled AI providers (Settings > AI providers). Pick a provider model or choose Custom to type any model ID.">
      ${!data.folder_found ? html`<${SettingsBlock}><${Note} kind="warn">The plugin's agents folder was not found: install the plugin (Settings > System).<//><//>` : null}
      ${data.agents.map((a) => {
        const isCustom = (a.name in customFor) || (a.model && !knownIds.has(a.model));
        const options = [
          { value: '', label: 'Default (' + (a.default_model || 'inherit') + ')' },
          ...available.map((m) => ({ value: m.id, label: m.provider ? `${m.label} (${m.provider})` : m.label })),
          { value: '__custom__', label: 'Custom model ID…' },
        ];
        const selectVal = isCustom ? '__custom__' : (a.model || '');
        const customDraft = a.name in customFor ? customFor[a.name] : (a.model || '');
        return html`<${SettingsRow} key=${a.name} rowKey=${a.name} label=${a.name} desc=${ROLE[a.name] || a.description} labelFor=${'ag-model-' + a.name}
          tags=${a.optional ? [{ text: 'optional · on by default' }] : [{ text: 'required' }]}>
          <div class="st-actions">
            <${SelectField} id=${'ag-model-' + a.name} label=${'Model of ' + a.name} value=${selectVal} disabled=${!a.enabled} options=${options}
              onChange=${(v) => {
                if (v === '__custom__') setCustomFor({ ...customFor, [a.name]: a.model || '' });
                else { const next = { ...customFor }; delete next[a.name]; setCustomFor(next); save(a.name, { model: v }); }
              }} />
            ${isCustom ? html`<${TextField} mono=${true} value=${customDraft} placeholder="e.g. gemini-2.5-pro" onInput=${(v) => setCustomFor({ ...customFor, [a.name]: v })} />
              <button type="button" class="btn btn-sm btn-primary" disabled=${!customDraft.trim() || customDraft.trim() === a.model} onClick=${() => save(a.name, { model: customDraft.trim() })}>Set</button>` : null}
            ${a.optional ? html`<${Toggle} id=${'ag-on-' + a.name} label=${'Run ' + a.name} checked=${a.enabled} onChange=${(v) => save(a.name, { enabled: v })} />` : null}
          </div><//>`;
      })}
    <//>`;
}

export function QualitySection() {
  const [data, setData] = useState(null);
  const [rules, setRules] = useState('');
  const [error, setError] = useState('');
  const load = (d) => { setData(d); setRules(d.custom_rules || ''); };
  useEffect(() => { appApi.get('settings/quality').then(load).catch((e) => setError(e.message)); }, []);
  if (error) return html`<${Note} kind="err">${error}<//>`;
  if (!data) return html`<${Loading} text="Reading the quality gate…" />`;
  const saveCheck = async (id, level) => {
    const checks = Object.fromEntries(data.checks.map((c) => [c.id, c.id === id ? level : c.level]));
    try { load(await appApi.post('settings/quality', { checks })); toast('Saved. The next quality gate uses it.', 'ok'); } catch (e) { toast(e.message, 'err'); }
  };
  const rulesDirty = rules.trim() !== String(data.custom_rules || '').trim();
  const saveRules = async () => {
    try { load(await appApi.post('settings/quality', { custom_rules: rules })); toast('Custom standards rules saved.', 'ok'); } catch (e) { toast(e.message, 'err'); }
  };
  return html`
    <${SettingsGroup} id="qg-source" title="Where coding & naming standards come from"
      desc="Base conventions (architecture, layers, naming, UI patterns) come from the Skills active in Executor and Spec writer, plus each project's CLAUDE.md ## Standards section.">
      <${SettingsRow} label="Stage skills" desc="Configure which skills define your backend, frontend and review standards.">
        <button type="button" class="btn btn-sm" onClick=${() => navigate('/settings/mcp')}>Open Skills & MCP</button>
      <//>
    <//>
    <${SettingsGroup} id="qg-rules" title="Custom naming & coding rules (optional)"
      desc="Written into policy.json every turn and enforced alongside your active Skills by Executor and Quality Gate.">
      <${SettingsRow} label="Additional rules" stack=${true} labelFor="qg-custom-rules"
        desc="One rule per line (e.g. naming conventions, forbidden abbreviations, file naming, language).">
        <${TextArea} id="qg-custom-rules" rows=${5} value=${rules}
          placeholder="- Use descriptive names (never temp, data, helper, mgr)\n- Services end with Service, repositories with Repository\n- Keep functions under 50 lines"
          onInput=${setRules} />
        <div class="st-actions" style="margin-top:8px">
          <button type="button" class="btn btn-sm btn-primary" disabled=${!rulesDirty} onClick=${saveRules}>Save rules</button>
          ${rulesDirty ? html`<button type="button" class="btn btn-sm btn-ghost" onClick=${() => setRules(data.custom_rules || '')}>Discard</button>` : null}
        </div>
      <//>
    <//>
    <${SettingsGroup} id="qg-checks" title="Quality gate checks"
      desc="After lint and verification, the quality-gate agent reviews each finished feature once. Block sends the feature back to the executor; Warn only reports.">
      ${data.checks.map((c) => html`<${SettingsRow} key=${c.id} rowKey=${c.id} label=${c.id[0].toUpperCase() + c.id.slice(1)} desc=${c.text}>
        <div class="st-seg" role="radiogroup" aria-label=${'Level of the ' + c.id + ' check'}>${data.levels.map((level) => html`<button key=${level} type="button" role="radio"
          aria-checked=${String(c.level === level)} tabindex=${c.level === level ? 0 : -1} class=${'st-seg-opt' + (c.level === level ? ' is-on' : '')} onClick=${() => saveCheck(c.id, level)}>${LEVEL_LABEL[level]}</button>`)}</div><//>`)}
    <//>`;
}
