(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./standard-fields.js'));
  } else {
    root.FormFillerEngine = factory(root.StandardFieldsCatalog);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (StandardFields) {
  'use strict';

  const NON_FILLABLE_TYPES = new Set([
    'hidden',
    'submit',
    'button',
    'reset',
    'image',
    'file',
    'password'
  ]);

  const PROTECTED_FIELD_RE =
    /(captcha|security[\s_-]*code|validation[\s_-]*code|verification[\s_-]*code|verify[\s_-]*code|recaptcha|hcaptcha|turnstile|anti[\s_-]*bot|csrf|__requestverificationtoken)/i;

  const DECLARATION_CHECKBOX_RE = /^(agree|declare|declaration)$|\bi declare\b/i;

  const PLACEHOLDER_OPTION_RE =
    /^(--\s*select.*--|select(\s+one|\s+an|\s+option|\s+any)?|\s*choose.*|\s*please\s+select.*|n\/a)$/i;

  const VALUE_SYNONYMS = {
    male: ['m', '1', 'boy'],
    female: ['f', '2', 'girl'],
    'third gender': ['other', 'others', 'third', '3', 't'],
    yes: ['y', '1', 'true', 'on', 'applicable'],
    no: ['n', '0', 'false', 'off', 'none', 'not applicable', 'na'],
    islam: ['muslim'],
    hinduism: ['hindu'],
    christianity: ['christian'],
    buddhism: ['buddhist'],
    single: ['unmarried'],
    married: ['married'],
    honors: ['honours', 'hons'],
    'non quota': ['no quota', 'non-quota', 'general', 'none', 'no', 'not applicable'],
    'not applicable': ['none', 'no', 'na', 'non quota', 'no quota'],
    'freedom fighter': ['ff', 'child of freedom fighter', 'freedom fighter quota'],
    '1 year': ['01 year', '01'],
    '2 years': ['02 years', '02'],
    '3 years': ['03 years', '03'],
    '4 years': ['04 years', '04'],
    '5 years': ['05 years', '05'],
    'gpa 5': ['gpa(out of 5)', 'gpa out of 5'],
    'gpa 4': ['gpa(out of 4)', 'gpa out of 4'],
    'cgpa 4': ['cgpa(out of 4)', 'cgpa out of 4'],
    'cgpa 5': ['cgpa(out of 5)', 'cgpa out of 5']
  };

  const MONTH_NAMES = [
    ['01', '1', 'jan', 'january'],
    ['02', '2', 'feb', 'february'],
    ['03', '3', 'mar', 'march'],
    ['04', '4', 'apr', 'april'],
    ['05', '5', 'may'],
    ['06', '6', 'jun', 'june'],
    ['07', '7', 'jul', 'july'],
    ['08', '8', 'aug', 'august'],
    ['09', '9', 'sep', 'sept', 'september'],
    ['10', '10', 'oct', 'october'],
    ['11', '11', 'nov', 'november'],
    ['12', '12', 'dec', 'december']
  ];

  function normalizeText(str) {
    return String(str || '')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  function normalizeAlnum(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '');
  }

  function getTagName(el) {
    return el && el.tagName ? String(el.tagName).toLowerCase() : '';
  }

  function getControlType(el) {
    const tag = getTagName(el);
    if (tag === 'select') return 'select';
    if (tag === 'textarea') return 'textarea';
    if (tag === 'input') {
      return String((el.getAttribute && el.getAttribute('type')) || el.type || 'text').toLowerCase();
    }
    return tag;
  }

  function closestTag(el, tagNames) {
    if (!el) return null;
    const set = new Set(tagNames.map((t) => t.toLowerCase()));
    if (typeof el.closest === 'function') {
      return el.closest(tagNames.join(','));
    }
    let cur = el.parentElement;
    while (cur) {
      if (set.has(getTagName(cur))) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  function cleanLabelText(text) {
    return String(text || '')
      .replace(/\s+/g, ' ')
      .replace(/^[:*\s-]+|[:*\s]+$/g, '')
      .trim();
  }

  function extractCleanText(node) {
    if (!node) return '';
    if (typeof node.cloneNode === 'function' && typeof node.querySelectorAll === 'function') {
      const clone = node.cloneNode(true);
      const controls = clone.querySelectorAll('input, select, textarea, button, script, style');
      for (const ctrl of controls) {
        if (ctrl.parentNode) ctrl.parentNode.removeChild(ctrl);
      }
      return cleanLabelText(clone.textContent || '');
    }
    return cleanLabelText(node.textContent || '');
  }

  function isPunctuationOnly(text) {
    return /^[:*\-\s./()]+$/.test(String(text || '').trim());
  }

  function isElementHidden(el) {
    if (!el) return true;
    if (el.hidden) return true;
    if (el.style && (el.style.display === 'none' || el.style.visibility === 'hidden')) {
      return true;
    }
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
      try {
        const style = window.getComputedStyle(el);
        if (style && (style.display === 'none' || style.visibility === 'hidden')) {
          return true;
        }
      } catch (_err) {
        // Ignore computed style errors on detached elements
      }
    }
    return false;
  }

  function getElementLabel(el, doc) {
    if (!el) return '';
    const d = doc || el.ownerDocument;

    // 1. Explicit <label for="id">
    if (el.id && d && typeof d.querySelectorAll === 'function') {
      const labels = d.querySelectorAll('label[for]');
      for (const lbl of labels) {
        const forAttr = lbl.getAttribute ? lbl.getAttribute('for') : lbl.htmlFor;
        if (forAttr === el.id) {
          const txt = extractCleanText(lbl);
          if (txt && !isPunctuationOnly(txt)) return txt;
        }
      }
    }

    // 2. Wrapping <label>
    const parentLabel = closestTag(el, ['label']);
    if (parentLabel) {
      const txt = extractCleanText(parentLabel);
      if (txt && !isPunctuationOnly(txt)) return txt;
    }

    // 3. aria-labelledby / aria-label
    const ariaLabelledBy = el.getAttribute && el.getAttribute('aria-labelledby');
    if (ariaLabelledBy && d && typeof d.getElementById === 'function') {
      const parts = ariaLabelledBy
        .split(/\s+/)
        .map((id) => extractCleanText(d.getElementById(id)))
        .filter(Boolean);
      if (parts.length > 0) return parts.join(' ');
    }
    const ariaLabel = el.getAttribute && el.getAttribute('aria-label');
    if (ariaLabel && ariaLabel.trim()) return ariaLabel.trim();

    // 4. Table layout: preceding <td> / <th> in same <tr> first, then same-cell text
    const td = closestTag(el, ['td', 'th']);
    const tr = td ? closestTag(td, ['tr']) : null;
    if (td && tr && tr.children) {
      const cells = Array.from(tr.children).filter((c) => {
        const tag = getTagName(c);
        return tag === 'td' || tag === 'th';
      });
      const idx = cells.indexOf(td);
      for (let i = idx - 1; i >= 0; i -= 1) {
        const cell = cells[i];
        if (cell.querySelector && cell.querySelector('input, select, textarea')) {
          break;
        }
        const cellText = extractCleanText(cell);
        if (cellText && !isPunctuationOnly(cellText)) {
          return cellText;
        }
      }
      const sameCellText = extractCleanText(td);
      if (sameCellText && !isPunctuationOnly(sameCellText) && sameCellText.length <= 80) {
        return sameCellText;
      }
    }

    // 5. Previous sibling label / span / strong / div
    let prev = el.previousElementSibling;
    while (prev) {
      const tag = getTagName(prev);
      if (tag === 'input' || tag === 'select' || tag === 'textarea') break;
      const txt = extractCleanText(prev);
      if (txt && !isPunctuationOnly(txt) && txt.length <= 100) {
        return txt;
      }
      prev = prev.previousElementSibling;
    }

    // 6. Parent container child label
    if (el.parentElement) {
      const siblingLabel =
        el.parentElement.querySelector && el.parentElement.querySelector('label, .label, .form-label');
      if (siblingLabel && siblingLabel !== el) {
        const txt = extractCleanText(siblingLabel);
        if (txt && !isPunctuationOnly(txt)) return txt;
      }
    }

    // 7. Fallback to placeholder / title / name / id
    const placeholder = (el.getAttribute && el.getAttribute('placeholder')) || el.placeholder || '';
    if (placeholder.trim()) return placeholder.trim();

    const title = (el.getAttribute && el.getAttribute('title')) || el.title || '';
    if (title.trim()) return title.trim();

    return el.name || el.id || '';
  }

  function getSectionContext(el) {
    const parts = [];
    let cur = el;
    let depth = 0;

    while (cur && depth < 8) {
      const tag = getTagName(cur);
      if (tag === 'fieldset' && cur.children) {
        const legend = Array.from(cur.children).find((c) => getTagName(c) === 'legend');
        if (legend) parts.push(extractCleanText(legend));
      }

      if (cur.querySelector) {
        const heading = cur.querySelector(':scope > .card-header, :scope > .panel-heading, :scope > h2, :scope > h3, :scope > h4');
        if (heading) parts.push(extractCleanText(heading));
      }

      // If inside a table, look upwards at preceding header rows in the same table/tbody
      if (tag === 'tr' && cur.parentElement && cur.parentElement.children) {
        const rows = Array.from(cur.parentElement.children).filter((r) => getTagName(r) === 'tr');
        const rowIdx = rows.indexOf(cur);
        for (let i = rowIdx - 1; i >= Math.max(0, rowIdx - 12); i -= 1) {
          const row = rows[i];
          const hasControls = row.querySelector && row.querySelector('input, select, textarea');
          const rowText = extractCleanText(row);
          if (!hasControls && rowText && rowText.length <= 90) {
            parts.push(rowText);
            break;
          }
        }
      }

      cur = cur.parentElement;
      depth += 1;
    }

    return parts.filter(Boolean).join(' | ');
  }

  function detectContextTags(text) {
    const norm = normalizeText(text);
    const tags = new Set();

    if (/\bpresent\b/.test(norm)) tags.add('present');
    if (/\bpermanent\b/.test(norm)) tags.add('permanent');

    const hasHsc = /\b(h\s*s\s*c|alim|higher secondary|a\s*level)\b/.test(norm);
    const hasSsc =
      /\b(s\s*s\s*c|dakhil|o\s*level)\b/.test(norm) || (/\bsecondary\b/.test(norm) && !hasHsc);
    const hasGrad = /\b(gra|grad|graduat|bachelor|honours|honors|degree|b\s*sc|b\s*a|b\s*com|b\s*b\s*a)\b/.test(
      norm
    );
    const hasMasters = /\b(mas|master|masters|post grad|m\s*sc|m\s*a|m\s*com|m\s*b\s*a)\b/.test(norm);
    const hasExp =
      /\b(job experiences?|job experience|work experience|employment history|previous experience|past employment|employment type|office address|job description|if applicable exp|job start date|job end date|currently working)\b/.test(
        norm
      ) || /\bjob\[\d+\]/.test(String(text || '').toLowerCase());

    if (hasSsc) tags.add('ssc');
    if (hasHsc) tags.add('hsc');
    if (hasGrad) tags.add('graduation');
    if (hasMasters) tags.add('masters');
    if (hasExp) tags.add('experience');

    return tags;
  }

  function isProtectedOrNonFillable(el, labelText) {
    if (!el) return true;
    const type = getControlType(el);
    if (NON_FILLABLE_TYPES.has(type)) return true;
    if (el.disabled || el.readOnly) return true;

    const combined = `${el.name || ''} ${el.id || ''} ${el.placeholder || ''} ${labelText || ''}`;
    if (PROTECTED_FIELD_RE.test(combined)) return true;
    if (type === 'checkbox' && DECLARATION_CHECKBOX_RE.test(combined)) return true;

    return false;
  }

  function buildSelector(el) {
    const tag = getTagName(el);
    if (el.id) {
      return `#${el.id.replace(/([!"#$%&'()*+,./:;<=>?@[\\\]^`{|}~])/g, '\\$1')}`;
    }
    if (el.name) {
      return `${tag}[name="${String(el.name).replace(/"/g, '\\"')}"]`;
    }
    return '';
  }

  function collectFormControls(doc) {
    const d = doc || document;
    const rawElements = Array.from(d.querySelectorAll('input, select, textarea'));
    const controls = [];
    const seenRadioKeys = new Set();

    for (const el of rawElements) {
      const type = getControlType(el);
      if (type === 'radio') {
        const name = el.name || el.id || '';
        const formScope = closestTag(el, ['form']);
        const groupKey = `${formScope ? formScope.id || formScope.name || 'form' : 'doc'}::${name}`;
        if (name && seenRadioKeys.has(groupKey)) continue;
        if (name) seenRadioKeys.add(groupKey);

        const groupElements = name
          ? rawElements.filter(
              (other) =>
                getControlType(other) === 'radio' &&
                other.name === name &&
                closestTag(other, ['form']) === formScope
            )
          : [el];

        const activeGroup = groupElements.filter((r) => !r.disabled && !r.readOnly);
        if (activeGroup.length === 0) continue;

        const options = activeGroup.map((r) => ({
          element: r,
          value: r.value || '',
          text: getElementLabel(r, d) || r.value || ''
        }));

        // Find shared question label (e.g. from td / fieldset / container) rather than individual option label
        const first = activeGroup[0];
        let groupLabel = '';
        const td = closestTag(first, ['td', 'th']);
        const tr = td ? closestTag(td, ['tr']) : null;
        if (td && tr && tr.children) {
          const cells = Array.from(tr.children).filter((c) => {
            const t = getTagName(c);
            return t === 'td' || t === 'th';
          });
          const idx = cells.indexOf(td);
          for (let i = idx - 1; i >= 0; i -= 1) {
            const cellText = extractCleanText(cells[i]);
            if (cellText && !isPunctuationOnly(cellText)) {
              groupLabel = cellText;
              break;
            }
          }
        }
        if (!groupLabel) {
          groupLabel = first.name || first.id || options[0].text;
        }

        if (PROTECTED_FIELD_RE.test(`${name} ${groupLabel}`)) continue;

        const checked = activeGroup.find((r) => r.checked);
        controls.push({
          kind: 'radio',
          element: first,
          elements: activeGroup,
          type: 'radio',
          name,
          id: first.id || '',
          selector: name ? `input[type="radio"][name="${name.replace(/"/g, '\\"')}"]` : buildSelector(first),
          label: groupLabel,
          placeholder: '',
          sectionContext: getSectionContext(first),
          hidden: activeGroup.every(isElementHidden),
          currentValue: checked ? checked.value || getElementLabel(checked, d) : '',
          options: options.map((o) => ({ value: o.value, text: o.text })),
          radioItems: options
        });
        continue;
      }

      const label = getElementLabel(el, d);
      if (isProtectedOrNonFillable(el, label)) continue;

      let options = [];
      if (type === 'select') {
        options = Array.from(el.options || [])
          .filter((opt) => !PLACEHOLDER_OPTION_RE.test(opt.textContent || opt.text || '') || opt.value)
          .map((opt) => ({
            value: opt.value !== undefined ? String(opt.value) : '',
            text: String(opt.textContent || opt.text || opt.value || '').replace(/\s+/g, ' ').trim()
          }));
      }

      let currentValue = '';
      if (type === 'checkbox') {
        currentValue = Boolean(el.checked);
      } else if (type === 'select') {
        const selectedOpt =
          el.selectedOptions && el.selectedOptions[0]
            ? el.selectedOptions[0]
            : Array.from(el.options || []).find((o) => o.selected || o.value === el.value);
        currentValue = selectedOpt ? selectedOpt.value : el.value || '';
      } else {
        currentValue = el.value || '';
      }

      controls.push({
        kind: type,
        element: el,
        elements: [el],
        type,
        name: el.name || '',
        id: el.id || '',
        selector: buildSelector(el),
        label,
        placeholder: (el.getAttribute && el.getAttribute('placeholder')) || el.placeholder || '',
        sectionContext: getSectionContext(el),
        hidden: isElementHidden(el),
        currentValue,
        options
      });
    }

    return controls;
  }

  function parseDateParts(rawDate) {
    const str = String(rawDate || '').trim();
    if (!str) return null;

    // YYYY-MM-DD or YYYY/MM/DD
    let m = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
    if (m) {
      return {
        year: m[1],
        month: m[2].padStart(2, '0'),
        day: m[3].padStart(2, '0')
      };
    }

    // DD-MM-YYYY or DD/MM/YYYY
    m = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (m) {
      return {
        day: m[1].padStart(2, '0'),
        month: m[2].padStart(2, '0'),
        year: m[3]
      };
    }

    // DD Mon YYYY (e.g., 15 May 1998)
    m = str.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
    if (m) {
      const monthToken = m[2].toLowerCase();
      const found = MONTH_NAMES.find((aliases) => aliases.includes(monthToken));
      if (found) {
        return {
          day: m[1].padStart(2, '0'),
          month: found[0],
          year: m[3]
        };
      }
    }

    return null;
  }

  function formatDateForInput(rawDate) {
    const parts = parseDateParts(rawDate);
    if (!parts) return String(rawDate || '').trim();
    return `${parts.year}-${parts.month}-${parts.day}`;
  }

  function expandValueVariants(targetValue) {
    const raw = String(targetValue === undefined || targetValue === null ? '' : targetValue).trim();
    if (!raw) return [];
    const lower = raw.toLowerCase();
    const variants = [lower];

    // Add synonym variants
    for (const [canonical, syns] of Object.entries(VALUE_SYNONYMS)) {
      if (lower === canonical || syns.includes(lower)) {
        variants.push(canonical, ...syns);
      }
    }

    // Add numeric/month variants (e.g. "05" -> "5", "may")
    if (/^\d{1,2}$/.test(lower)) {
      const unpadded = String(parseInt(lower, 10));
      variants.push(unpadded, unpadded.padStart(2, '0'));
      const monthEntry = MONTH_NAMES.find((m) => m[0] === unpadded.padStart(2, '0'));
      if (monthEntry) variants.push(...monthEntry);
    }

    return Array.from(new Set(variants));
  }

  function findBestOptionMatch(options, targetValue) {
    const rawTarget = String(targetValue === undefined || targetValue === null ? '' : targetValue).trim();
    if (!rawTarget || !Array.isArray(options) || options.length === 0) return null;

    const validOptions = options.filter((opt) => {
      const txt = String(opt.text || '').trim();
      const val = String(opt.value || '').trim();
      if (!val && (!txt || PLACEHOLDER_OPTION_RE.test(txt))) return false;
      return !PLACEHOLDER_OPTION_RE.test(txt);
    });

    // 1. Exact value (case-sensitive)
    let match = validOptions.find((o) => String(o.value) === rawTarget);
    if (match) return match;

    const lowerTarget = rawTarget.toLowerCase();

    // 2. Exact value (case-insensitive)
    match = validOptions.find((o) => String(o.value).trim().toLowerCase() === lowerTarget);
    if (match) return match;

    // 3. Exact text (case-insensitive)
    match = validOptions.find((o) => String(o.text).trim().toLowerCase() === lowerTarget);
    if (match) return match;

    // 4. Normalized alphanumeric match
    const alnumTarget = normalizeAlnum(rawTarget);
    if (alnumTarget) {
      match = validOptions.find(
        (o) => normalizeAlnum(o.value) === alnumTarget || normalizeAlnum(o.text) === alnumTarget
      );
      if (match) return match;
    }

    // 5. Synonyms and month equivalents
    const variants = expandValueVariants(rawTarget);
    for (const variant of variants) {
      match = validOptions.find(
        (o) =>
          String(o.value).trim().toLowerCase() === variant ||
          String(o.text).trim().toLowerCase() === variant
      );
      if (match) return match;
    }

    // 6. Partial / prefix match for descriptive option texts (length >= 3)
    if (lowerTarget.length >= 3) {
      const prefixMatches = validOptions.filter((o) => {
        const txt = String(o.text).trim().toLowerCase();
        return txt.startsWith(lowerTarget) || txt.includes(lowerTarget);
      });
      if (prefixMatches.length === 1) return prefixMatches[0];
      if (prefixMatches.length > 1) {
        prefixMatches.sort((a, b) => a.text.length - b.text.length);
        return prefixMatches[0];
      }
    }

    return null;
  }

  function scoreStandardFieldMatch(control, fieldDef) {
    const fieldOwnText = normalizeText(`${control.label} ${control.name} ${control.id} ${control.placeholder}`);
    const fullContextText = normalizeText(`${control.sectionContext} ${fieldOwnText}`);
    const contextTags = detectContextTags(fullContextText);

    // Check exclude tokens against control's own label/name/id/placeholder
    for (const badToken of fieldDef.excludeTokens || []) {
      const badNorm = normalizeText(badToken);
      if (badNorm && fieldOwnText.includes(badNorm)) {
        return 0;
      }
    }

    // Context matching (present/permanent, ssc/hsc/graduation/masters)
    let contextBonus = 0;
    if (fieldDef.requireContext) {
      const req = fieldDef.requireContext;
      if (req === 'present') {
        if (contextTags.has('permanent') && !contextTags.has('present')) return 0;
        contextBonus = contextTags.has('present') ? 25 : -5;
      } else if (req === 'permanent') {
        if (!contextTags.has('permanent')) return 0;
        contextBonus = 25;
      } else {
        // Education contexts: ssc, hsc, graduation, masters
        if (!contextTags.has(req)) return 0;
        contextBonus = 25;
      }
    }

    let bestAliasScore = 0;
    const ownAlnum = normalizeAlnum(fieldOwnText);

    for (const alias of fieldDef.aliases || []) {
      const aliasNorm = normalizeText(alias);
      const aliasAlnum = normalizeAlnum(alias);
      if (!aliasNorm) continue;

      if (fieldOwnText === aliasNorm || (ownAlnum && ownAlnum === aliasAlnum)) {
        bestAliasScore = Math.max(bestAliasScore, 100);
      } else if (new RegExp(`\\b${aliasNorm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(fieldOwnText)) {
        bestAliasScore = Math.max(bestAliasScore, 70 + Math.min(aliasNorm.length, 20));
      } else if (fieldOwnText.includes(aliasNorm) && aliasNorm.length >= 4) {
        bestAliasScore = Math.max(bestAliasScore, 50 + Math.min(aliasNorm.length, 15));
      }
    }

    if (bestAliasScore === 0) return 0;

    // Bonus if control label matches exact field key name
    if (ownAlnum === normalizeAlnum(fieldDef.key)) {
      bestAliasScore += 20;
    }

    return bestAliasScore + contextBonus;
  }

  function matchSplitDobPart(control, standardFields) {
    const dob = StandardFields.resolveStandardValue(standardFields, 'dateOfBirth');
    if (!dob) return null;
    const parts = parseDateParts(dob);
    if (!parts) return null;

    const text = normalizeText(`${control.sectionContext} ${control.label} ${control.name} ${control.id}`);
    const hasDobContext = /\b(dob|birth|date of birth|b day|bday)\b/.test(text);
    if (!hasDobContext) return null;

    if (/\b(day|dd)\b/.test(text) && !/\b(month|year|yyyy)\b/.test(text)) {
      return { key: 'dateOfBirth:day', value: parts.day };
    }
    if (/\b(month|mm)\b/.test(text) && !/\b(day|year|yyyy)\b/.test(text)) {
      return { key: 'dateOfBirth:month', value: parts.month };
    }
    if (/\b(year|yyyy)\b/.test(text) && !/\b(day|month)\b/.test(text)) {
      return { key: 'dateOfBirth:year', value: parts.year };
    }
    return null;
  }

  function isYesNoSelect(control) {
    if (!control || control.type !== 'select' || !Array.isArray(control.options)) return false;
    const meaningful = control.options.filter(
      (o) => !PLACEHOLDER_OPTION_RE.test(String(o.text || '')) && (o.value || o.text)
    );
    if (meaningful.length !== 2) return false;
    const texts = meaningful.map((o) => String(o.text || '').trim().toLowerCase());
    return texts.includes('yes') && texts.includes('no');
  }

  function hasAnySectionData(standardFields, prefixList) {
    if (!standardFields) return false;
    return prefixList.some((k) => {
      const val = standardFields[k];
      return typeof val === 'boolean' ? val === true : String(val || '').trim() !== '';
    });
  }

  function findApplicableSectionToggle(control, standardFields) {
    if (control.type !== 'checkbox') return null;
    const ctrlText = normalizeText(`${control.sectionContext} ${control.label} ${control.name} ${control.id}`);
    if (!/\b(if applicable|if_applicable|applicable)\b/.test(ctrlText)) return null;

    const tags = detectContextTags(ctrlText);
    const sectionPrefixes = [
      { tag: 'ssc', key: 'sscApplicable', fields: ['sscExam', 'sscBoard', 'sscRoll', 'sscResult', 'sscGroup', 'sscPassingYear'] },
      { tag: 'hsc', key: 'hscApplicable', fields: ['hscExam', 'hscBoard', 'hscRoll', 'hscResult', 'hscGroup', 'hscPassingYear'] },
      { tag: 'graduation', key: 'gradApplicable', fields: ['gradExam', 'gradSubject', 'gradUniversity', 'gradResult', 'gradPassingYear', 'gradDuration'] },
      { tag: 'masters', key: 'mastersApplicable', fields: ['mastersExam', 'mastersSubject', 'mastersUniversity', 'mastersResult', 'mastersPassingYear', 'mastersDuration'] },
      {
        tag: 'experience',
        key: 'expApplicable',
        fields: [
          'jobEmploymentType',
          'jobOrganization',
          'jobDesignation',
          'jobAddress',
          'jobStartDate',
          'jobEndDate',
          'jobCurrentlyWorking',
          'jobDescription'
        ]
      }
    ];

    for (const sec of sectionPrefixes) {
      if (tags.has(sec.tag) && hasAnySectionData(standardFields, sec.fields)) {
        return { source: 'standard', key: sec.key, value: true, score: 110 };
      }
    }
    return null;
  }

  function findBestStandardFieldForControl(control, standardFields) {
    // Check split DOB dropdowns first
    const splitDob = matchSplitDobPart(control, standardFields);
    if (splitDob) {
      return { source: 'standard', key: splitDob.key, value: splitDob.value, score: 110 };
    }

    // Check conditional "If Applicable" checkboxes for SSC / HSC / Graduation / Masters
    const sectionToggle = findApplicableSectionToggle(control, standardFields);
    if (sectionToggle) {
      return sectionToggle;
    }

    // Handle Yes/No toggle dropdowns paired with NID / Birth Reg / Passport
    if (isYesNoSelect(control)) {
      const ownNorm = normalizeText(`${control.label} ${control.name} ${control.id}`);
      if (/\b(nid|national id)\b/.test(ownNorm) && !/\b(number|no)\b/.test(ownNorm)) {
        const hasVal = String(standardFields.nidNumber || '').trim() !== '';
        return { source: 'standard', key: 'hasNid', value: hasVal ? 'Yes' : 'No', score: 105 };
      }
      if (/\b(breg|birth reg|birth registration)\b/.test(ownNorm) && !/\b(number|no)\b/.test(ownNorm)) {
        const hasVal = String(standardFields.birthRegNumber || '').trim() !== '';
        return { source: 'standard', key: 'hasBirthReg', value: hasVal ? 'Yes' : 'No', score: 105 };
      }
      if (/\bpassport\b/.test(ownNorm) && !/\b(number|no)\b/.test(ownNorm)) {
        const hasVal = String(standardFields.passportNumber || '').trim() !== '';
        return { source: 'standard', key: 'hasPassport', value: hasVal ? 'Yes' : 'No', score: 105 };
      }
    }

    let bestMatch = null;
    for (const def of StandardFields.FIELDS) {
      const val = StandardFields.resolveStandardValue(standardFields, def.key);

      // Skip empty standard fields; handle conditional checkboxes carefully
      if (def.type === 'checkbox') {
        if (def.key === 'sameAsPresent' && val !== true) {
          // Only uncheck sameAsPresent if the user has explicit permanent address data
          const hasPerm = ['permanentDistrict', 'permanentVillage', 'permanentUpazila', 'permanentPostCode'].some(
            (k) => String(standardFields[k] || '').trim() !== ''
          );
          if (!hasPerm) continue;
        }
        if (def.key === 'jobCurrentlyWorking' && val !== true) {
          if (!String(standardFields.jobEndDate || '').trim()) continue;
        }
      } else if (String(val || '').trim() === '') {
        continue;
      }

      if (def.key === 'jobEndDate' && standardFields.jobCurrentlyWorking === true) {
        continue;
      }

      const score = scoreStandardFieldMatch(control, def);
      if (score >= 45 && (!bestMatch || score > bestMatch.score)) {
        bestMatch = {
          source: 'standard',
          key: def.key,
          value: val,
          score
        };
      }
    }

    return bestMatch;
  }

  function findMatchingCustomField(control, customFields) {
    if (!Array.isArray(customFields) || customFields.length === 0) return null;
    const normControlLabel = normalizeText(control.label);

    const hasVal = (cf) =>
      typeof cf.value === 'boolean' ? true : cf.value !== undefined && cf.value !== null && String(cf.value) !== '';

    // Pass 1: Exact identifier match (id, name, or CSS selector)
    for (const cf of customFields) {
      if (!cf || cf.enabled === false || !hasVal(cf)) continue;

      if (cf.matchId && control.id && cf.matchId === control.id) {
        return { source: 'custom', key: cf.label || cf.matchId, value: cf.value };
      }
      if (cf.matchName && control.name && cf.matchName === control.name) {
        return { source: 'custom', key: cf.label || cf.matchName, value: cf.value };
      }
      if (cf.selector && control.element && typeof control.element.matches === 'function') {
        try {
          if (control.element.matches(cf.selector)) {
            return { source: 'custom', key: cf.label || cf.selector, value: cf.value };
          }
        } catch (_err) {
          // Ignore invalid CSS selector
        }
      }
    }

    // Pass 2: Label-only match strictly for custom fields that have no id, name, or selector
    for (const cf of customFields) {
      if (!cf || cf.enabled === false || !hasVal(cf)) continue;
      if (cf.matchId || cf.matchName || cf.selector) continue;

      if (cf.label && normControlLabel && normalizeText(cf.label) === normControlLabel) {
        return { source: 'custom', key: cf.label, value: cf.value };
      }
    }

    return null;
  }

  function dispatchControlEvents(el, events) {
    if (!el || typeof el.dispatchEvent !== 'function') return;
    const EventCtor = typeof Event === 'function' ? Event : null;
    if (!EventCtor) return;
    for (const evtName of events) {
      el.dispatchEvent(new EventCtor(evtName, { bubbles: true, cancelable: true }));
    }
  }

  function setNativeInputValue(el, value) {
    const tag = getTagName(el);
    let descriptor = null;
    if (tag === 'input' && typeof HTMLInputElement !== 'undefined') {
      descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    } else if (tag === 'textarea' && typeof HTMLTextAreaElement !== 'undefined') {
      descriptor = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');
    }
    if (descriptor && typeof descriptor.set === 'function') {
      descriptor.set.call(el, value);
    } else {
      el.value = value;
    }
  }

  function toBooleanValue(val) {
    if (typeof val === 'boolean') return val;
    const norm = String(val || '').trim().toLowerCase();
    return ['true', '1', 'yes', 'on', 'checked'].includes(norm);
  }

  function applyValueToControl(control, targetValue) {
    const type = control.type;
    const el = control.element;

    if (type === 'select') {
      const options = Array.from(el.options || []).map((opt) => ({
        opt,
        value: opt.value !== undefined ? String(opt.value) : '',
        text: String(opt.textContent || opt.text || opt.value || '').replace(/\s+/g, ' ').trim()
      }));
      const matched = findBestOptionMatch(options, targetValue);
      if (!matched) {
        return { filled: false, reason: 'no-matching-option' };
      }
      const alreadySelected = el.value === matched.value;
      el.value = matched.value;
      if (matched.opt) matched.opt.selected = true;
      if (!alreadySelected) {
        dispatchControlEvents(el, ['input', 'change', 'blur']);
      }
      return { filled: true, appliedValue: matched.text || matched.value };
    }

    if (type === 'radio') {
      const items = (control.radioItems || []).map((r) => ({
        element: r.element,
        value: r.value,
        text: r.text
      }));
      const matched = findBestOptionMatch(items, targetValue);
      if (!matched || !matched.element) {
        return { filled: false, reason: 'no-matching-radio' };
      }
      if (!matched.element.checked) {
        if (typeof matched.element.click === 'function') {
          matched.element.click();
        }
        matched.element.checked = true;
        dispatchControlEvents(matched.element, ['input', 'change']);
      }
      return { filled: true, appliedValue: matched.text || matched.value };
    }

    if (type === 'checkbox') {
      const desired = toBooleanValue(targetValue);
      if (Boolean(el.checked) !== desired) {
        if (typeof el.click === 'function') {
          el.click();
        }
        el.checked = desired;
        dispatchControlEvents(el, ['input', 'change']);
      }
      return { filled: true, appliedValue: desired };
    }

    const formatted = type === 'date' ? formatDateForInput(targetValue) : String(targetValue);
    if (String(el.value || '') === formatted) {
      return { filled: true, alreadySet: true, appliedValue: formatted };
    }
    setNativeInputValue(el, formatted);
    dispatchControlEvents(el, ['input', 'change', 'blur']);
    return { filled: true, appliedValue: formatted };
  }

  /**
   * Executes one synchronous fill pass across visible form controls.
   */
  function fillFormPass(profile, doc, alreadyFilledElements, passOptions) {
    const controls = collectFormControls(doc);
    const std = (profile && profile.standardFields) || {};
    const custom = (profile && profile.customFields) || [];
    const filledSet = alreadyFilledElements || new Set();
    const opts = passOptions || {};
    const applyDeferredImmediately = opts.applyDeferred !== false;

    let filledCount = 0;
    let skippedCount = 0;
    let triggeredCascading = false;
    let triggeredPresentCascade = false;
    const details = [];

    const deferredSameAsPresent = [];

    for (const control of controls) {
      if (control.hidden) {
        skippedCount += 1;
        continue;
      }
      if (filledSet.has(control.element)) {
        continue;
      }

      const match =
        findMatchingCustomField(control, custom) || findBestStandardFieldForControl(control, std);

      if (!match) {
        continue;
      }

      if (match.key === 'sameAsPresent' && match.value === true) {
        deferredSameAsPresent.push({ control, match });
        continue;
      }

      const outcome = applyValueToControl(control, match.value);
      if (outcome.filled) {
        filledSet.add(control.element);
        filledCount += 1;
        if (control.type === 'select' || control.type === 'radio' || control.type === 'checkbox') {
          if (!outcome.alreadySet) {
            triggeredCascading = true;
            if (match.key === 'presentDistrict') {
              triggeredPresentCascade = true;
            }
          }
        }
        details.push({
          label: control.label || control.name || control.id,
          source: match.source,
          key: match.key,
          appliedValue: outcome.appliedValue
        });
      } else {
        details.push({
          label: control.label || control.name || control.id,
          source: match.source,
          key: match.key,
          skippedReason: outcome.reason
        });
      }
    }

    // Apply "Same as Present Address" once present-district cascading has settled
    if (deferredSameAsPresent.length > 0) {
      if (!triggeredPresentCascade && (applyDeferredImmediately || !triggeredCascading)) {
        for (const { control, match } of deferredSameAsPresent) {
          const outcome = applyValueToControl(control, match.value);
          if (outcome.filled) {
            filledSet.add(control.element);
            filledCount += 1;
            details.push({
              label: control.label || control.name || control.id,
              source: match.source,
              key: match.key,
              appliedValue: outcome.appliedValue
            });
          }
        }
      } else {
        triggeredCascading = true;
      }
    }

    return {
      totalControls: controls.length,
      filledCount,
      skippedCount,
      triggeredCascading,
      details
    };
  }

  /**
   * Multi-pass autofill supporting cascading dropdowns and conditional sections.
   */
  async function fillForm(profile, options) {
    const opts = options || {};
    const doc = opts.document || document;
    const delayMs = opts.passDelayMs !== undefined ? opts.passDelayMs : 450;
    const maxPasses = opts.maxPasses !== undefined ? opts.maxPasses : 4;
    const filledElements = new Set();

    let totalFilled = 0;
    let totalControls = 0;
    const allDetails = [];

    for (let pass = 0; pass < maxPasses; pass += 1) {
      const isLast = pass === maxPasses - 1 || delayMs <= 0;
      const result = fillFormPass(profile, doc, filledElements, { applyDeferred: isLast });
      totalControls = result.totalControls;
      totalFilled += result.filledCount;
      allDetails.push(...result.details);

      if (isLast || !result.triggeredCascading) {
        break;
      }

      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }

    return {
      filledCount: totalFilled,
      totalControls,
      details: allDetails
    };
  }

  /**
   * Scans the current document and returns structured descriptors for all fillable controls,
   * including current values, <select>/radio options, and suggested standard-field keys.
   */
  function scanForm(doc) {
    const controls = collectFormControls(doc || document);
    const emptyStd = StandardFields.createDefaultStandardFields();
    // Populate temporary non-empty tokens just for suggestion scoring
    const probeStd = Object.assign({}, emptyStd);
    for (const def of StandardFields.FIELDS) {
      probeStd[def.key] = def.type === 'checkbox' ? true : 'probe';
    }

    return controls.map((ctrl) => {
      const suggestion = findBestStandardFieldForControl(ctrl, probeStd);
      return {
        label: ctrl.label || ctrl.name || ctrl.id || 'Field',
        matchName: ctrl.name || '',
        matchId: ctrl.id || '',
        selector: ctrl.selector || '',
        type: ctrl.type,
        value: ctrl.currentValue,
        options: ctrl.options || [],
        sectionContext: ctrl.sectionContext || '',
        hidden: ctrl.hidden,
        suggestedStandardKey: suggestion ? suggestion.key : ''
      };
    });
  }

  return {
    normalizeText,
    normalizeAlnum,
    parseDateParts,
    formatDateForInput,
    findBestOptionMatch,
    getElementLabel,
    getSectionContext,
    collectFormControls,
    scoreStandardFieldMatch,
    findBestStandardFieldForControl,
    fillFormPass,
    fillForm,
    scanForm
  };
});
