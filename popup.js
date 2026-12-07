/* global chrome, StandardFieldsCatalog, ProfileStore, TabBridge */
(function () {
  'use strict';

  const els = {
    profileSelect: document.getElementById('profileSelect'),
    profileMeta: document.getElementById('profileMeta'),
    toggleNewProfileBtn: document.getElementById('toggleNewProfileBtn'),
    newProfileBox: document.getElementById('newProfileBox'),
    newProfileNameInput: document.getElementById('newProfileNameInput'),
    createProfileBtn: document.getElementById('createProfileBtn'),
    cancelNewProfileBtn: document.getElementById('cancelNewProfileBtn'),
    fillBtn: document.getElementById('fillBtn'),
    capturePageBtn: document.getElementById('capturePageBtn'),
    editProfileBtn: document.getElementById('editProfileBtn'),
    openSidePanelBtn: document.getElementById('openSidePanelBtn'),
    openManagerBtn: document.getElementById('openManagerBtn'),
    exportSelectedBtn: document.getElementById('exportSelectedBtn'),
    exportAllBtn: document.getElementById('exportAllBtn'),
    importFileTabBtn: document.getElementById('importFileTabBtn'),
    togglePasteImportBtn: document.getElementById('togglePasteImportBtn'),
    pasteImportBox: document.getElementById('pasteImportBox'),
    pasteImportText: document.getElementById('pasteImportText'),
    pasteImportMode: document.getElementById('pasteImportMode'),
    applyPasteImportBtn: document.getElementById('applyPasteImportBtn'),
    cancelPasteImportBtn: document.getElementById('cancelPasteImportBtn'),
    statusBox: document.getElementById('statusBox'),
    fillDetailsList: document.getElementById('fillDetailsList')
  };

  let appState = null;

  function setStatus(message, type) {
    els.statusBox.textContent = message;
    els.statusBox.className = `status-box ${type || 'info'}`;
    els.statusBox.classList.remove('hidden');
  }

  function showDetails(details) {
    els.fillDetailsList.textContent = '';
    if (!Array.isArray(details) || details.length === 0) {
      els.fillDetailsList.classList.add('hidden');
      return;
    }
    for (const item of details.slice(0, 25)) {
      const li = document.createElement('li');
      if (item.skippedReason) {
        li.textContent = `${item.label}: skipped (${item.skippedReason})`;
      } else {
        li.textContent = `${item.label} -> ${String(item.appliedValue)}`;
      }
      els.fillDetailsList.appendChild(li);
    }
    els.fillDetailsList.classList.remove('hidden');
  }

  function countFilledStandard(profile) {
    if (!profile || !profile.standardFields) return 0;
    let count = 0;
    for (const def of StandardFieldsCatalog.FIELDS) {
      const val = profile.standardFields[def.key];
      if (def.type === 'checkbox') {
        if (val === true) count += 1;
      } else if (val !== undefined && val !== null && String(val).trim() !== '') {
        count += 1;
      }
    }
    return count;
  }

  function getSelectedProfile() {
    if (!appState) return null;
    return appState.profiles.find((p) => p.id === appState.activeProfileId) || appState.profiles[0] || null;
  }

  function render() {
    els.profileSelect.textContent = '';
    if (!appState || appState.profiles.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'No profiles yet — click + New';
      els.profileSelect.appendChild(opt);
      els.fillBtn.disabled = true;
      els.capturePageBtn.disabled = true;
      els.editProfileBtn.disabled = true;
      els.exportSelectedBtn.disabled = true;
      els.profileMeta.textContent = 'Create a profile such as user-1 or user-2.';
      return;
    }

    for (const prof of appState.profiles) {
      const opt = document.createElement('option');
      opt.value = prof.id;
      opt.textContent = prof.name;
      if (prof.id === appState.activeProfileId) {
        opt.selected = true;
      }
      els.profileSelect.appendChild(opt);
    }

    const active = getSelectedProfile();
    els.fillBtn.disabled = !active;
    els.capturePageBtn.disabled = !active;
    els.editProfileBtn.disabled = !active;
    els.exportSelectedBtn.disabled = !active;

    if (active) {
      const stdCount = countFilledStandard(active);
      const customCount = (active.customFields || []).filter((c) => c.enabled !== false).length;
      els.profileMeta.textContent = `${stdCount} standard field(s) • ${customCount} custom/captured field(s)`;
    }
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

  async function openManagerPage(extraQuery) {
    const url = chrome.runtime.getURL(`manager.html?mode=tab${extraQuery ? `&${extraQuery}` : ''}`);
    await chrome.tabs.create({ url });
  }

  async function init() {
    appState = await ProfileStore.loadState();
    render();

    const activeTab = await TabBridge.getActiveWebTab();
    if (activeTab) {
      setStatus(`Ready on: ${activeTab.title || activeTab.url}`, 'info');
    } else {
      setStatus('Open a web page with a form to fill or capture.', 'info');
    }

    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== 'local' || !changes[ProfileStore.STORAGE_KEY]) return;
        ProfileStore.loadState().then((fresh) => {
          appState = fresh;
          render();
        });
      });
    }
  }

  els.profileSelect.addEventListener('change', async () => {
    if (!appState) return;
    appState.activeProfileId = els.profileSelect.value || null;
    appState = await ProfileStore.saveState(appState);
    render();
  });

  els.toggleNewProfileBtn.addEventListener('click', () => {
    els.newProfileBox.classList.toggle('hidden');
    if (!els.newProfileBox.classList.contains('hidden')) {
      els.newProfileNameInput.value = `user-${(appState ? appState.profiles.length : 0) + 1}`;
      els.newProfileNameInput.focus();
      els.newProfileNameInput.select();
    }
  });

  els.cancelNewProfileBtn.addEventListener('click', () => {
    els.newProfileBox.classList.add('hidden');
  });

  els.createProfileBtn.addEventListener('click', async () => {
    try {
      const name = els.newProfileNameInput.value.trim();
      const res = ProfileStore.addProfile(appState, name);
      appState = await ProfileStore.saveState(res.state);
      els.newProfileBox.classList.add('hidden');
      render();
      setStatus(`Created profile "${res.profile.name}".`, 'success');
    } catch (err) {
      setStatus(err.message, 'error');
    }
  });

  els.newProfileNameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') els.createProfileBtn.click();
  });

  els.fillBtn.addEventListener('click', async () => {
    const profile = getSelectedProfile();
    if (!profile) return;

    showDetails([]);
    const tab = await TabBridge.getActiveWebTab();
    if (!tab) {
      setStatus('No active http/https web page found to fill.', 'error');
      return;
    }

    els.fillBtn.disabled = true;
    els.fillBtn.textContent = 'Filling...';
    try {
      const result = await TabBridge.fillTabWithProfile(tab.id, profile);
      if (result.filledCount > 0) {
        setStatus(`Filled ${result.filledCount} field(s) using "${profile.name}".`, 'success');
      } else {
        setStatus(
          `No matching unfilled fields found on page (${result.totalControls} controls scanned). Try "Capture Page" or edit "${profile.name}" in Manager.`,
          'info'
        );
      }
      showDetails(result.details);
    } catch (err) {
      setStatus(`Fill failed: ${err.message}`, 'error');
    } finally {
      els.fillBtn.disabled = false;
      els.fillBtn.textContent = 'Fill Form Now';
    }
  });

  els.capturePageBtn.addEventListener('click', async () => {
    const profile = getSelectedProfile();
    if (!profile) return;

    const tab = await TabBridge.getActiveWebTab();
    if (!tab) {
      setStatus('No active http/https web page found to capture.', 'error');
      return;
    }

    try {
      const scanned = await TabBridge.scanTabForm(tab.id);
      if (scanned.length === 0) {
        setStatus('No fillable form fields detected on this page.', 'info');
        return;
      }
      const { profile: updated, capturedCount } = ProfileStore.mergeScannedFieldsIntoProfile(
        profile,
        scanned,
        { onlyWithValues: true }
      );
      if (capturedCount === 0) {
        setStatus(
          `Detected ${scanned.length} fields, but none had entered values yet. Open Manager to map empty fields.`,
          'info'
        );
        return;
      }
      const upserted = ProfileStore.upsertProfile(appState, updated);
      appState = await ProfileStore.saveState(upserted.state);
      render();
      setStatus(`Captured ${capturedCount} filled field(s) into "${updated.name}".`, 'success');
    } catch (err) {
      setStatus(`Capture failed: ${err.message}`, 'error');
    }
  });

  els.editProfileBtn.addEventListener('click', async () => {
    const profile = getSelectedProfile();
    await openManagerPage(profile ? `profile=${encodeURIComponent(profile.id)}` : '');
  });

  els.openManagerBtn.addEventListener('click', async () => {
    const profile = getSelectedProfile();
    await openManagerPage(profile ? `profile=${encodeURIComponent(profile.id)}` : '');
  });

  els.openSidePanelBtn.addEventListener('click', async () => {
    try {
      if (chrome.sidePanel && typeof chrome.sidePanel.open === 'function') {
        const win = await chrome.windows.getCurrent();
        await chrome.sidePanel.open({ windowId: win.id });
        window.close();
      } else {
        await openManagerPage('');
      }
    } catch (err) {
      await openManagerPage('');
    }
  });

  els.exportSelectedBtn.addEventListener('click', () => {
    const profile = getSelectedProfile();
    if (!profile) return;
    const exported = ProfileStore.exportProfilesToJson(appState, profile.id);
    triggerDownload(exported.filename, exported.jsonText);
    setStatus(`Exported "${profile.name}" to ${exported.filename}.`, 'success');
  });

  els.exportAllBtn.addEventListener('click', () => {
    const exported = ProfileStore.exportProfilesToJson(appState);
    triggerDownload(exported.filename, exported.jsonText);
    setStatus(`Exported ${appState.profiles.length} profile(s) to ${exported.filename}.`, 'success');
  });

  els.importFileTabBtn.addEventListener('click', async () => {
    await openManagerPage('tab=import');
  });

  els.togglePasteImportBtn.addEventListener('click', () => {
    els.pasteImportBox.classList.toggle('hidden');
  });

  els.cancelPasteImportBtn.addEventListener('click', () => {
    els.pasteImportBox.classList.add('hidden');
  });

  els.applyPasteImportBtn.addEventListener('click', async () => {
    const parsed = ProfileStore.parseImportJson(els.pasteImportText.value);
    if (!parsed.ok) {
      setStatus(parsed.error, 'error');
      return;
    }
    const mode = els.pasteImportMode.value;
    const applied = ProfileStore.applyImportedProfiles(appState, parsed.profiles, mode);
    appState = await ProfileStore.saveState(applied.state);
    els.pasteImportText.value = '';
    els.pasteImportBox.classList.add('hidden');
    render();
    setStatus(
      `Imported ${parsed.profiles.length} profile(s) (${applied.addedCount} added, ${applied.updatedCount} updated).`,
      'success'
    );
  });

  init().catch((err) => setStatus(`Initialization error: ${err.message}`, 'error'));
})();
