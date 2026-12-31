import React from 'react';
import { Plus, Sliders, X } from 'lucide-react';

const base = [
  ['experienceWeight', 'Experience'],
  ['skillsWeight', 'Skills'],
  ['educationWeight', 'Education']
];

function totalWeight(value) {
  return base.reduce((sum, [key]) => sum + Number(value[key]), 0) +
    value.customComponents.reduce((sum, item) => sum + Number(item.weight), 0);
}

export function scoringError(value) {
  const names = new Set(base.map(([, name]) => name.toLowerCase()));
  const weights = [...base.map(([key]) => value[key]), ...value.customComponents.map(item => item.weight)];
  if (weights.some(w => w === '' || w < 0 || w > 100)) return 'Enter weights between 0 and 100.';
  if (!totalWeight(value)) return 'At least one scoring weight must be positive.';
  for (const component of value.customComponents) {
    const label = component.label.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!label || names.has(label)) return 'Give each component a unique name.';
    names.add(label);
    const terms = splitTerms(component.terms);
    if (!terms.length || terms.length > 30 || terms.some(t => t.length > 100)) {
      return 'Enter 1 to 30 phrases per component, each up to 100 characters.';
    }
  }
  return '';
}

const splitTerms = text => text.split(',').map(term => term.trim()).filter(Boolean);

export const scoringPayload = value => ({
  ...value,
  customComponents: value.customComponents.map(item => ({ ...item, terms: splitTerms(item.terms) }))
});

function Weight({ name, amount, total, change }) {
  const share = total ? Math.round(1000 * amount / total) / 10 : 0;
  return <div className="flex items-center gap-3">
    <input type="range" aria-label={name + ' slider'} className="flex-1 min-w-0 accent-blue-600"
      min="0" max="100" value={amount || 0} onChange={e => change(Number(e.target.value))}/>
    <input type="number" aria-label={name + ' weight'} className="w-16 rounded-md border border-slate-300 px-2 py-1.5 text-sm"
      min="0" max="100" value={amount} onChange={e => change(e.target.value === '' ? '' : Number(e.target.value))}/>
    <span className="w-14 text-right text-sm font-semibold text-blue-700">{share}%</span>
  </div>;
}

export default function ScoringWeights({ value, change }) {
  const items = value.customComponents;
  const total = totalWeight(value);
  const setItems = customComponents => change({ ...value, customComponents });
  const update = (index, patch) => setItems(items.map((item, i) => i === index ? { ...item, ...patch } : item));

  return <section className="space-y-4 border-t border-slate-100 pt-5">
    <h3 className="flex items-center gap-2 font-semibold"><Sliders size={17}/> Scoring weights</h3>
    <p className="quiet">Set each weight from 0 to 100. The percentage shows its share of the final score.</p>
    {base.map(([key, name]) => <div key={key} className="grid sm:grid-cols-[7rem_1fr] sm:items-center gap-1">
      <span className="text-sm font-medium text-slate-700">{name}</span>
      <Weight name={name} total={total} amount={value[key]} change={amount => change({ ...value, [key]: amount })}/>
    </div>)}
    {items.map((item, index) => (
      <div key={index} className="rounded-xl border border-blue-100 bg-blue-50/50 p-4 space-y-3">
        <div className="flex gap-3 items-start">
          <label className="field flex-1 min-w-0">Component name
            <input maxLength={60} placeholder="Certifications" value={item.label}
              onChange={e => update(index, { label: e.target.value })}/>
          </label>
          <button type="button" aria-label={'Remove component ' + (index + 1)} onClick={() => setItems(items.filter((_, i) => i !== index))}
            className="rounded-md p-1 text-slate-500 hover:bg-white hover:text-red-600"><X size={18}/></button>
        </div>
        <label className="field">Phrases to match
          <input value={item.terms} placeholder="PMP, CISSP" onChange={e => update(index, { terms: e.target.value })}/>
        </label>
        <p className="text-xs text-slate-600">Separate phrases with commas. Each phrase found in the resume earns an equal share of this component.</p>
        <Weight name={item.label || 'Custom component'} total={total} amount={item.weight}
          change={weight => update(index, { weight })}/>
      </div>
    ))}
    <button type="button" className="btn-secondary action text-blue-700" disabled={items.length >= 12}
      onClick={() => setItems([...items, { label: '', terms: '', weight: 10 }])}>
      <Plus size={16}/> Add component
    </button>
    {!items.length && <p className="quiet">Add criteria such as certifications, languages or project experience.</p>}
    {!total && <p role="alert" className="notice">At least one weight must be positive.</p>}
  </section>;
}
