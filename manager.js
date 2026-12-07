/* global chrome, StandardFieldsCatalog, ProfileStore, TabBridge */
(function () {
  'use strict';

  const els = {
    saveIndicator: document.getElementById('saveIndicator'),
    targetTabSelect: document.getElementById('targetTabSelect'),
    refreshTabsBtn: document.getElementById('refreshTabsBtn'),
    topCaptureBtn: document.getElementById('topCaptureBtn'),
    topFillBtn: document.getElementById('topFillBtn'),
    sidebarNewBtn: document.getElementById('sidebarNewBtn'),
    sidebarNewBox: document.getElementById('sidebarNewBox'),
    sidebarNewInput: document.getElementById('sidebarNewInput'),
    sidebarNewConfirmBtn: document.getElementById('sidebarNewConfirmBtn'),
    sidebarNewCancelBtn: document.getElementById('sidebarNewCancelBtn'),
    profileList: document.getElementById('profileList'),
    sidebarDuplicateBtn: document.getElementById('sidebarDuplicateBtn'),
    sidebarExportOneBtn: document.getElementById('sidebarExportOneBtn'),
    sidebarExportAllBtn: document.getElementById('sidebarExportAllBtn'),
    compactProfileSelect: document.getElementById('compactProfileSelect'),
    compactNewBtn: document.getElementById('compactNewBtn'),
    compactNewBox: document.getElementById('compactNewBox'),
    compactNewInput: document.getElementById('compactNewInput'),
    compactNewConfirmBtn: document.getElementById('compactNewConfirmBtn'),
    compactNewCancelBtn: document.getElementById('compactNewCancelBtn'),
    globalStatus: document.getElementById('globalStatus'),
    profileHeaderCard: document.getElementById('profileHeaderCard'),
    profileNameInput: document.getElementById('profileNameInput'),
    renameProfileBtn: document.getElementById('renameProfileBtn'),
    profileSummaryBadge: document.getElementById('profileSummaryBadge'),
    saveNowBtn: document.getElementById('saveNowBtn'),
    duplicateBtn: document.getElementById('duplicateBtn'),
    deleteBtn: document.getElementById('deleteBtn'),
    deleteConfirmBox: document.getElementById('deleteConfirmBox'),
    deleteConfirmText: document.getElementById('deleteConfirmText'),
    confirmDeleteBtn: document.getElementById('confirmDeleteBtn'),
    cancelDeleteBtn: document.getElementById('cancelDeleteBtn'),
    profileNotesInput: document.getElementById('profileNotesInput'),
    fieldSearchInput: document.getElementById('fieldSearchInput'),
    expandAllBtn: document.getElementById('expandAllBtn'),
    collapseAllBtn: document.getElementById('collapseAllBtn'),
    standardSectionsContainer: document.getElementById('standardSectionsContainer'),
    scanPageBtn: document.getElementById('scanPageBtn'),
    captureValuesBtn: document.getElementById('captureValuesBtn'),
    scannedFieldsContainer: document.getElementById('scannedFieldsContainer'),
    clearCustomFieldsBtn: document.getElementById('clearCustomFieldsBtn'),
    addCustomFieldBtn: document.getElementById('addCustomFieldBtn'),
    customFieldsContainer: document.getElementById('customFieldsContainer'),
    exportActiveBtn: document.getElementById('exportActiveBtn'),
    exportAllBtn: document.getElementById('exportAllBtn'),
    copyExportJsonBtn: document.getElementById('copyExportJsonBtn'),
    exportPreviewText: document.getElementById('exportPreviewText'),
    importFileInput: document.getElementById('importFileInput'),
    importJsonText: document.getElementById('importJsonText'),
    importModeSelect: document.getElementById('importModeSelect'),
    applyImportBtn: document.getElementById('applyImportBtn'),
    importPreviewBox: document.getElementById('importPreviewBox')
  };

  const PENDING_DRAFT_KEY = 'multiProfileFormFiller_pendingDraft_v1';
  const OPEN_SECTIONS_KEY = 'multiProfileFormFiller_openSections_v1';

  let appState = null;
  let webTabs = [];
  let lastScannedFields = [];
  let saveTimer = null;
  let isDirty = false;
  let activeSavePromise = null;
  let pendingResave = false;
  let lastLocalWriteAt = 0;

  function loadOpenSections() {
    try {
      const raw = typeof sessionStorage !== 'undefined' && sessionStorage.getItem(OPEN_SECTIONS_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) return new Set(arr);
      }
    } catch (_err) {
      // Ignore storage errors
    }
    return new Set(['personal', 'contact', 'presentAddress']);
  }

  function saveOpenSections() {
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(OPEN_SECTIONS_KEY, JSON.stringify(Array.from(openSections)));
      }
    } catch (_err) {
      // Ignore storage errors
    }
  }

  const openSections = loadOpenSections();

  function setStatus(message, type) {
    els.globalStatus.textContent = message;
    els.globalStatus.className = `status-box ${type || 'info'}`;
    els.globalStatus.classList.remove('hidden');
  }

  function getActiveProfile() {
    if (!appState || !appState.profiles.length) return null;
    return appState.profiles.find((p) => p.id === appState.activeProfileId) || appState.profiles[0];
  }

  function writePendingDraft() {
    if (!appState) return;
    try {
      localStorage.setItem(
        PENDING_DRAFT_KEY,
        JSON.stringify({ savedAt: Date.now(), state: appState })
      );
    } catch (_err) {
      // Ignore storage quota or restricted context errors
    }
  }

  function clearPendingDraft() {
    try {
      localStorage.removeItem(PENDING_DRAFT_KEY);
    } catch (_err) {
      // Ignore storage errors
    }
  }

  function consumePendingDraft() {
    try {
      const raw = localStorage.getItem(PENDING_DRAFT_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && parsed.state ? parsed.state : null;
    } catch (_err) {
      return null;
    }
  }

  function countProfileFields(profile) {
    if (!profile) return { std: 0, custom: 0 };
    let std = 0;
    for (const def of StandardFieldsCatalog.FIELDS) {
      const val = profile.standardFields[def.key];
      if (def.type === 'checkbox') {
        if (val === true) std += 1;
      } else if (val !== undefined && val !== null && String(val).trim() !== '') {
        std += 1;
      }
    }
    const custom = (profile.customFields || []).filter((c) => c.enabled !== false).length;
    return { std, custom };
  }

  async function flushSave() {
    if (!appState) return;
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }

    if (activeSavePromise) {
      pendingResave = true;
      await activeSavePromise;
      return;
    }

    const doSave = async () => {
      do {
        pendingResave = false;
        isDirty = false;
        const active = getActiveProfile();
        if (active) {
          active.updatedAt = new Date().toISOString();
        }
        // Save a deep snapshot without replacing live appState object references used by active DOM inputs.
        const snapshot = JSON.parse(JSON.stringify(appState));
        await ProfileStore.saveState(snapshot);
        lastLocalWriteAt = Date.now();
      } while (pendingResave);
    };

    activeSavePromise = doSave()
      .then(() => {
        if (!isDirty && !pendingResave) {
          clearPendingDraft();
          els.saveIndicator.textContent = `Saved at ${new Date().toLocaleTimeString()}`;
        }
        updateProfileBadges();
        refreshExportPreview();
      })
      .catch((err) => {
        isDirty = true;
        writePendingDraft();
        els.saveIndicator.textContent = 'Save failed';
        setStatus(`Could not save profile: ${err.message}`, 'error');
      })
      .finally(() => {
        activeSavePromise = null;
      });

    await activeSavePromise;
  }

  function scheduleSave(immediate) {
    isDirty = true;
    writePendingDraft();
    els.saveIndicator.textContent = 'Saving...';
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    if (immediate) {
      return flushSave();
    }
    saveTimer = setTimeout(() => {
      saveTimer = null;
      flushSave();
    }, 120);
    return Promise.resolve();
  }

  function updateProfileBadges() {
    const active = getActiveProfile();
    if (!active) return;
    const counts = countProfileFields(active);
    els.profileSummaryBadge.textContent = `${counts.std} standard • ${counts.custom} custom`;
    renderSidebarList();
  }

  function renderSidebarList() {
    els.profileList.textContent = '';
    els.compactProfileSelect.textContent = '';

    if (!appState || appState.profiles.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'muted';
      empty.textContent = 'No profiles yet. Click + New to create user-1.';
      els.profileList.appendChild(empty);

      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'No profiles';
      els.compactProfileSelect.appendChild(opt);
      return;
    }

    const active = getActiveProfile();
    for (const prof of appState.profiles) {
      const counts = countProfileFields(prof);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `profile-item${active && prof.id === active.id ? ' active' : ''}`;

      const nameSpan = document.createElement('span');
      nameSpan.className = 'profile-item-name';
      nameSpan.textContent = prof.name;

      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = String(counts.std + counts.custom);

      btn.appendChild(nameSpan);
      btn.appendChild(badge);
      btn.addEventListener('click', () => selectProfile(prof.id));
      els.profileList.appendChild(btn);

      const opt = document.createElement('option');
      opt.value = prof.id;
      opt.textContent = `${prof.name} (${counts.std + counts.custom})`;
      if (active && prof.id === active.id) opt.selected = true;
      els.compactProfileSelect.appendChild(opt);
    }
  }

  async function selectProfile(profileId) {
    if (!appState) return;
    if (isDirty || saveTimer) await flushSave();
    appState.activeProfileId = profileId;
    els.deleteConfirmBox.classList.add('hidden');
    appState = await ProfileStore.saveState(appState);
    lastLocalWriteAt = Date.now();
    clearPendingDraft();
    renderAll();
  }

  function renderProfileHeader() {
    const active = getActiveProfile();
    const hasProfile = Boolean(active);
    els.profileHeaderCard.classList.toggle('hidden', !hasProfile);
    if (!active) return;

    els.profileNameInput.value = active.name;
    els.profileNotesInput.value = active.notes || '';
    const counts = countProfileFields(active);
    els.profileSummaryBadge.textContent = `${counts.std} standard • ${counts.custom} custom`;
  }

  function renderStandardSections() {
    els.standardSectionsContainer.textContent = '';
    const active = getActiveProfile();
    if (!active) return;

    const query = (els.fieldSearchInput.value || '').trim().toLowerCase();

    for (const sec of StandardFieldsCatalog.SECTIONS) {
      const secFields = StandardFieldsCatalog.FIELDS.filter((f) => {
        if (f.section !== sec.id) return false;
        if (!query) return true;
        return (
          f.label.toLowerCase().includes(query) ||
          f.key.toLowerCase().includes(query) ||
          sec.title.toLowerCase().includes(query)
        );
      });

      if (secFields.length === 0) continue;

      const filledInSec = secFields.filter((f) => {
        const val = active.standardFields[f.key];
        return f.type === 'checkbox' ? val === true : String(val || '').trim() !== '';
      }).length;

      const card = document.createElement('div');
      card.className = 'section-card';

      const header = document.createElement('div');
      header.className = 'section-header';

      const titleSpan = document.createElement('span');
      titleSpan.textContent = sec.title;

      const rightSpan = document.createElement('span');
      rightSpan.className = filledInSec > 0 ? 'badge badge-success' : 'badge';
      rightSpan.textContent = `${filledInSec}/${secFields.length}`;

      header.appendChild(titleSpan);
      header.appendChild(rightSpan);

      const isOpen = Boolean(query) || openSections.has(sec.id);
      const body = document.createElement('div');
      body.className = `section-body${isOpen ? '' : ' hidden'}`;

      header.addEventListener('click', () => {
        const nowHidden = body.classList.toggle('hidden');
        if (nowHidden) openSections.delete(sec.id);
        else openSections.add(sec.id);
        saveOpenSections();
      });

      for (const def of secFields) {
        const wrapper = document.createElement('div');

        if (def.type === 'checkbox') {
          wrapper.className = 'checkbox-wrap';
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.id = `std_${def.key}`;
          cb.checked = Boolean(active.standardFields[def.key]);

          const lbl = document.createElement('label');
          lbl.htmlFor = cb.id;
          lbl.textContent = def.label;
          lbl.style.fontWeight = '500';
          lbl.style.cursor = 'pointer';

          cb.addEventListener('change', () => {
            const prof = getActiveProfile();
            if (!prof) return;
            prof.standardFields[def.key] = cb.checked;
            const newCount = secFields.filter((f) =>
              f.type === 'checkbox'
                ? prof.standardFields[f.key] === true
                : String(prof.standardFields[f.key] || '').trim() !== ''
            ).length;
            rightSpan.textContent = `${newCount}/${secFields.length}`;
            rightSpan.className = newCount > 0 ? 'badge badge-success' : 'badge';
            scheduleSave(true);
          });

          wrapper.appendChild(cb);
          wrapper.appendChild(lbl);
        } else {
          const lbl = document.createElement('label');
          lbl.className = 'field-label';
          lbl.htmlFor = `std_${def.key}`;
          lbl.textContent = def.label;

          let inputEl;
          if (def.type === 'select' && Array.isArray(def.options)) {
            inputEl = document.createElement('select');
            inputEl.className = 'select';
            for (const optText of def.options) {
              const opt = document.createElement('option');
              opt.value = optText;
              opt.textContent = optText || '-- Select --';
              inputEl.appendChild(opt);
            }
            const curVal = String(active.standardFields[def.key] || '');
            if (curVal && !def.options.includes(curVal)) {
              const extraOpt = document.createElement('option');
              extraOpt.value = curVal;
              extraOpt.textContent = curVal;
              inputEl.appendChild(extraOpt);
            }
            inputEl.value = curVal;
          } else if (def.type === 'textarea') {
            wrapper.style.gridColumn = '1 / -1';
            inputEl = document.createElement('textarea');
            inputEl.className = 'textarea';
            inputEl.rows = 3;
            if (def.maxLength) inputEl.maxLength = def.maxLength;
            inputEl.placeholder = def.placeholder || '';
            inputEl.value = String(active.standardFields[def.key] || '');
          } else {
            inputEl = document.createElement('input');
            inputEl.className = 'input';
            inputEl.type = def.type || 'text';
            inputEl.placeholder = def.placeholder || '';
            inputEl.value = String(active.standardFields[def.key] || '');
          }

          inputEl.id = `std_${def.key}`;
          const handleStdUpdate = (immediate) => {
            const prof = getActiveProfile();
            if (!prof) return;
            prof.standardFields[def.key] = inputEl.value;
            const newCount = secFields.filter((f) =>
              f.type === 'checkbox'
                ? prof.standardFields[f.key] === true
                : String(prof.standardFields[f.key] || '').trim() !== ''
            ).length;
            rightSpan.textContent = `${newCount}/${secFields.length}`;
            rightSpan.className = newCount > 0 ? 'badge badge-success' : 'badge';
            scheduleSave(immediate);
          };

          if (def.type === 'select') {
            inputEl.addEventListener('change', () => handleStdUpdate(true));
          } else {
            inputEl.addEventListener('input', () => handleStdUpdate(false));
            inputEl.addEventListener('change', () => handleStdUpdate(true));
          }

          wrapper.appendChild(lbl);
          wrapper.appendChild(inputEl);
        }

        body.appendChild(wrapper);
      }

      card.appendChild(header);
      card.appendChild(body);
      els.standardSectionsContainer.appendChild(card);
    }
  }

  function renderCustomFields() {
    els.customFieldsContainer.textContent = '';
    const active = getActiveProfile();
    if (!active) return;

    if (!active.customFields || active.customFields.length === 0) {
      const msg = document.createElement('div');
      msg.className = 'muted';
      msg.textContent = 'No custom fields yet. Click "Scan Target Page" above or "+ Add Custom Field".';
      els.customFieldsContainer.appendChild(msg);
      return;
    }

    active.customFields.forEach((cf) => {
      const cfId = cf.id;
      const getLiveCustomField = () => {
        const prof = getActiveProfile();
        if (!prof || !Array.isArray(prof.customFields)) return null;
        return prof.customFields.find((item) => item.id === cfId) || null;
      };

      const row = document.createElement('div');
      row.className = 'custom-field-row';

      // Column 1: Label & Enable toggle
      const colLabel = document.createElement('div');
      const lblHeader = document.createElement('div');
      lblHeader.className = 'row';
      lblHeader.style.marginBottom = '4px';

      const enCb = document.createElement('input');
      enCb.type = 'checkbox';
      enCb.checked = cf.enabled !== false;
      enCb.title = 'Enable/disable this mapping';
      enCb.addEventListener('change', () => {
        const target = getLiveCustomField();
        if (!target) return;
        target.enabled = enCb.checked;
        scheduleSave(true);
      });

      const lblTitle = document.createElement('span');
      lblTitle.className = 'field-label';
      lblTitle.style.marginBottom = '0';
      lblTitle.textContent = 'Label';

      lblHeader.appendChild(enCb);
      lblHeader.appendChild(lblTitle);

      const labelInput = document.createElement('input');
      labelInput.className = 'input';
      labelInput.type = 'text';
      labelInput.value = cf.label || '';
      labelInput.placeholder = 'Field label';
      labelInput.addEventListener('input', () => {
        const target = getLiveCustomField();
        if (!target) return;
        target.label = labelInput.value;
        scheduleSave(false);
      });

      colLabel.appendChild(lblHeader);
      colLabel.appendChild(labelInput);

      // Column 2: Match ID / Name
      const colMatch = document.createElement('div');
      const matchLbl = document.createElement('label');
      matchLbl.className = 'field-label';
      matchLbl.textContent = 'Match ID / Name';
      const matchInput = document.createElement('input');
      matchInput.className = 'input';
      matchInput.type = 'text';
      matchInput.value = cf.matchId || cf.matchName || '';
      matchInput.placeholder = 'element id or name';
      matchInput.addEventListener('input', () => {
        const target = getLiveCustomField();
        if (!target) return;
        target.matchId = matchInput.value.trim();
        target.matchName = matchInput.value.trim();
        scheduleSave(false);
      });
      colMatch.appendChild(matchLbl);
      colMatch.appendChild(matchInput);

      // Column 3: Type
      const colType = document.createElement('div');
      const typeLbl = document.createElement('label');
      typeLbl.className = 'field-label';
      typeLbl.textContent = 'Type';
      const typeSel = document.createElement('select');
      typeSel.className = 'select';
      for (const t of ['text', 'select', 'radio', 'checkbox', 'date', 'textarea', 'number', 'tel', 'email']) {
        const o = document.createElement('option');
        o.value = t;
        o.textContent = t;
        if ((cf.type || 'text') === t) o.selected = true;
        typeSel.appendChild(o);
      }
      typeSel.addEventListener('change', () => {
        const target = getLiveCustomField();
        if (!target) return;
        target.type = typeSel.value;
        scheduleSave(true);
        renderCustomFields();
      });
      colType.appendChild(typeLbl);
      colType.appendChild(typeSel);

      // Column 4: Value
      const colVal = document.createElement('div');
      const valLbl = document.createElement('label');
      valLbl.className = 'field-label';
      valLbl.textContent = 'Value';
      colVal.appendChild(valLbl);

      if (cf.type === 'checkbox') {
        const cbWrap = document.createElement('div');
        cbWrap.className = 'row';
        cbWrap.style.height = '32px';
        const valCb = document.createElement('input');
        valCb.type = 'checkbox';
        valCb.checked = Boolean(cf.value === true || cf.value === 'true');
        const cbText = document.createElement('span');
        cbText.textContent = valCb.checked ? 'Checked' : 'Unchecked';
        valCb.addEventListener('change', () => {
          const target = getLiveCustomField();
          if (!target) return;
          target.value = valCb.checked;
          cbText.textContent = valCb.checked ? 'Checked' : 'Unchecked';
          scheduleSave(true);
        });
        cbWrap.appendChild(valCb);
        cbWrap.appendChild(cbText);
        colVal.appendChild(cbWrap);
      } else if (Array.isArray(cf.options) && cf.options.length > 0) {
        const valSel = document.createElement('select');
        valSel.className = 'select';
        const blankOpt = document.createElement('option');
        blankOpt.value = '';
        blankOpt.textContent = '-- Select --';
        valSel.appendChild(blankOpt);
        for (const opt of cf.options) {
          const o = document.createElement('option');
          o.value = opt.value;
          o.textContent = opt.text || opt.value;
          valSel.appendChild(o);
        }
        valSel.value = String(cf.value || '');
        valSel.addEventListener('change', () => {
          const target = getLiveCustomField();
          if (!target) return;
          target.value = valSel.value;
          scheduleSave(true);
        });
        colVal.appendChild(valSel);
      } else {
        const valInput = document.createElement('input');
        valInput.className = 'input';
        valInput.type = cf.type === 'date' ? 'date' : 'text';
        valInput.value = cf.value !== undefined && cf.value !== null ? String(cf.value) : '';
        valInput.placeholder = 'Value to fill';
        valInput.addEventListener('input', () => {
          const target = getLiveCustomField();
          if (!target) return;
          target.value = valInput.value;
          scheduleSave(false);
        });
        valInput.addEventListener('change', () => {
          const target = getLiveCustomField();
          if (!target) return;
          target.value = valInput.value;
          scheduleSave(true);
        });
        colVal.appendChild(valInput);
      }

      // Column 5: Delete
      const delBtn = document.createElement('button');
      delBtn.className = 'btn btn-danger btn-sm';
      delBtn.textContent = 'Remove';
      delBtn.addEventListener('click', () => {
        const prof = getActiveProfile();
        if (!prof) return;
        prof.customFields = prof.customFields.filter((item) => item.id !== cfId);
        renderCustomFields();
        scheduleSave(true);
      });

      row.appendChild(colLabel);
      row.appendChild(colMatch);
      row.appendChild(colType);
      row.appendChild(colVal);
      row.appendChild(delBtn);

      els.customFieldsContainer.appendChild(row);
    });
  }

  function renderScannedFields() {
    els.scannedFieldsContainer.textContent = '';
    if (!lastScannedFields || lastScannedFields.length === 0) {
      els.scannedFieldsContainer.classList.add('hidden');
      return;
    }

    els.scannedFieldsContainer.classList.remove('hidden');
    const summary = document.createElement('div');
    summary.className = 'muted';
    summary.textContent = `Found ${lastScannedFields.length} fillable field(s) on target tab:`;
    els.scannedFieldsContainer.appendChild(summary);

    const active = getActiveProfile();

    for (const sf of lastScannedFields) {
      const row = document.createElement('div');
      row.className = 'scanned-field-row';

      const info = document.createElement('div');
      info.className = 'col';
      info.style.gap = '2px';

      const titleLine = document.createElement('div');
      titleLine.className = 'row';
      const strong = document.createElement('strong');
      strong.textContent = sf.label;
      const typeBadge = document.createElement('span');
      typeBadge.className = 'badge';
      typeBadge.textContent = sf.type;
      titleLine.appendChild(strong);
      titleLine.appendChild(typeBadge);

      if (sf.suggestedStandardKey) {
        const stdBadge = document.createElement('span');
        stdBadge.className = 'badge badge-success';
        stdBadge.textContent = `Auto: ${sf.suggestedStandardKey}`;
        titleLine.appendChild(stdBadge);
      } else {
        const unmappedBadge = document.createElement('span');
        unmappedBadge.className = 'badge badge-warning';
        unmappedBadge.textContent = 'Custom only';
        titleLine.appendChild(unmappedBadge);
      }

      const meta = document.createElement('div');
      meta.className = 'muted';
      const parts = [];
      if (sf.matchId) parts.push(`id="${sf.matchId}"`);
      if (sf.matchName && sf.matchName !== sf.matchId) parts.push(`name="${sf.matchName}"`);
      if (sf.options && sf.options.length > 0) parts.push(`${sf.options.length} options`);
      if (sf.value !== '' && sf.value !== false && sf.value !== undefined) {
        parts.push(`current="${String(sf.value)}"`);
      }
      meta.textContent = parts.join(' • ');

      info.appendChild(titleLine);
      info.appendChild(meta);

      const addBtn = document.createElement('button');
      addBtn.className = 'btn btn-sm';
      const alreadyCustom =
        active &&
        active.customFields.some(
          (c) => (sf.matchId && c.matchId === sf.matchId) || (sf.matchName && c.matchName === sf.matchName)
        );
      addBtn.textContent = alreadyCustom ? 'Update Mapping' : '+ Add to Custom';
      addBtn.addEventListener('click', async () => {
        const prof = getActiveProfile();
        if (!prof) return;
        if (isDirty || saveTimer) await flushSave();
        const { profile: updated } = ProfileStore.mergeScannedFieldsIntoProfile(prof, [sf], {
          onlyWithValues: false,
          forceCustom: true
        });
        const up = ProfileStore.upsertProfile(appState, updated);
        appState = await ProfileStore.saveState(up.state);
        lastLocalWriteAt = Date.now();
        clearPendingDraft();
        renderAll();
        setStatus(`Added "${sf.label}" to "${updated.name}" custom fields.`, 'success');
      });

      row.appendChild(info);
      row.appendChild(addBtn);
      els.scannedFieldsContainer.appendChild(row);
    }
  }

  function refreshExportPreview() {
    if (!appState) return;
    const exported = ProfileStore.exportProfilesToJson(appState);
    els.exportPreviewText.value = exported.jsonText;
  }

  function renderAll() {
    renderSidebarList();
    renderProfileHeader();
    renderStandardSections();
    renderCustomFields();
    renderScannedFields();
    refreshExportPreview();
  }

  async function refreshWebTabs() {
    const prevSelected = Number(els.targetTabSelect.value || 0);
    webTabs = await TabBridge.listWebTabs();
    els.targetTabSelect.textContent = '';

    if (webTabs.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'No open http/https tabs found';
      els.targetTabSelect.appendChild(opt);
      els.topFillBtn.disabled = true;
      els.topCaptureBtn.disabled = true;
      els.scanPageBtn.disabled = true;
      els.captureValuesBtn.disabled = true;
      return;
    }

    els.topFillBtn.disabled = false;
    els.topCaptureBtn.disabled = false;
    els.scanPageBtn.disabled = false;
    els.captureValuesBtn.disabled = false;

    for (const tab of webTabs) {
      const opt = document.createElement('option');
      opt.value = String(tab.id);
      let host = '';
      try {
        host = new URL(tab.url).hostname;
      } catch (_e) {
        host = '';
      }
      opt.textContent = `${host ? `[${host}] ` : ''}${tab.title || tab.url}`;
      if (tab.id === prevSelected) opt.selected = true;
      els.targetTabSelect.appendChild(opt);
    }

    if (!els.targetTabSelect.value && webTabs[0]) {
      els.targetTabSelect.value = String(webTabs[0].id);
    }
  }

  function getSelectedTabId() {
    const id = Number(els.targetTabSelect.value || 0);
    return id > 0 ? id : null;
  }

  function triggerDownload(filename, content) {
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function switchTab(tabName) {
    for (const btn of document.querySelectorAll('.tab-btn')) {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    }
    document.getElementById('tab-standard').classList.toggle('hidden', tabName !== 'standard');
    document.getElementById('tab-custom').classList.toggle('hidden', tabName !== 'custom');
    document.getElementById('tab-import-export').classList.toggle('hidden', tabName !== 'import-export');
  }

  async function createNewProfileFromInput(inputEl, boxEl) {
    try {
      if (isDirty || saveTimer) await flushSave();
      const name = inputEl.value.trim();
      const res = ProfileStore.addProfile(appState, name);
      appState = await ProfileStore.saveState(res.state);
      lastLocalWriteAt = Date.now();
      clearPendingDraft();
      inputEl.value = '';
      boxEl.classList.add('hidden');
      renderAll();
      setStatus(`Created profile "${res.profile.name}".`, 'success');
    } catch (err) {
      setStatus(err.message, 'error');
    }
  }

  async function runFillOnTargetTab() {
    await scheduleSave(true);
    const active = getActiveProfile();
    if (!active) {
      setStatus('Create or select a profile first.', 'error');
      return;
    }
    const tabId = getSelectedTabId();
    if (!tabId) {
      setStatus('Select an open web page tab in the top bar first.', 'error');
      return;
    }

    els.topFillBtn.disabled = true;
    els.topFillBtn.textContent = 'Filling...';
    try {
      const res = await TabBridge.fillTabWithProfile(tabId, active);
      setStatus(
        res.filledCount > 0
          ? `Filled ${res.filledCount} field(s) on target tab using "${active.name}".`
          : `No matching unfilled fields found (${res.totalControls} controls scanned).`,
        res.filledCount > 0 ? 'success' : 'info'
      );
    } catch (err) {
      setStatus(`Fill failed: ${err.message}`, 'error');
    } finally {
      els.topFillBtn.disabled = false;
      els.topFillBtn.textContent = 'Fill Form';
    }
  }

  async function runScanTargetTab(captureValues) {
    if (isDirty || saveTimer) await flushSave();
    const active = getActiveProfile();
    const tabId = getSelectedTabId();
    if (!tabId) {
      setStatus('Select an open web page tab in the top bar first.', 'error');
      return;
    }

    try {
      const scanned = await TabBridge.scanTabForm(tabId);
      lastScannedFields = scanned;
      renderScannedFields();

      if (captureValues) {
        if (!active) {
          setStatus('Create or select a profile before capturing values.', 'error');
          return;
        }
        const { profile: updated, capturedCount } = ProfileStore.mergeScannedFieldsIntoProfile(
          active,
          scanned,
          { onlyWithValues: true }
        );
        if (capturedCount === 0) {
          setStatus(`Scanned ${scanned.length} fields, but none had entered values yet.`, 'info');
          return;
        }
        const up = ProfileStore.upsertProfile(appState, updated);
        appState = await ProfileStore.saveState(up.state);
        lastLocalWriteAt = Date.now();
        clearPendingDraft();
        renderAll();
        setStatus(`Captured ${capturedCount} filled field(s) into "${updated.name}".`, 'success');
      } else {
        switchTab('custom');
        setStatus(`Scanned ${scanned.length} fillable field(s) from target tab.`, 'success');
      }
    } catch (err) {
      setStatus(`Scan failed: ${err.message}`, 'error');
    }
  }

  function updateImportPreview() {
    const text = els.importJsonText.value;
    if (!text.trim()) {
      els.importPreviewBox.classList.add('hidden');
      return;
    }
    const parsed = ProfileStore.parseImportJson(text);
    if (!parsed.ok) {
      els.importPreviewBox.textContent = parsed.error;
      els.importPreviewBox.className = 'status-box error';
      els.importPreviewBox.classList.remove('hidden');
      return;
    }
    const names = parsed.profiles.map((p) => p.name).join(', ');
    els.importPreviewBox.textContent = `Ready to import ${parsed.profiles.length} profile(s): ${names}`;
    els.importPreviewBox.className = 'status-box info';
    els.importPreviewBox.classList.remove('hidden');
  }

  // Event bindings
  for (const btn of document.querySelectorAll('.tab-btn')) {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  }

  els.refreshTabsBtn.addEventListener('click', () => refreshWebTabs());
  els.topFillBtn.addEventListener('click', () => runFillOnTargetTab());
  els.topCaptureBtn.addEventListener('click', () => runScanTargetTab(true));
  els.scanPageBtn.addEventListener('click', () => runScanTargetTab(false));
  els.captureValuesBtn.addEventListener('click', () => runScanTargetTab(true));

  els.compactProfileSelect.addEventListener('change', () => {
    if (els.compactProfileSelect.value) selectProfile(els.compactProfileSelect.value);
  });

  els.sidebarNewBtn.addEventListener('click', () => {
    els.sidebarNewBox.classList.toggle('hidden');
    if (!els.sidebarNewBox.classList.contains('hidden')) {
      els.sidebarNewInput.value = `user-${(appState ? appState.profiles.length : 0) + 1}`;
      els.sidebarNewInput.focus();
      els.sidebarNewInput.select();
    }
  });
  els.sidebarNewCancelBtn.addEventListener('click', () => els.sidebarNewBox.classList.add('hidden'));
  els.sidebarNewConfirmBtn.addEventListener('click', () =>
    createNewProfileFromInput(els.sidebarNewInput, els.sidebarNewBox)
  );
  els.sidebarNewInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') els.sidebarNewConfirmBtn.click();
  });

  els.compactNewBtn.addEventListener('click', () => {
    els.compactNewBox.classList.toggle('hidden');
    if (!els.compactNewBox.classList.contains('hidden')) {
      els.compactNewInput.value = `user-${(appState ? appState.profiles.length : 0) + 1}`;
      els.compactNewInput.focus();
      els.compactNewInput.select();
    }
  });
  els.compactNewCancelBtn.addEventListener('click', () => els.compactNewBox.classList.add('hidden'));
  els.compactNewConfirmBtn.addEventListener('click', () =>
    createNewProfileFromInput(els.compactNewInput, els.compactNewBox)
  );
  els.compactNewInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') els.compactNewConfirmBtn.click();
  });

  els.renameProfileBtn.addEventListener('click', async () => {
    if (isDirty || saveTimer) await flushSave();
    const active = getActiveProfile();
    if (!active) return;
    try {
      const res = ProfileStore.renameProfile(appState, active.id, els.profileNameInput.value);
      appState = await ProfileStore.saveState(res.state);
      lastLocalWriteAt = Date.now();
      clearPendingDraft();
      renderAll();
      setStatus(`Renamed profile to "${res.profile.name}".`, 'success');
    } catch (err) {
      setStatus(err.message, 'error');
    }
  });

  els.profileNameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      els.renameProfileBtn.click();
    }
  });

  els.profileNotesInput.addEventListener('input', () => {
    const active = getActiveProfile();
    if (!active) return;
    active.notes = els.profileNotesInput.value;
    scheduleSave(false);
  });

  els.profileNotesInput.addEventListener('change', () => {
    const active = getActiveProfile();
    if (!active) return;
    active.notes = els.profileNotesInput.value;
    scheduleSave(true);
  });

  els.saveNowBtn.addEventListener('click', async () => {
    await scheduleSave(true);
    setStatus('Profile saved.', 'success');
  });

  async function handleDuplicate() {
    if (isDirty || saveTimer) await flushSave();
    const active = getActiveProfile();
    if (!active) return;
    const res = ProfileStore.duplicateProfile(appState, active.id);
    appState = await ProfileStore.saveState(res.state);
    lastLocalWriteAt = Date.now();
    clearPendingDraft();
    renderAll();
    setStatus(`Duplicated as "${res.profile.name}".`, 'success');
  }

  els.duplicateBtn.addEventListener('click', handleDuplicate);
  els.sidebarDuplicateBtn.addEventListener('click', handleDuplicate);

  els.deleteBtn.addEventListener('click', () => {
    const active = getActiveProfile();
    if (!active) return;
    els.deleteConfirmText.textContent = `Delete profile "${active.name}" permanently?`;
    els.deleteConfirmBox.classList.remove('hidden');
  });
  els.cancelDeleteBtn.addEventListener('click', () => els.deleteConfirmBox.classList.add('hidden'));
  els.confirmDeleteBtn.addEventListener('click', async () => {
    const active = getActiveProfile();
    if (!active) return;
    const deletedName = active.name;
    appState = ProfileStore.deleteProfile(appState, active.id);
    appState = await ProfileStore.saveState(appState);
    lastLocalWriteAt = Date.now();
    isDirty = false;
    clearPendingDraft();
    els.deleteConfirmBox.classList.add('hidden');
    renderAll();
    setStatus(`Deleted profile "${deletedName}".`, 'info');
  });

  els.fieldSearchInput.addEventListener('input', () => renderStandardSections());
  els.expandAllBtn.addEventListener('click', () => {
    for (const sec of StandardFieldsCatalog.SECTIONS) openSections.add(sec.id);
    saveOpenSections();
    renderStandardSections();
  });
  els.collapseAllBtn.addEventListener('click', () => {
    openSections.clear();
    saveOpenSections();
    renderStandardSections();
  });

  els.clearCustomFieldsBtn.addEventListener('click', () => {
    const active = getActiveProfile();
    if (!active) return;
    if (!active.customFields || active.customFields.length === 0) {
      setStatus('No custom fields to clear.', 'info');
      return;
    }
    const removedCount = active.customFields.length;
    active.customFields = [];
    renderCustomFields();
    scheduleSave(true);
    setStatus(`Cleared ${removedCount} custom field(s) from "${active.name}".`, 'info');
  });

  els.addCustomFieldBtn.addEventListener('click', () => {
    const active = getActiveProfile();
    if (!active) return;
    active.customFields.push(
      ProfileStore.normalizeCustomField({
        label: 'Custom Field',
        matchId: '',
        matchName: '',
        type: 'text',
        value: '',
        enabled: true
      })
    );
    renderCustomFields();
    scheduleSave(true);
  });

  function exportOne() {
    const active = getActiveProfile();
    if (!active) return;
    const exported = ProfileStore.exportProfilesToJson(appState, active.id);
    triggerDownload(exported.filename, exported.jsonText);
    setStatus(`Exported "${active.name}" to ${exported.filename}.`, 'success');
  }

  function exportAll() {
    const exported = ProfileStore.exportProfilesToJson(appState);
    triggerDownload(exported.filename, exported.jsonText);
    setStatus(`Exported ${appState.profiles.length} profile(s) to ${exported.filename}.`, 'success');
  }

  els.exportActiveBtn.addEventListener('click', exportOne);
  els.sidebarExportOneBtn.addEventListener('click', exportOne);
  els.exportAllBtn.addEventListener('click', exportAll);
  els.sidebarExportAllBtn.addEventListener('click', exportAll);

  els.copyExportJsonBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(els.exportPreviewText.value);
      setStatus('Copied all profiles JSON to clipboard.', 'success');
    } catch (_err) {
      els.exportPreviewText.select();
      document.execCommand('copy');
      setStatus('Copied JSON to clipboard.', 'success');
    }
  });

  els.importFileInput.addEventListener('change', async () => {
    const file = els.importFileInput.files && els.importFileInput.files[0];
    if (!file) return;
    const text = await file.text();
    els.importJsonText.value = text;
    updateImportPreview();
  });

  els.importJsonText.addEventListener('input', () => updateImportPreview());

  els.applyImportBtn.addEventListener('click', async () => {
    const parsed = ProfileStore.parseImportJson(els.importJsonText.value);
    if (!parsed.ok) {
      setStatus(parsed.error, 'error');
      return;
    }
    if (isDirty || saveTimer) await flushSave();
    const applied = ProfileStore.applyImportedProfiles(appState, parsed.profiles, els.importModeSelect.value);
    appState = await ProfileStore.saveState(applied.state);
    lastLocalWriteAt = Date.now();
    isDirty = false;
    clearPendingDraft();
    els.importJsonText.value = '';
    els.importFileInput.value = '';
    els.importPreviewBox.classList.add('hidden');
    renderAll();
    setStatus(
      `Imported ${parsed.profiles.length} profile(s) (${applied.addedCount} added, ${applied.updatedCount} updated).`,
      'success'
    );
  });

  // Immediately flush unsaved field edits when leaving a field or unloading/refreshing the page
  for (const container of [els.standardSectionsContainer, els.customFieldsContainer, els.profileNotesInput]) {
    container.addEventListener('focusout', () => {
      if (isDirty || saveTimer) {
        flushSave();
      }
    });
  }

  function flushOnExit() {
    if (isDirty || saveTimer || pendingResave || activeSavePromise) {
      writePendingDraft();
      flushSave();
    }
  }

  window.addEventListener('beforeunload', flushOnExit);
  window.addEventListener('pagehide', flushOnExit);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushOnExit();
    }
  });

  async function init() {
    appState = await ProfileStore.loadState();

    const pendingDraft = consumePendingDraft();
    if (pendingDraft && Array.isArray(pendingDraft.profiles)) {
      appState = await ProfileStore.saveState(pendingDraft);
      lastLocalWriteAt = Date.now();
      clearPendingDraft();
    }

    const params = new URLSearchParams(window.location.search);
    const requestedProfile = params.get('profile');
    if (requestedProfile && appState.profiles.some((p) => p.id === requestedProfile)) {
      appState.activeProfileId = requestedProfile;
      appState = await ProfileStore.saveState(appState);
      lastLocalWriteAt = Date.now();
    }

    const requestedTab = params.get('tab');
    if (requestedTab === 'import') {
      switchTab('import-export');
    } else if (requestedTab === 'custom') {
      switchTab('custom');
    }

    await refreshWebTabs();
    renderAll();

    if (typeof chrome !== 'undefined' && chrome.tabs) {
      chrome.tabs.onActivated.addListener(() => refreshWebTabs());
      chrome.tabs.onUpdated.addListener((_id, changeInfo) => {
        if (changeInfo.status === 'complete' || changeInfo.title) {
          refreshWebTabs();
        }
      });
    }

    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== 'local' || !changes[ProfileStore.STORAGE_KEY]) return;
        if (isDirty || activeSavePromise || Date.now() - lastLocalWriteAt < 300) return;
        ProfileStore.loadState().then((fresh) => {
          appState = fresh;
          renderAll();
        });
      });
    }
  }

  init().catch((err) => setStatus(`Initialization error: ${err.message}`, 'error'));
})();
