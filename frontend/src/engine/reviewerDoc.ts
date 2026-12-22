import { getZoneCenter } from './geo';
import { caesarShift } from './radioCipher';
import type { GameDefinition, MinigameDef } from './schema';

export function formatGcCoords(lat: number, lng: number): string {
  const latHemi = lat >= 0 ? 'N' : 'S';
  const lngHemi = lng >= 0 ? 'E' : 'W';
  const absLat = Math.abs(lat);
  const absLng = Math.abs(lng);
  const latDeg = Math.floor(absLat);
  const lngDeg = Math.floor(absLng);
  const latMin = (absLat - latDeg) * 60;
  const lngMin = (absLng - lngDeg) * 60;
  return `${latHemi} ${String(latDeg).padStart(2, '0')}° ${latMin.toFixed(3).padStart(6, '0')} ${lngHemi} ${String(lngDeg).padStart(3, '0')}° ${lngMin.toFixed(3).padStart(6, '0')}`;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function describeMinigameSolution(mg: MinigameDef, game: GameDefinition, isEn: boolean): string {
  const cfg = mg.config;
  switch (cfg.type) {
    case 'lock':
      return isEn
        ? `Lock (${cfg.wheelMode}) – Solution: ${cfg.solution}`
        : `Zahlenschloss (${cfg.wheelMode}) – Lösung: ${cfg.solution}`;
    case 'hotCold': {
      const targetZone = cfg.targetZoneId
        ? game.zones.find((z) => z.id === cfg.targetZoneId)
        : undefined;
      const targetPos = targetZone
        ? getZoneCenter(targetZone)
        : cfg.targetLat !== undefined && cfg.targetLng !== undefined
          ? { lat: cfg.targetLat, lng: cfg.targetLng }
          : null;
      return isEn
        ? `Hot-Cold detector – Target: ${targetPos ? formatGcCoords(targetPos.lat, targetPos.lng) : '—'} (radius ${cfg.triggerRadiusMeters} m)`
        : `Heiß-Kalt-Detektor – Ziel: ${targetPos ? formatGcCoords(targetPos.lat, targetPos.lng) : '—'} (Radius ${cfg.triggerRadiusMeters} m)`;
    }
    case 'uvLight':
      return isEn
        ? `UV light – Secret: "${cfg.secretText}"${cfg.verifyCode ? `, Verify code: ${cfg.verifyCode}` : ''}`
        : `UV-Lampe – Versteckter Text: „${cfg.secretText}“${cfg.verifyCode ? `, Prüfcode: ${cfg.verifyCode}` : ''}`;
    case 'hotspot':
      return isEn
        ? `Image hotspot – Target: X ${cfg.targetXPercent}%, Y ${cfg.targetYPercent}% (radius ${cfg.radiusPercent}%)`
        : `Bild-Hotspot – Ziel: X ${cfg.targetXPercent}%, Y ${cfg.targetYPercent}% (Radius ${cfg.radiusPercent}%)`;
    case 'morse':
      return isEn
        ? `Morse puzzle – Text: "${cfg.morseText}"${cfg.expectedAnswer ? `, Expected answer: "${cfg.expectedAnswer}"` : ''}`
        : `Morse-Rätsel – Text: „${cfg.morseText}“${cfg.expectedAnswer ? `, Erwartete Antwort: „${cfg.expectedAnswer}“` : ''}`;
    case 'compass':
      return isEn
        ? `Compass – Bearing: ${cfg.targetBearingDeg}° (±${cfg.toleranceDeg}°)`
        : `Kompass – Peilung: ${cfg.targetBearingDeg}° (±${cfg.toleranceDeg}°)`;
    case 'shake':
      return isEn
        ? `Shake gesture – Target shakes: ${cfg.targetShakes}`
        : `Schüttel-Geste – Anzahl: ${cfg.targetShakes}x`;
    case 'radio':
      return isEn
        ? `Virtual radio – Frequency: ${cfg.targetFreqMhz.toFixed(1)} MHz (±${cfg.toleranceMhz.toFixed(1)}), Message: "${cfg.transmissionText}"${cfg.verifyCode ? `, Verify code: ${cfg.verifyCode}` : ''}`
        : `Virtuelles Funkgerät – Frequenz: ${cfg.targetFreqMhz.toFixed(1)} MHz (±${cfg.toleranceMhz.toFixed(1)}), Nachricht: „${cfg.transmissionText}“${cfg.verifyCode ? `, Prüfcode: ${cfg.verifyCode}` : ''}`;
    case 'cipher': {
      const answer = cfg.expectedAnswer?.trim() || cfg.plaintext;
      const encrypted = caesarShift(cfg.plaintext, cfg.shift);
      return isEn
        ? `Cipher wheel (Caesar +${cfg.shift}) – Ciphertext: "${encrypted}", Plaintext/Answer: "${answer}"`
        : `Chiffrierscheibe (Caesar +${cfg.shift}) – Geheimtext: „${encrypted}“, Klartext/Lösung: „${answer}“`;
    }
  }
}

export function buildReviewerPlainText(
  game: GameDefinition,
  locale: 'de' | 'en' = 'de',
  origin?: string
): string {
  const isEn = locale === 'en';
  const baseUrl =
    origin || (typeof window !== 'undefined' ? window.location.origin : 'https://cachebuilder.de');
  const playUrl = `${baseUrl}/play/${game.slug || game.id}`;
  const betaUrl = game.betaToken ? `${playUrl}?beta=${game.betaToken}` : null;

  const lines: string[] = [];
  const sep = '----------------------------------------';

  lines.push(
    isEn
      ? `CACHEBUILDER – REVIEWER DOCUMENTATION`
      : `CACHEBUILDER – REVIEWER-DOKUMENTATION`
  );
  lines.push(sep);
  lines.push(`${isEn ? 'Title' : 'Titel'}: ${game.meta.title}`);
  lines.push(`${isEn ? 'Author' : 'Owner'}: ${game.meta.author}`);
  lines.push(`D/T: D${game.meta.difficulty} / T${game.meta.terrain}`);
  lines.push(
    `${isEn ? 'Start' : 'Startkoordinaten'}: ${formatGcCoords(game.meta.startLocation.lat, game.meta.startLocation.lng)} (${game.meta.startLocation.lat.toFixed(6)}, ${game.meta.startLocation.lng.toFixed(6)})`
  );
  lines.push(`Play-Anywhere: ${game.meta.playAnywhere ? (isEn ? 'Yes' : 'Ja') : (isEn ? 'No' : 'Nein')}`);
  lines.push(
    `${isEn ? 'Completion code' : 'Abschluss-Code'}: ${game.meta.completionCodeEnabled !== false ? (isEn ? 'Enabled' : 'Aktiv') : (isEn ? 'Disabled' : 'Deaktiviert')}`
  );
  lines.push(`${isEn ? 'Player URL' : 'Spiel-Link'}: ${playUrl}`);
  if (betaUrl) {
    lines.push(`${isEn ? 'Beta test URL (draft)' : 'Beta-Tester-Link (Entwurf)'}: ${betaUrl}`);
  }
  lines.push('');

  // Final-Koordinaten
  const finals: string[] = [];
  if (game.meta.defaultFinalCoordinates?.trim()) {
    finals.push(game.meta.defaultFinalCoordinates.trim());
  }
  for (const rule of game.rules) {
    for (const action of rule.actions) {
      if (action.type === 'finishGame' && action.finalCoordinates?.trim()) {
        finals.push(`${action.finalCoordinates.trim()} (${rule.name})`);
      }
    }
  }
  lines.push(isEn ? 'FINAL COORDINATES' : 'FINAL-KOORDINATEN');
  lines.push(sep);
  if (finals.length === 0) {
    lines.push(isEn ? '(none configured)' : '(keine hinterlegt)');
  } else {
    finals.forEach((f) => lines.push(`- ${f}`));
  }
  lines.push('');

  // GPS-Zonen
  lines.push(isEn ? `GPS ZONES (${game.zones.length})` : `GPS-ZONEN (${game.zones.length})`);
  lines.push(sep);
  if (game.zones.length === 0) {
    lines.push(isEn ? '(none)' : '(keine)');
  } else {
    game.zones.forEach((z, idx) => {
      const center = getZoneCenter(z);
      const shapeDesc =
        z.shape.type === 'circle'
          ? isEn
            ? `Circle, r=${z.shape.radiusMeters} m`
            : `Kreis, r=${z.shape.radiusMeters} m`
          : isEn
            ? `Polygon (${z.shape.points.length} pts)`
            : `Polygon (${z.shape.points.length} Punkte)`;
      const flags = [
        z.active ? (isEn ? 'active' : 'aktiv') : (isEn ? 'inactive' : 'inaktiv'),
        z.visible ? (isEn ? 'visible' : 'sichtbar') : (isEn ? 'hidden' : 'versteckt'),
      ].join(', ');
      lines.push(`${idx + 1}. ${z.name} [${shapeDesc}; ${flags}]`);
      lines.push(
        `   ${formatGcCoords(center.lat, center.lng)} (${center.lat.toFixed(6)}, ${center.lng.toFixed(6)})`
      );
      if (z.description) {
        lines.push(`   ${z.description.replace(/\s+/g, ' ').trim()}`);
      }
    });
  }
  lines.push('');

  // QR-Codes
  lines.push(isEn ? `QR CODES (${game.qrCodes.length})` : `QR-CODES (${game.qrCodes.length})`);
  lines.push(sep);
  if (game.qrCodes.length === 0) {
    lines.push(isEn ? '(none)' : '(keine)');
  } else {
    game.qrCodes.forEach((qr, idx) => {
      lines.push(`${idx + 1}. ${qr.label} -> Code: ${qr.code}`);
      if (qr.description) {
        lines.push(`   ${qr.description.replace(/\s+/g, ' ').trim()}`);
      }
    });
  }
  lines.push('');

  // Eingaben / Quizfragen
  lines.push(isEn ? `INPUTS / QUESTIONS (${game.inputs.length})` : `EINGABEN / FRAGEN (${game.inputs.length})`);
  lines.push(sep);
  if (game.inputs.length === 0) {
    lines.push(isEn ? '(none)' : '(keine)');
  } else {
    game.inputs.forEach((inp, idx) => {
      const answers = game.rules
        .filter(
          (r) =>
            r.trigger.type === 'onInputAnswer' &&
            r.trigger.inputId === inp.id &&
            r.trigger.expectedAnswer
        )
        .map((r) => (r.trigger.type === 'onInputAnswer' ? r.trigger.expectedAnswer : ''));
      lines.push(`${idx + 1}. ${inp.name}: ${inp.prompt}`);
      if (inp.inputType === 'choice' && inp.choices.length > 0) {
        lines.push(`   ${isEn ? 'Choices' : 'Antwortmöglichkeiten'}: ${inp.choices.join(' | ')}`);
      }
      if (answers.length > 0) {
        lines.push(`   ${isEn ? 'Expected answer(s)' : 'Lösung(en)'}: ${answers.join(' / ')}`);
      }
    });
  }
  lines.push('');

  // Minispiele & Lösungen
  lines.push(isEn ? `MINIGAMES (${game.minigames.length})` : `MINISPIELE (${game.minigames.length})`);
  lines.push(sep);
  if (game.minigames.length === 0) {
    lines.push(isEn ? '(none)' : '(keine)');
  } else {
    game.minigames.forEach((mg, idx) => {
      lines.push(`${idx + 1}. ${mg.name}: ${describeMinigameSolution(mg, game, isEn)}`);
      if (mg.prompt) {
        lines.push(`   ${isEn ? 'Prompt' : 'Aufgabe'}: ${mg.prompt.replace(/\s+/g, ' ').trim()}`);
      }
    });
  }
  lines.push('');

  // Aufgaben / Gegenstände / Charaktere (kurz)
  if (game.tasks.length > 0) {
    lines.push(isEn ? `TASKS (${game.tasks.length})` : `AUFGABEN (${game.tasks.length})`);
    lines.push(sep);
    game.tasks.forEach((tk, idx) => {
      lines.push(`${idx + 1}. ${tk.title} [${tk.status}]`);
    });
    lines.push('');
  }

  if (game.items.length > 0) {
    lines.push(isEn ? `ITEMS (${game.items.length})` : `GEGENSTÄNDE (${game.items.length})`);
    lines.push(sep);
    game.items.forEach((it, idx) => {
      lines.push(`${idx + 1}. ${it.name}${it.description ? ` – ${it.description.replace(/\s+/g, ' ').trim()}` : ''}`);
    });
    lines.push('');
  }

  if (game.characters.length > 0) {
    lines.push(isEn ? `CHARACTERS (${game.characters.length})` : `CHARAKTERE (${game.characters.length})`);
    lines.push(sep);
    game.characters.forEach((ch, idx) => {
      lines.push(`${idx + 1}. ${ch.name}${ch.description ? ` – ${ch.description.replace(/\s+/g, ' ').trim()}` : ''}`);
    });
    lines.push('');
  }

  // Regeln-Überblick
  lines.push(isEn ? `RULES OVERVIEW (${game.rules.length})` : `REGEL-ÜBERSICHT (${game.rules.length})`);
  lines.push(sep);
  if (game.rules.length === 0) {
    lines.push(isEn ? '(none)' : '(keine)');
  } else {
    game.rules.forEach((r, idx) => {
      const actionTypes = r.actions.map((a) => a.type).join(', ');
      lines.push(
        `${idx + 1}. ${r.name} [${r.enabled ? (isEn ? 'on' : 'aktiv') : (isEn ? 'off' : 'aus')}] (${r.trigger.type} -> ${actionTypes || '—'})`
      );
    });
  }

  // Lua-Skripte (falls vorhanden)
  const luaRuleEntries: string[] = [];
  for (const r of game.rules) {
    for (const c of r.conditions) {
      if (c.type === 'luaCondition' && c.code.trim()) {
        luaRuleEntries.push(
          `[${r.name} / ${isEn ? 'condition' : 'Bedingung'}]\n${c.code.trim()}`
        );
      }
    }
    for (const a of r.actions) {
      if (a.type === 'runLua' && a.code.trim()) {
        luaRuleEntries.push(
          `[${r.name}${a.label ? ` – ${a.label}` : ''} / ${isEn ? 'action' : 'Aktion'}]\n${a.code.trim()}`
        );
      }
    }
  }
  const hasGlobalLua = Boolean(game.luaScript?.trim());
  if (hasGlobalLua || luaRuleEntries.length > 0) {
    lines.push('');
    lines.push(isEn ? 'LUA SCRIPTS' : 'LUA-SKRIPTE');
    lines.push(sep);
    if (hasGlobalLua && game.luaScript) {
      lines.push(isEn ? '[Global Lua script]' : '[Globales Lua-Skript]');
      lines.push(game.luaScript.trim());
      if (luaRuleEntries.length > 0) lines.push('');
    }
    for (const entry of luaRuleEntries) {
      lines.push(entry);
      lines.push('');
    }
  }

  return lines.join('\n');
}

export function buildReviewerHtml(
  game: GameDefinition,
  locale: 'de' | 'en' = 'de',
  origin?: string
): string {
  const isEn = locale === 'en';
  const plain = buildReviewerPlainText(game, locale, origin);
  const title = escapeHtml(
    `${isEn ? 'Reviewer Documentation' : 'Reviewer-Dokumentation'} – ${game.meta.title}`
  );
  const zoneRows = game.zones
    .map((z, idx) => {
      const center = getZoneCenter(z);
      const shape =
        z.shape.type === 'circle'
          ? `${isEn ? 'Circle' : 'Kreis'} (r=${z.shape.radiusMeters} m)`
          : `Polygon (${z.shape.points.length} ${isEn ? 'pts' : 'Pkt.'})`;
      return `<tr>
        <td>${idx + 1}</td>
        <td><strong>${escapeHtml(z.name)}</strong><br/><span class="muted">${escapeHtml(z.description || '')}</span></td>
        <td>${escapeHtml(shape)}</td>
        <td class="mono">${escapeHtml(formatGcCoords(center.lat, center.lng))}<br/><span class="muted">${center.lat.toFixed(6)}, ${center.lng.toFixed(6)}</span></td>
      </tr>`;
    })
    .join('');

  const qrRows = game.qrCodes
    .map(
      (qr, idx) => `<tr>
        <td>${idx + 1}</td>
        <td><strong>${escapeHtml(qr.label)}</strong></td>
        <td class="mono"><strong>${escapeHtml(qr.code)}</strong></td>
        <td>${escapeHtml(qr.description || '')}</td>
      </tr>`
    )
    .join('');

  const mgRows = game.minigames
    .map(
      (mg, idx) => `<tr>
        <td>${idx + 1}</td>
        <td><strong>${escapeHtml(mg.name)}</strong></td>
        <td>${escapeHtml(describeMinigameSolution(mg, game, isEn))}</td>
      </tr>`
    )
    .join('');

  return `<!doctype html>
<html lang="${locale}">
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; max-width: 900px; margin: 0 auto; padding: 24px; line-height: 1.45; }
    h1 { font-size: 22px; margin: 0 0 4px; }
    h2 { font-size: 15px; margin: 20px 0 8px; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; text-transform: uppercase; letter-spacing: 0.04em; color: #334155; }
    .muted { color: #64748b; font-size: 12px; }
    .mono { font-family: ui-monospace, SFMono-Regular, monospace; font-size: 12px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; }
    pre { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; font-size: 11px; white-space: pre-wrap; word-break: break-word; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <h1>${title}</h1>
  <p class="muted">D${game.meta.difficulty} / T${game.meta.terrain} · ${escapeHtml(game.meta.author)} · ${escapeHtml(formatGcCoords(game.meta.startLocation.lat, game.meta.startLocation.lng))}</p>

  ${zoneRows ? `<h2>${isEn ? 'GPS Zones' : 'GPS-Zonen'}</h2><table><thead><tr><th>#</th><th>${isEn ? 'Name' : 'Name'}</th><th>${isEn ? 'Shape' : 'Form'}</th><th>${isEn ? 'Coordinates' : 'Koordinaten'}</th></tr></thead><tbody>${zoneRows}</tbody></table>` : ''}
  ${qrRows ? `<h2>${isEn ? 'QR Codes' : 'QR-Codes'}</h2><table><thead><tr><th>#</th><th>Label</th><th>Code</th><th>${isEn ? 'Description' : 'Beschreibung'}</th></tr></thead><tbody>${qrRows}</tbody></table>` : ''}
  ${mgRows ? `<h2>${isEn ? 'Minigames & Solutions' : 'Minispiele & Lösungen'}</h2><table><thead><tr><th>#</th><th>Name</th><th>${isEn ? 'Solution' : 'Lösung'}</th></tr></thead><tbody>${mgRows}</tbody></table>` : ''}

  <h2>${isEn ? 'Complete Plain-Text Summary' : 'Vollständige Nur-Text-Übersicht'}</h2>
  <pre>${escapeHtml(plain)}</pre>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`;
}
