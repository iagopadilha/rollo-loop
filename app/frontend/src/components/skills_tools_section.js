/* Settings > Skills and MCP:
   - Per-stage skills (Orchestrator, Planning, Spec writer, Executor, Verifier) + global extra skills,
     with search, source filters (All / User / Gemini / Plugin) and Selected-only filter.
   - MCP servers section below. */
import { html, useState, useEffect } from '../util/preact.js';
import { appApi, projectIdFromUrl } from '../api/api_client.js';
import { toast } from './toast.js';
import { McpServersSection } from './mcp_servers_section.js';

const TIMEOUT_MS = 15000;
const KEY = 'loop_extra_skills';
const sameSet = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));

const SOURCE_FILTERS = [
  ['all', 'All sources'],
  ['user', 'User'],
  ['gemini', 'Gemini'],
  ['plugin', 'Plugins'],
];

function matchesSource(skill, filter) {
  if (filter === 'all') return true;
  const src = String(skill.source || '').toLowerCase();
  if (filter === 'user') return src === 'user' || src === 'project' || src === 'agents';
  if (filter === 'gemini') return src.includes('gemini');
  if (filter === 'plugin') return src.includes('plugin');
  return true;
}

function SkillsGroup() {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('executor');
  const [chosen, setChosen] = useState(new Set());
  const [saved, setSaved] = useState(new Set());
  const [stageChosen, setStageChosen] = useState({});
  const [query, setQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [selectedOnly, setSelectedOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = (d) => {
    setData(d);
    const s = new Set(d.released || []);
    setChosen(s); setSaved(s);
    const map = {};
    for (const p of d.profiles || []) map[p.id] = new Set(p.skills || []);
    setStageChosen(map);
  };
  useEffect(() => {
    const project = projectIdFromUrl();
    appApi.get('settings/skills' + (project ? '?project=' + encodeURIComponent(project) : ''), TIMEOUT_MS).then(load).catch((e) => setError(e.message));
  }, []);

  if (error && !data) return html`<div class="nl-err" role="alert">Could not read the skills: ${error}</div>`;
  if (!data) return html`<div class="nl-msg" role="status"><div class="spinner" aria-hidden="true" /><span>loading skills…</span></div>`;

  const skills = data.skills || [];
  const profiles = data.profiles || [];
  const activeProfile = tab === 'extra' ? null : profiles.find((p) => p.id === tab) || null;
  const currentSet = activeProfile ? (stageChosen[activeProfile.id] || new Set()) : chosen;
  const savedSet = activeProfile ? new Set(activeProfile.skills || []) : saved;
  const listed = new Set(skills.map((s) => s.name));
  const hidden = [...currentSet].filter((n) => !listed.has(n));

  const needle = query.trim().toLowerCase();
  const shown = skills.filter((s) => {
    if (!matchesSource(s, sourceFilter)) return false;
    const isChecked = activeProfile ? currentSet.has(s.name) : (s.default || chosen.has(s.name));
    if (selectedOnly && !isChecked) return false;
    if (!needle) return true;
    return (s.name + ' ' + s.description + ' ' + s.source).toLowerCase().includes(needle);
  });

  const toggle = (name, on) => {
    if (activeProfile) {
      setStageChosen((old) => {
        const next = new Set(old[activeProfile.id] || []);
        if (on) next.add(name); else next.delete(name);
        return { ...old, [activeProfile.id]: next };
      });
    } else {
      setChosen((old) => { const next = new Set(old); if (on) next.add(name); else next.delete(name); return next; });
    }
  };
  const setShown = (on) => {
    if (activeProfile) {
      setStageChosen((old) => {
        const next = new Set(old[activeProfile.id] || []);
        for (const s of shown) { if (on) next.add(s.name); else next.delete(s.name); }
        return { ...old, [activeProfile.id]: next };
      });
    } else {
      setChosen((old) => {
        const next = new Set(old);
        for (const s of shown) { if (s.default) continue; if (on) next.add(s.name); else next.delete(s.name); }
        return next;
      });
    }
  };
  const changed = !sameSet(currentSet, savedSet);
  const save = async () => {
    setBusy(true); setError('');
    try {
      if (activeProfile) {
        const next = await appApi.post('settings/skills/profiles', { profile: activeProfile.id, skills: [...currentSet] }, TIMEOUT_MS);
        load(next);
        toast(`Skills for ${activeProfile.label} saved.`, 'ok');
      } else {
        await appApi.post('settings', { key: KEY, value: [...chosen], confirm: true }, TIMEOUT_MS);
        setSaved(new Set(chosen)); toast('Extra skills saved.', 'ok');
      }
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const resetStage = async () => {
    if (!activeProfile) return;
    setBusy(true); setError('');
    try {
      const next = await appApi.post('settings/skills/profiles', { profile: activeProfile.id, reset: true }, TIMEOUT_MS);
      load(next);
      toast(`${activeProfile.label} skills reset to default.`, 'ok');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  return html`<div class="sk-group" id="st-skills">
    <h4 class="sk-title">Skills by stage</h4>
    <p class="st-desc">Choose which skills each part of the loop uses (no craft-dev-toolkit required). Skills from Claude, Gemini, Antigravity and installed plugins are discovered automatically.</p>
    ${profiles.length ? html`<div class="st-seg" role="tablist" aria-label="Skill stage" style="flex-wrap:wrap">
      ${profiles.map((p) => html`<button key=${p.id} type="button" role="tab" aria-selected=${String(tab === p.id)} class=${'st-seg-opt' + (tab === p.id ? ' is-on' : '')} onClick=${() => setTab(p.id)}>
        ${p.label}${p.customized ? ' · custom' : ''}</button>`)}
      <button type="button" role="tab" aria-selected=${String(tab === 'extra')} class=${'st-seg-opt' + (tab === 'extra' ? ' is-on' : '')} onClick=${() => setTab('extra')}>All stages (extra)</button>
    </div>` : null}
    ${activeProfile ? html`<div class="st-desc">${activeProfile.description} — <strong>${currentSet.size}</strong> selected.</div>` : null}
    <div class="sk-bar">
      <label class="sr-only" for="st-search">Search skills</label>
      <input id="st-search" class="st-input" type="search" autocomplete="off" spellcheck="false" placeholder="Search skills by name, description or source…"
        value=${query} onInput=${(e) => setQuery(e.currentTarget.value)} />
      <button type="button" class="btn btn-sm" id="st-all" disabled=${busy || !shown.length} onClick=${() => setShown(true)}>Select shown</button>
      <button type="button" class="btn btn-sm" id="st-none" disabled=${busy || !shown.length} onClick=${() => setShown(false)}>Clear shown</button>
    </div>
    <div class="sk-filters">
      ${SOURCE_FILTERS.map(([id, label]) => html`<button key=${id} type="button" class=${'sk-pill' + (sourceFilter === id ? ' is-on' : '')} onClick=${() => setSourceFilter(id)}>${label}</button>`)}
      <button type="button" class=${'sk-pill' + (selectedOnly ? ' is-on' : '')} onClick=${() => setSelectedOnly(!selectedOnly)}>Selected only</button>
      <span class="st-desc" id="st-count" style="margin-left:auto">${shown.length} of ${skills.length} shown</span>
    </div>
    ${data.standards_warning ? html`<div class="nl-box sk-warn" id="st-standards-warning" role="status">${data.standards_warning}</div>` : null}
    ${skills.length ? html`<ul class="sk-list" aria-label="Skills">${shown.map((s) => {
      const checked = activeProfile ? currentSet.has(s.name) : (s.default || chosen.has(s.name));
      const locked = !activeProfile && s.default;
      return html`<li class="sk-row" key=${s.name}>
        <div class="sk-row-head">
          <label class="nl-check" for=${'st-' + s.name}><input type="checkbox" id=${'st-' + s.name} checked=${checked} disabled=${busy || locked}
            onChange=${(e) => toggle(s.name, e.currentTarget.checked)} /><span class="mono">${s.name}</span></label>
          <span class="sk-badge">${locked ? 'always · ' : ''}${s.source}</span>
        </div>
        ${s.description ? html`<span class="sk-src">${s.description}</span>` : null}</li>`;
    })}</ul>
      ${shown.length ? null : html`<div class="st-empty">No skill matches the current search and filters.</div>`}`
      : html`<div class="st-empty">No skill was found on this machine.</div>`}
    ${error ? html`<div class="nl-err" role="alert">${error}</div>` : null}
    <div class="st-actions">
      <button type="button" class="btn btn-sm btn-primary" id="st-save" disabled=${busy || !changed} onClick=${save}>${activeProfile ? `Save ${activeProfile.label}` : 'Save extra skills'}</button>
      ${activeProfile && activeProfile.customized ? html`<button type="button" class="btn btn-sm btn-ghost" disabled=${busy} onClick=${resetStage}>Reset to default</button>` : null}
    </div>
  </div>`;
}

export function SkillsToolsSection() {
  return html`<section class="mcp-section" id="set-skills-tools" aria-labelledby="set-sk-title">
    <${SkillsGroup} />
    <${McpServersSection} />
  </section>`;
}
