/* First-run onboarding carousel (Maestri-style): full-screen centered card with visual illustration, headline, subtitle,
   "Continuar" pill button and step dots. Opens on first visit and whenever the "?" button is clicked (replaces the old Why dialog).
   Also exports OnboardingSettingsGroup for Settings > General so users can review or relaunch the walkthrough steps. */
import { html, render, useState, useEffect } from '../util/preact.js';
import { readStored, writeStored } from '../util/storage.js';
import { SettingsGroup, SettingsRow, Toggle } from './settings_ui.js';

const SEEN_KEY = 'rollo.onboarding.seen.v1';
const AUTO_KEY = 'rollo.onboarding.auto.v1';

export const ONBOARDING_STEPS = [
  {
    id: 'loop',
    title: 'Loops guiados por spec.',
    body: 'Cada feature passa por especificação, revisão, implementação e verificação — tudo salvo em arquivos legíveis dentro de .specs/.',
    note: 'O Rollo Loop orquestra tudo localmente, sem enviar seu código para servidores externos.',
    art: 'loop',
  },
  {
    id: 'agents',
    title: 'Agentes que trabalham em equipe.',
    body: 'Spec-writer, executor, verifier e quality-gate rodam em paralelo por feature, com guardrails bloqueando git push e edições fora de escopo.',
    note: 'Você aprova o roadmap, responde decisões e acompanha cada turno em tempo real.',
    art: 'agents',
  },
  {
    id: 'providers',
    title: 'Use o CLI ou API que preferir.',
    body: 'Configure Claude Code, Gemini CLI, Codex, Antigravity, OpenCode ou API tokens na ordem que quiser. Se um atingir limite, o próximo assume.',
    note: 'O Rollo Loop detecta automaticamente os CLIs instalados na sua máquina.',
    art: 'providers',
  },
  {
    id: 'skills',
    title: 'Skills e padrões sob medida.',
    body: 'Defina por etapa quais skills cada agente usa e adicione suas próprias regras de nomenclatura e código — sem depender de nenhum toolkit fixo.',
    note: 'Comece abrindo uma pasta ou criando um novo projeto na tela inicial.',
    art: 'skills',
  },
];

function StepIllustration({ art }) {
  if (art === 'agents') {
    return html`<div class="ob-stage">
      <div class="ob-win"><div class="ob-win-h"><span>${'>_ spec-writer'}</span></div><div class="ob-win-b"><span class="ob-cmd">$ /orchestrator</span><span>writing spec.md…</span></div><div class="ob-win-f">~/project</div></div>
      <div class="ob-win"><div class="ob-win-h"><span>${'>_ executor'}</span></div><div class="ob-win-b"><span class="ob-cmd">$ implement feat</span><span>tests & lint ok</span></div><div class="ob-win-f">~/project</div></div>
      <div class="ob-note-card"><strong>Quality Gate</strong><span>Naming ✓</span><span>Security ✓</span><span>Standards ✓</span></div>
    </div>`;
  }
  if (art === 'providers') {
    return html`<div class="ob-stage ob-stage-chips">
      <div class="ob-chip is-on">Claude Code</div>
      <div class="ob-chip is-on">Gemini CLI</div>
      <div class="ob-chip">Codex</div>
      <div class="ob-chip is-on">Antigravity</div>
      <div class="ob-chip">OpenCode</div>
      <div class="ob-chip">API Token</div>
    </div>`;
  }
  if (art === 'skills') {
    return html`<div class="ob-stage ob-stage-cols">
      <div class="ob-mini-card"><strong>Orchestrator</strong><span>roadmap · state</span></div>
      <div class="ob-mini-card"><strong>Executor</strong><span>suas skills · padrões</span></div>
      <div class="ob-mini-card"><strong>Verifier</strong><span>checks · E2E</span></div>
    </div>`;
  }
  return html`<div class="ob-stage ob-stage-cols">
    <div class="ob-mini-card"><strong>1. Planejar</strong><span>.specs/ROADMAP.md</span></div>
    <div class="ob-mini-card"><strong>2. Executar</strong><span>worktree + guard</span></div>
    <div class="ob-mini-card"><strong>3. Entregar</strong><span>revisão e PR</span></div>
  </div>`;
}

let host = null;
function closeOnboarding() {
  writeStored(SEEN_KEY, true);
  if (host) { render(null, host); host.remove(); host = null; }
}

function OnboardingOverlay({ initialStep = 0 }) {
  const [step, setStep] = useState(initialStep);
  const current = ONBOARDING_STEPS[step] || ONBOARDING_STEPS[0];
  const last = step === ONBOARDING_STEPS.length - 1;
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') closeOnboarding();
      else if (e.key === 'ArrowRight') setStep((s) => Math.min(ONBOARDING_STEPS.length - 1, s + 1));
      else if (e.key === 'ArrowLeft') setStep((s) => Math.max(0, s - 1));
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  return html`<div class="ob-backdrop" role="dialog" aria-modal="true" aria-label="Primeiros passos no Rollo Loop">
    <button type="button" class="ob-close" aria-label="Fechar" title="Fechar (Esc)" onClick=${closeOnboarding}>✕</button>
    <div class="ob-center">
      <div class="ob-canvas"><${StepIllustration} art=${current.art} /></div>
      <h2 class="ob-title">${current.title}</h2>
      <p class="ob-body">${current.body}</p>
      <div class="ob-info"><span class="ob-info-ic" aria-hidden="true">i</span><span>${current.note}</span></div>
      <div class="ob-actions">
        ${step > 0 ? html`<button type="button" class="ob-back" onClick=${() => setStep(step - 1)}>Voltar</button>` : null}
        <button type="button" class="ob-next" onClick=${() => (last ? closeOnboarding() : setStep(step + 1))}>${last ? 'Começar' : 'Continuar'}</button>
      </div>
      <div class="ob-dots" role="tablist" aria-label="Etapas">
        ${ONBOARDING_STEPS.map((s, i) => html`<button key=${s.id} type="button" role="tab" aria-selected=${String(i === step)} aria-label=${s.title}
          class=${'ob-dot' + (i === step ? ' is-on' : '')} onClick=${() => setStep(i)} />`)}
      </div>
    </div>
  </div>`;
}

export function openWhy(initialStep = 0) {
  if (!host) {
    host = document.createElement('div');
    host.id = 'rollo-onboarding-host';
    document.body.appendChild(host);
  }
  render(html`<${OnboardingOverlay} initialStep=${initialStep} />`, host);
}

/** Opens automatically on first run unless disabled in Settings. */
export function openWhyOnFirstVisit() {
  if (readStored(AUTO_KEY, true) && !readStored(SEEN_KEY, false)) openWhy(0);
}

/** The "?" button in the header: launches the Maestri-style onboarding walkthrough. */
export function WhyButton() {
  return html`<button type="button" class="btn btn-ghost btn-help" aria-label="Primeiros passos" title="Primeiros passos no Rollo Loop" onClick=${() => openWhy(0)}>?</button>`;
}

/** Settings > General section to review the onboarding steps and relaunch the walkthrough. */
export function OnboardingSettingsGroup() {
  const [auto, setAuto] = useState(() => readStored(AUTO_KEY, true));
  const toggleAuto = (v) => { setAuto(v); writeStored(AUTO_KEY, v); };
  return html`<${SettingsGroup} id="st-onboarding" title="Passo a passo inicial" desc="Guia interativo exibido na primeira abertura e pelo botão ? no topo.">
    <${SettingsRow} label="Mostrar na primeira abertura" desc="Abre o passo a passo automaticamente quando o Rollo Loop é instalado do zero.">
      <${Toggle} id="st-ob-auto" label="Mostrar na primeira abertura" checked=${auto} onChange=${toggleAuto} />
    <//>
    ${ONBOARDING_STEPS.map((s, i) => html`<${SettingsRow} key=${s.id} label=${`${i + 1}. ${s.title}`} desc=${s.body}>
      <button type="button" class="btn btn-sm" onClick=${() => openWhy(i)}>Ver etapa</button>
    <//>`)}
    <${SettingsRow} label="Abrir passo a passo completo" desc="Reabre todas as etapas do início.">
      <button type="button" class="btn btn-sm btn-primary" id="st-tour-restart" onClick=${() => openWhy(0)}>Abrir guia</button>
    <//>
  <//>`;
}
