/* global chrome, ProfileStore, StandardFieldsCatalog */
importScripts('src/standard-fields.js', 'src/profile-store.js');

chrome.runtime.onInstalled.addListener(async () => {
  try {
    await ProfileStore.loadState();
  } catch (err) {
    console.warn('FormFiller init warning:', err);
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'fill-active-profile') return;
  try {
    const state = await ProfileStore.loadState();
    const activeProfile = state.profiles.find((p) => p.id === state.activeProfileId) || state.profiles[0];
    if (!activeProfile) return;

    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const tab = tabs && tabs[0];
    if (!tab || !tab.id || !/^https?:\/\//i.test(tab.url || '')) return;

    await chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      files: ['src/standard-fields.js', 'src/form-engine.js']
    });

    await chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      func: (profile) => {
        if (window.FormFillerEngine) {
          return window.FormFillerEngine.fillForm(profile);
        }
        return null;
      },
      args: [activeProfile]
    });
  } catch (err) {
    console.warn('Quick fill command failed:', err);
  }
});
