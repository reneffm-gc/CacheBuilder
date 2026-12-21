import type { GameDefinition } from './schema';

function pick(override: string | undefined, fallback: string): string {
  return override && override.trim().length > 0 ? override : fallback;
}

export function localizeGame(game: GameDefinition, locale: 'de' | 'en'): GameDefinition {
  const tr = game.translations?.[locale];
  if (!tr) {
    return game;
  }

  return {
    ...game,
    meta: tr.meta
      ? {
          ...game.meta,
          title: pick(tr.meta.title, game.meta.title),
          description: pick(tr.meta.description, game.meta.description),
          defaultFinishMessage:
            tr.meta.defaultFinishMessage && tr.meta.defaultFinishMessage.trim().length > 0
              ? tr.meta.defaultFinishMessage
              : game.meta.defaultFinishMessage,
        }
      : game.meta,
    zones: game.zones.map((z) => {
      const zt = tr.zones?.[z.id];
      if (!zt) return z;
      return {
        ...z,
        name: pick(zt.name, z.name),
        description: pick(zt.description, z.description),
      };
    }),
    items: (game.items ?? []).map((it) => {
      const itt = tr.items?.[it.id];
      if (!itt) return it;
      return {
        ...it,
        name: pick(itt.name, it.name),
        description: pick(itt.description, it.description),
        commands: it.commands.map((cmd) => ({
          ...cmd,
          label: pick(itt.commands?.[cmd.id], cmd.label),
        })),
      };
    }),
    characters: (game.characters ?? []).map((ch) => {
      const cht = tr.characters?.[ch.id];
      if (!cht) return ch;
      return {
        ...ch,
        name: pick(cht.name, ch.name),
        description: pick(cht.description, ch.description),
        commands: ch.commands.map((cmd) => ({
          ...cmd,
          label: pick(cht.commands?.[cmd.id], cmd.label),
        })),
      };
    }),
    tasks: (game.tasks ?? []).map((tk) => {
      const tkt = tr.tasks?.[tk.id];
      if (!tkt) return tk;
      return {
        ...tk,
        title: pick(tkt.title, tk.title),
        description: pick(tkt.description, tk.description),
      };
    }),
    inputs: (game.inputs ?? []).map((inp) => {
      const inpt = tr.inputs?.[inp.id];
      if (!inpt) return inp;
      return {
        ...inp,
        name: pick(inpt.name, inp.name),
        prompt: pick(inpt.prompt, inp.prompt),
        choices:
          inpt.choices && inpt.choices.length === inp.choices.length
            ? inp.choices.map((c, idx) => pick(inpt.choices?.[idx], c))
            : inp.choices,
      };
    }),
    minigames: (game.minigames ?? []).map((mg) => {
      const mgt = tr.minigames?.[mg.id];
      if (!mgt) return mg;
      return {
        ...mg,
        name: pick(mgt.name, mg.name),
        prompt: pick(mgt.prompt, mg.prompt),
      };
    }),
    dialogs: (game.dialogs ?? []).map((dlg) => {
      const dt = tr.dialogs?.[dlg.id];
      if (!dt) return dlg;
      return {
        ...dlg,
        name: pick(dt.name, dlg.name),
        nodes: dlg.nodes.map((node) => {
          const nt = dt.nodes?.[node.id];
          if (!nt) return node;
          return {
            ...node,
            speaker:
              nt.speaker && nt.speaker.trim().length > 0 ? nt.speaker : node.speaker,
            text: pick(nt.text, node.text),
            choices: node.choices.map((ch) => ({
              ...ch,
              label: pick(nt.choices?.[ch.id], ch.label),
            })),
          };
        }),
      };
    }),
    rules: (game.rules ?? []).map((rule) => {
      if (!tr.ruleActions) return rule;
      let changed = false;
      const actions = rule.actions.map((action, idx) => {
        const at = tr.ruleActions?.[`${rule.id}:${idx}`];
        if (!at) return action;
        if (action.type === 'showMessage' || action.type === 'addNote') {
          changed = true;
          return {
            ...action,
            title: pick(at.title, action.title),
            text: pick(at.text, action.text),
          };
        }
        if (action.type === 'finishGame') {
          changed = true;
          return {
            ...action,
            title: pick(at.title, action.title),
            message: pick(at.message, action.message),
          };
        }
        return action;
      });
      return changed ? { ...rule, actions } : rule;
    }),
  };
}
