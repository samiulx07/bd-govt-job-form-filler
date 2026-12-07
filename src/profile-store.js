(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./standard-fields.js'));
  } else {
    root.ProfileStore = factory(root.StandardFieldsCatalog);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (StandardFields) {
  'use strict';

  const STORAGE_KEY = 'multiProfileFormFiller_v1';
  const SCHEMA_VERSION = 1;

  function generateId(prefix) {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
    }
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function cloneDeep(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function sanitizeFilenamePart(text) {
    return String(text || 'profile')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'profile';
  }

  function normalizeCustomField(raw) {
    const field = raw && typeof raw === 'object' ? raw : {};
    const options = Array.isArray(field.options)
      ? field.options
          .filter((opt) => opt && (opt.value !== undefined || opt.text !== undefined))
          .map((opt) => ({
            value: opt.value !== undefined ? String(opt.value) : String(opt.text || ''),
            text: opt.text !== undefined ? String(opt.text) : String(opt.value || '')
          }))
      : [];

    let value = field.value;
    if (typeof value !== 'boolean') {
      value = value !== undefined && value !== null ? String(value) : '';
    }

    return {
      id: field.id ? String(field.id) : generateId('cf'),
      label: field.label ? String(field.label).trim() : '',
      matchName: field.matchName ? String(field.matchName).trim() : '',
      matchId: field.matchId ? String(field.matchId).trim() : '',
      selector: field.selector ? String(field.selector).trim() : '',
      type: field.type ? String(field.type).trim().toLowerCase() : 'text',
      value,
      options,
      enabled: field.enabled !== false
    };
  }

  function normalizeProfile(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const now = new Date().toISOString();
    const defaults = StandardFields.createDefaultStandardFields();
    const incomingStd =
      (src.standardFields && typeof src.standardFields === 'object' && src.standardFields) ||
      (src.fields && typeof src.fields === 'object' && src.fields) ||
      {};

    const standardFields = Object.assign({}, defaults);
    for (const def of StandardFields.FIELDS) {
      if (Object.prototype.hasOwnProperty.call(incomingStd, def.key)) {
        const val = incomingStd[def.key];
        if (def.type === 'checkbox') {
          standardFields[def.key] = Boolean(
            val === true || val === 'true' || val === '1' || val === 1 || val === 'yes' || val === 'on'
          );
        } else {
          standardFields[def.key] = val !== undefined && val !== null ? String(val) : '';
        }
      }
    }

    const customFields = Array.isArray(src.customFields)
      ? src.customFields.map(normalizeCustomField)
      : [];

    // Also capture any unknown keys from simplified `{ fields: {...} }` imports into customFields
    if (src.fields && typeof src.fields === 'object' && !src.standardFields) {
      for (const [k, v] of Object.entries(src.fields)) {
        if (!Object.prototype.hasOwnProperty.call(StandardFields.FIELD_MAP, k)) {
          customFields.push(
            normalizeCustomField({
              label: k,
              matchName: k,
              matchId: k,
              value: v
            })
          );
        }
      }
    }

    return {
      id: src.id ? String(src.id) : generateId('prof'),
      name: String(src.name || 'Unnamed Profile').trim() || 'Unnamed Profile',
      notes: src.notes ? String(src.notes) : '',
      createdAt: src.createdAt ? String(src.createdAt) : now,
      updatedAt: src.updatedAt ? String(src.updatedAt) : now,
      standardFields,
      customFields
    };
  }

  function createProfile(name, overrides) {
    const base = Object.assign({}, overrides || {}, { name: String(name || 'user-1').trim() || 'user-1' });
    return normalizeProfile(base);
  }

  function getBrowserStorageAdapter() {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      return {
        async get(key) {
          return new Promise((resolve, reject) => {
            chrome.storage.local.get([key], (result) => {
              if (chrome.runtime && chrome.runtime.lastError) {
                reject(new Error(chrome.runtime.lastError.message));
              } else {
                resolve(result ? result[key] : undefined);
              }
            });
          });
        },
        async set(key, value) {
          return new Promise((resolve, reject) => {
            chrome.storage.local.set({ [key]: value }, () => {
              if (chrome.runtime && chrome.runtime.lastError) {
                reject(new Error(chrome.runtime.lastError.message));
              } else {
                resolve();
              }
            });
          });
        }
      };
    }
    throw new Error('No storage adapter available');
  }

  function createMemoryStorageAdapter(initialValue) {
    const store = {};
    if (initialValue !== undefined) {
      store[STORAGE_KEY] = cloneDeep(initialValue);
    }
    return {
      async get(key) {
        return store[key] !== undefined ? cloneDeep(store[key]) : undefined;
      },
      async set(key, value) {
        store[key] = cloneDeep(value);
      }
    };
  }

  function normalizeState(raw) {
    if (!raw || !raw.initialized) {
      const starter = createProfile('user-1');
      return {
        schemaVersion: SCHEMA_VERSION,
        initialized: true,
        activeProfileId: starter.id,
        profiles: [starter]
      };
    }

    const profiles = Array.isArray(raw.profiles) ? raw.profiles.map(normalizeProfile) : [];
    let activeProfileId = raw.activeProfileId ? String(raw.activeProfileId) : null;
    if (!profiles.some((p) => p.id === activeProfileId)) {
      activeProfileId = profiles.length > 0 ? profiles[0].id : null;
    }

    return {
      schemaVersion: SCHEMA_VERSION,
      initialized: true,
      activeProfileId,
      profiles
    };
  }

  async function loadState(adapter) {
    const store = adapter || getBrowserStorageAdapter();
    const raw = await store.get(STORAGE_KEY);
    const state = normalizeState(raw);
    if (!raw || !raw.initialized) {
      await store.set(STORAGE_KEY, state);
    }
    return state;
  }

  async function saveState(state, adapter) {
    const store = adapter || getBrowserStorageAdapter();
    const normalized = normalizeState(Object.assign({}, state, { initialized: true }));
    await store.set(STORAGE_KEY, normalized);
    return normalized;
  }

  function findUniqueName(profiles, desiredName, excludeId) {
    const base = String(desiredName || 'profile').trim() || 'profile';
    const existing = new Set(
      profiles
        .filter((p) => p.id !== excludeId)
        .map((p) => p.name.trim().toLowerCase())
    );
    if (!existing.has(base.toLowerCase())) {
      return base;
    }
    let counter = 2;
    while (existing.has(`${base} (${counter})`.toLowerCase())) {
      counter += 1;
    }
    return `${base} (${counter})`;
  }

  function addProfile(state, name, overrides) {
    const cleanName = String(name || '').trim();
    if (!cleanName) {
      throw new Error('Profile name cannot be empty.');
    }
    const duplicate = state.profiles.some((p) => p.name.trim().toLowerCase() === cleanName.toLowerCase());
    if (duplicate) {
      throw new Error(`A profile named "${cleanName}" already exists.`);
    }
    const profile = createProfile(cleanName, overrides);
    const next = cloneDeep(state);
    next.profiles.push(profile);
    next.activeProfileId = profile.id;
    return { state: next, profile };
  }

  function upsertProfile(state, profileInput) {
    const next = cloneDeep(state);
    const normalized = normalizeProfile(profileInput);
    normalized.updatedAt = new Date().toISOString();

    const idx = next.profiles.findIndex((p) => p.id === normalized.id);
    if (idx >= 0) {
      const nameTaken = next.profiles.some(
        (p, i) => i !== idx && p.name.trim().toLowerCase() === normalized.name.trim().toLowerCase()
      );
      if (nameTaken) {
        throw new Error(`A profile named "${normalized.name}" already exists.`);
      }
      next.profiles[idx] = normalized;
    } else {
      normalized.name = findUniqueName(next.profiles, normalized.name);
      next.profiles.push(normalized);
    }

    if (!next.activeProfileId || !next.profiles.some((p) => p.id === next.activeProfileId)) {
      next.activeProfileId = normalized.id;
    }
    return { state: next, profile: normalized };
  }

  function renameProfile(state, profileId, newName) {
    const cleanName = String(newName || '').trim();
    if (!cleanName) {
      throw new Error('Profile name cannot be empty.');
    }
    const next = cloneDeep(state);
    const target = next.profiles.find((p) => p.id === profileId);
    if (!target) {
      throw new Error('Profile not found.');
    }
    const conflict = next.profiles.some(
      (p) => p.id !== profileId && p.name.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (conflict) {
      throw new Error(`A profile named "${cleanName}" already exists.`);
    }
    target.name = cleanName;
    target.updatedAt = new Date().toISOString();
    return { state: next, profile: target };
  }

  function duplicateProfile(state, profileId, customName) {
    const source = state.profiles.find((p) => p.id === profileId);
    if (!source) {
      throw new Error('Source profile not found.');
    }
    const copyName = findUniqueName(
      state.profiles,
      customName ? String(customName).trim() : `${source.name}-copy`
    );
    const copy = normalizeProfile(
      Object.assign(cloneDeep(source), {
        id: generateId('prof'),
        name: copyName,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      })
    );
    const next = cloneDeep(state);
    next.profiles.push(copy);
    next.activeProfileId = copy.id;
    return { state: next, profile: copy };
  }

  function deleteProfile(state, profileId) {
    const next = cloneDeep(state);
    const before = next.profiles.length;
    next.profiles = next.profiles.filter((p) => p.id !== profileId);
    if (next.profiles.length === before) {
      throw new Error('Profile not found.');
    }
    if (next.activeProfileId === profileId) {
      next.activeProfileId = next.profiles.length > 0 ? next.profiles[0].id : null;
    }
    return next;
  }

  function exportProfilesToJson(state, profileId) {
    const datePart = new Date().toISOString().slice(0, 10);
    let profilesToExport = state.profiles;
    let filename = `form-profiles-${datePart}.json`;

    if (profileId) {
      const found = state.profiles.find((p) => p.id === profileId);
      if (!found) {
        throw new Error('Selected profile not found for export.');
      }
      profilesToExport = [found];
      filename = `form-profile-${sanitizeFilenamePart(found.name)}-${datePart}.json`;
    }

    const payload = {
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      activeProfileId: profileId || state.activeProfileId || null,
      profiles: cloneDeep(profilesToExport)
    };

    return {
      filename,
      payload,
      jsonText: JSON.stringify(payload, null, 2)
    };
  }

  function parseImportJson(rawText) {
    if (typeof rawText !== 'string' || !rawText.trim()) {
      return { ok: false, error: 'Import file or JSON text is empty.', profiles: [], warnings: [] };
    }

    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (err) {
      return { ok: false, error: `Invalid JSON: ${err.message}`, profiles: [], warnings: [] };
    }

    let rawList = [];
    if (Array.isArray(parsed)) {
      rawList = parsed;
    } else if (parsed && typeof parsed === 'object' && Array.isArray(parsed.profiles)) {
      rawList = parsed.profiles;
    } else if (
      parsed &&
      typeof parsed === 'object' &&
      (parsed.name || parsed.standardFields || parsed.customFields || parsed.fields)
    ) {
      rawList = [parsed];
    } else {
      return {
        ok: false,
        error: 'Unrecognized JSON format. Expected { "profiles": [...] } or a profile object.',
        profiles: [],
        warnings: []
      };
    }

    if (rawList.length === 0) {
      return { ok: false, error: 'No profiles found in imported JSON.', profiles: [], warnings: [] };
    }

    const warnings = [];
    const normalized = [];
    for (let i = 0; i < rawList.length; i += 1) {
      const item = rawList[i];
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        warnings.push(`Skipped invalid entry at index ${i}.`);
        continue;
      }
      if (!item.name || !String(item.name).trim()) {
        warnings.push(`Profile at index ${i} had no name; assigned "imported-${i + 1}".`);
        item.name = `imported-${i + 1}`;
      }
      normalized.push(normalizeProfile(item));
    }

    if (normalized.length === 0) {
      return { ok: false, error: 'No valid profile objects found in JSON.', profiles: [], warnings };
    }

    return { ok: true, profiles: normalized, warnings };
  }

  function applyImportedProfiles(state, importedProfiles, mode) {
    const importMode = mode || 'merge';
    const next = cloneDeep(state);
    let addedCount = 0;
    let updatedCount = 0;
    let firstImportedId = null;

    if (importMode === 'replace') {
      next.profiles = [];
      for (const imp of importedProfiles) {
        const clean = normalizeProfile(imp);
        clean.name = findUniqueName(next.profiles, clean.name);
        if (!firstImportedId) firstImportedId = clean.id;
        next.profiles.push(clean);
        addedCount += 1;
      }
      next.activeProfileId = firstImportedId || null;
      return { state: next, addedCount, updatedCount };
    }

    if (importMode === 'copy') {
      for (const imp of importedProfiles) {
        const copy = normalizeProfile(Object.assign({}, imp, { id: generateId('prof') }));
        copy.name = findUniqueName(next.profiles, copy.name);
        if (!firstImportedId) firstImportedId = copy.id;
        next.profiles.push(copy);
        addedCount += 1;
      }
      if (firstImportedId) {
        next.activeProfileId = firstImportedId;
      }
      return { state: next, addedCount, updatedCount };
    }

    // Default: 'merge' (update by matching name case-insensitively, else add new)
    for (const imp of importedProfiles) {
      const clean = normalizeProfile(imp);
      const existingIdx = next.profiles.findIndex(
        (p) => p.name.trim().toLowerCase() === clean.name.trim().toLowerCase()
      );
      if (existingIdx >= 0) {
        const existingId = next.profiles[existingIdx].id;
        const createdAt = next.profiles[existingIdx].createdAt;
        clean.id = existingId;
        clean.createdAt = createdAt;
        clean.updatedAt = new Date().toISOString();
        next.profiles[existingIdx] = clean;
        if (!firstImportedId) firstImportedId = existingId;
        updatedCount += 1;
      } else {
        if (next.profiles.some((p) => p.id === clean.id)) {
          clean.id = generateId('prof');
        }
        if (!firstImportedId) firstImportedId = clean.id;
        next.profiles.push(clean);
        addedCount += 1;
      }
    }

    if (firstImportedId && !next.activeProfileId) {
      next.activeProfileId = firstImportedId;
    }

    return { state: next, addedCount, updatedCount };
  }

  const AUTO_DERIVED_STANDARD_KEYS = new Set([
    'sscApplicable',
    'hscApplicable',
    'gradApplicable',
    'mastersApplicable',
    'expApplicable',
    'hasNid',
    'hasBirthReg',
    'hasPassport'
  ]);

  /**
   * Captures scanned page fields (and optionally their current values) into a profile's
   * standardFields and customFields without duplicating standard fields into customFields
   * unless forceCustom is true.
   */
  function mergeScannedFieldsIntoProfile(profile, scannedFields, options) {
    const opts = options || {};
    const onlyWithValues = opts.onlyWithValues !== false;
    const forceCustom = opts.forceCustom === true;
    const next = normalizeProfile(profile);
    let capturedCount = 0;

    for (const sf of scannedFields || []) {
      const isCheckbox = sf.type === 'checkbox';
      const hasValue = isCheckbox
        ? Boolean(sf.value)
        : sf.value !== undefined && sf.value !== null && String(sf.value).trim() !== '';

      const existingIdx = next.customFields.findIndex(
        (cf) =>
          (sf.matchId && cf.matchId === sf.matchId) ||
          (sf.matchName && cf.matchName === sf.matchName) ||
          (sf.selector && cf.selector === sf.selector)
      );

      if (onlyWithValues && !hasValue && existingIdx < 0) {
        continue;
      }

      // Resolve human-readable text for select/radio when updating standardFields
      let readableValue = sf.value;
      if ((sf.type === 'select' || sf.type === 'radio') && Array.isArray(sf.options) && hasValue) {
        const matchedOpt = sf.options.find(
          (o) => String(o.value) === String(sf.value) || String(o.text) === String(sf.value)
        );
        if (matchedOpt && matchedOpt.text) {
          readableValue = matchedOpt.text;
        }
      }

      const isKnownStandard =
        sf.suggestedStandardKey &&
        !sf.suggestedStandardKey.includes(':') &&
        Object.prototype.hasOwnProperty.call(StandardFields.FIELD_MAP, sf.suggestedStandardKey);

      const isAutoDerivedStandard =
        sf.suggestedStandardKey &&
        (AUTO_DERIVED_STANDARD_KEYS.has(sf.suggestedStandardKey) || sf.suggestedStandardKey.startsWith('dateOfBirth:'));

      if (isKnownStandard && hasValue) {
        const def = StandardFields.FIELD_MAP[sf.suggestedStandardKey];
        next.standardFields[sf.suggestedStandardKey] =
          def.type === 'checkbox' ? Boolean(sf.value) : String(readableValue);
        capturedCount += 1;

        // Unless explicitly forced as a custom override, do not duplicate standard fields into customFields
        if (!forceCustom) {
          if (existingIdx >= 0) {
            next.customFields.splice(existingIdx, 1);
          }
          continue;
        }
      } else if (isAutoDerivedStandard && !forceCustom) {
        if (existingIdx >= 0) {
          next.customFields.splice(existingIdx, 1);
        }
        continue;
      }

      const newEntry = normalizeCustomField({
        id: existingIdx >= 0 ? next.customFields[existingIdx].id : generateId('cf'),
        label: sf.label || sf.matchName || sf.matchId || 'Captured Field',
        matchName: sf.matchName || '',
        matchId: sf.matchId || '',
        selector: sf.selector || '',
        type: sf.type || 'text',
        value: isCheckbox ? Boolean(sf.value) : String(sf.value !== undefined && sf.value !== null ? sf.value : ''),
        options: Array.isArray(sf.options) ? sf.options : [],
        enabled: true
      });

      if (existingIdx >= 0) {
        next.customFields[existingIdx] = newEntry;
      } else {
        next.customFields.push(newEntry);
      }
      if (!isKnownStandard || !hasValue) {
        capturedCount += 1;
      }
    }

    next.updatedAt = new Date().toISOString();
    return { profile: next, capturedCount };
  }

  return {
    STORAGE_KEY,
    SCHEMA_VERSION,
    generateId,
    createProfile,
    normalizeProfile,
    normalizeCustomField,
    createMemoryStorageAdapter,
    loadState,
    saveState,
    addProfile,
    upsertProfile,
    renameProfile,
    duplicateProfile,
    deleteProfile,
    exportProfilesToJson,
    parseImportJson,
    applyImportedProfiles,
    mergeScannedFieldsIntoProfile
  };
});
