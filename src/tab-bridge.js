(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TabBridge = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function isWebTab(tab) {
    return Boolean(tab && tab.id && /^https?:\/\//i.test(tab.url || ''));
  }

  async function listWebTabs() {
    const tabs = await chrome.tabs.query({ currentWindow: true });
    return (tabs || []).filter(isWebTab).sort((a, b) => {
      if (a.active !== b.active) return a.active ? -1 : 1;
      return (b.lastAccessed || 0) - (a.lastAccessed || 0);
    });
  }

  async function getActiveWebTab() {
    const activeTabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (activeTabs && activeTabs[0] && isWebTab(activeTabs[0])) {
      return activeTabs[0];
    }
    const webTabs = await listWebTabs();
    return webTabs[0] || null;
  }

  async function ensureEngineInjected(tabId) {
    await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      files: ['src/standard-fields.js', 'src/form-engine.js']
    });
  }

  async function fillTabWithProfile(tabId, profile) {
    await ensureEngineInjected(tabId);
    const results = await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      func: async (prof) => {
        if (!window.FormFillerEngine) return { filledCount: 0, totalControls: 0, details: [] };
        return window.FormFillerEngine.fillForm(prof);
      },
      args: [profile]
    });

    let filledCount = 0;
    let totalControls = 0;
    const details = [];
    for (const frameResult of results || []) {
      const r = frameResult && frameResult.result;
      if (!r) continue;
      filledCount += r.filledCount || 0;
      totalControls += r.totalControls || 0;
      if (Array.isArray(r.details)) details.push(...r.details);
    }

    return { filledCount, totalControls, details };
  }

  async function scanTabForm(tabId) {
    await ensureEngineInjected(tabId);
    const results = await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      func: () => {
        if (!window.FormFillerEngine) return [];
        return window.FormFillerEngine.scanForm();
      }
    });

    const fields = [];
    for (const frameResult of results || []) {
      if (Array.isArray(frameResult && frameResult.result)) {
        fields.push(...frameResult.result);
      }
    }
    return fields;
  }

  return {
    isWebTab,
    listWebTabs,
    getActiveWebTab,
    fillTabWithProfile,
    scanTabForm
  };
});
