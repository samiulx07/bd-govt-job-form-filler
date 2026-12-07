'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const vm = require('node:vm');

const StandardFields = require('../src/standard-fields.js');
const ProfileStore = require('../src/profile-store.js');
const FormEngine = require('../src/form-engine.js');

const ROOT_DIR = path.resolve(__dirname, '..');

// -------------------- Minimal DOM Mock for Testing --------------------
class MockElement {
  constructor(tagName, attrs = {}) {
    this.tagName = tagName.toUpperCase();
    this.attributes = {};
    this.children = [];
    this.parentElement = null;
    this.parentNode = null;
    this.ownerDocument = null;
    this.style = {};
    this.listeners = {};
    this.options = [];
    this._textContent = '';
    this._value = '';
    this.checked = false;
    this.disabled = false;
    this.readOnly = false;
    this.hidden = false;
    this.dataset = {};
    this._classes = new Set();
    this.classList = {
      add: (...cls) => cls.forEach((c) => this._classes.add(c)),
      remove: (...cls) => cls.forEach((c) => this._classes.delete(c)),
      toggle: (c, force) => {
        if (force === true) {
          this._classes.add(c);
          return true;
        }
        if (force === false) {
          this._classes.delete(c);
          return false;
        }
        if (this._classes.has(c)) {
          this._classes.delete(c);
          return false;
        }
        this._classes.add(c);
        return true;
      },
      contains: (c) => this._classes.has(c)
    };

    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'textContent') {
        this._textContent = String(v);
      } else if (k === 'value') {
        this._value = String(v);
      } else if (k === 'checked' || k === 'disabled' || k === 'readOnly' || k === 'hidden') {
        this[k] = Boolean(v);
      } else if (k === 'style') {
        this.style = Object.assign({}, v);
      } else {
        this.attributes[k] = String(v);
      }
    }
  }

  get id() {
    return this.attributes.id || '';
  }
  set id(v) {
    this.attributes.id = String(v);
  }
  get name() {
    return this.attributes.name || '';
  }
  set name(v) {
    this.attributes.name = String(v);
  }
  get type() {
    if (this.tagName === 'SELECT') return 'select-one';
    if (this.tagName === 'TEXTAREA') return 'textarea';
    return (this.attributes.type || 'text').toLowerCase();
  }
  set type(v) {
    this.attributes.type = String(v);
  }
  get placeholder() {
    return this.attributes.placeholder || '';
  }
  set placeholder(v) {
    this.attributes.placeholder = String(v);
  }
  get title() {
    return this.attributes.title || '';
  }
  set title(v) {
    this.attributes.title = String(v);
  }
  get htmlFor() {
    return this.attributes.for || '';
  }
  set htmlFor(v) {
    this.attributes.for = String(v);
  }
  get className() {
    return Array.from(this._classes).join(' ');
  }
  set className(v) {
    this._classes = new Set(String(v || '').split(/\s+/).filter(Boolean));
  }
  get value() {
    return this._value;
  }
  set value(v) {
    this._value = String(v);
  }
  get textContent() {
    if (this.children.length === 0) return this._textContent;
    return [this._textContent, ...this.children.map((c) => c.textContent)].filter(Boolean).join(' ');
  }
  set textContent(v) {
    this._textContent = String(v);
  }
  get previousElementSibling() {
    if (!this.parentElement) return null;
    const idx = this.parentElement.children.indexOf(this);
    return idx > 0 ? this.parentElement.children[idx - 1] : null;
  }

  getAttribute(k) {
    return Object.prototype.hasOwnProperty.call(this.attributes, k) ? this.attributes[k] : null;
  }

  appendChild(child) {
    child.parentElement = this;
    child.parentNode = this;
    child.ownerDocument = this.ownerDocument;
    this.children.push(child);
    if (this.tagName === 'SELECT' && child.tagName === 'OPTION') {
      this.options.push(child);
    }
    return child;
  }

  removeChild(child) {
    const idx = this.children.indexOf(child);
    if (idx >= 0) this.children.splice(idx, 1);
  }

  addEventListener(type, fn) {
    if (!this.listeners[type]) this.listeners[type] = [];
    this.listeners[type].push(fn);
  }

  dispatchEvent(evt) {
    const list = this.listeners[evt.type] || [];
    for (const fn of list) {
      fn.call(this, evt);
    }
    return true;
  }

  click() {
    if (this.type === 'checkbox') {
      this.checked = !this.checked;
    } else if (this.type === 'radio') {
      this.checked = true;
    }
    this.dispatchEvent({ type: 'click', target: this });
  }

  cloneNode(deep) {
    const clone = new MockElement(this.tagName, Object.assign({}, this.attributes));
    clone._textContent = this._textContent;
    clone._value = this._value;
    if (deep) {
      for (const child of this.children) {
        clone.appendChild(child.cloneNode(true));
      }
    }
    return clone;
  }

  closest(selectorList) {
    const tags = selectorList
      .split(',')
      .map((s) => s.trim().toUpperCase());
    let cur = this.parentElement;
    while (cur) {
      if (tags.includes(cur.tagName)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  matches(sel) {
    if (sel.startsWith('#')) {
      return this.id === sel.slice(1).replace(/\\/g, '');
    }
    return false;
  }

  querySelectorAll(selector) {
    const parts = selector.split(',').map((s) => s.trim().toLowerCase());
    const results = [];
    const walk = (node) => {
      for (const child of node.children) {
        const tag = child.tagName.toLowerCase();
        const matches = parts.some((p) => {
          if (p === 'label[for]') return tag === 'label' && child.getAttribute('for') !== null;
          if (p === 'legend') return tag === 'legend';
          if (p.startsWith(':scope > ')) return false;
          return tag === p;
        });
        if (matches) results.push(child);
        walk(child);
      }
    };
    walk(this);
    return results;
  }

  querySelector(selector) {
    if (selector.startsWith(':scope > ')) {
      const target = selector.replace(':scope > ', '').trim().toLowerCase();
      return (
        this.children.find((c) => {
          if (target.startsWith('.')) return (c.getAttribute('class') || '').split(/\s+/).includes(target.slice(1));
          return c.tagName.toLowerCase() === target;
        }) || null
      );
    }
    return this.querySelectorAll(selector)[0] || null;
  }
}

class MockDocument {
  constructor() {
    this.body = new MockElement('body');
    this.body.ownerDocument = this;
  }
  createElement(tag, attrs = {}) {
    const el = new MockElement(tag, attrs);
    el.ownerDocument = this;
    return el;
  }
  querySelectorAll(selector) {
    return this.body.querySelectorAll(selector);
  }
  getElementById(id) {
    const walk = (node) => {
      for (const c of node.children) {
        if (c.id === id) return c;
        const found = walk(c);
        if (found) return found;
      }
      return null;
    };
    return walk(this.body);
  }
}

function addSelectOptions(selectEl, doc, items) {
  for (const item of items) {
    const opt = doc.createElement('option', {
      value: item.value !== undefined ? item.value : item.text,
      textContent: item.text
    });
    selectEl.appendChild(opt);
  }
}

function addFieldset(doc, legendText) {
  const fsEl = doc.createElement('fieldset');
  const legend = doc.createElement('legend', { textContent: legendText });
  fsEl.appendChild(legend);
  doc.body.appendChild(fsEl);
  return fsEl;
}

function addLabeledControl(doc, parent, labelText, tag, attrs = {}, options = null) {
  const wrap = doc.createElement('div');
  const id = attrs.id || attrs.name || `id_${Math.random().toString(36).slice(2, 7)}`;
  const lbl = doc.createElement('label', { for: id, textContent: labelText });
  const ctrl = doc.createElement(tag, Object.assign({}, attrs, { id }));
  if (options && tag === 'select') {
    addSelectOptions(ctrl, doc, options);
  }
  wrap.appendChild(lbl);
  wrap.appendChild(ctrl);
  parent.appendChild(wrap);
  return ctrl;
}

// -------------------- Tests --------------------

test('manifest.json, referenced files, PNG icons, and JS syntax are valid', () => {
  const manifestPath = path.join(ROOT_DIR, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  assert.equal(manifest.manifest_version, 3);
  assert.ok(fs.existsSync(path.join(ROOT_DIR, manifest.action.default_popup)));
  assert.ok(fs.existsSync(path.join(ROOT_DIR, manifest.background.service_worker)));
  assert.ok(fs.existsSync(path.join(ROOT_DIR, 'manager.html')));
  assert.ok(fs.existsSync(path.join(ROOT_DIR, 'manager.js')));
  assert.ok(fs.existsSync(path.join(ROOT_DIR, 'styles.css')));

  for (const iconRel of Object.values(manifest.icons)) {
    const iconBuf = fs.readFileSync(path.join(ROOT_DIR, iconRel));
    assert.deepEqual(iconBuf.subarray(0, 8), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  }

  const jsFiles = [
    'background.js',
    'popup.js',
    'manager.js',
    'src/standard-fields.js',
    'src/profile-store.js',
    'src/form-engine.js',
    'src/tab-bridge.js'
  ];
  for (const rel of jsFiles) {
    execFileSync(process.execPath, ['--check', path.join(ROOT_DIR, rel)]);
  }

  // Verify every getElementById(...) in popup.js and manager.js exists in its HTML file
  for (const [htmlFile, jsFile] of [
    ['popup.html', 'popup.js'],
    ['manager.html', 'manager.js']
  ]) {
    const html = fs.readFileSync(path.join(ROOT_DIR, htmlFile), 'utf8');
    const js = fs.readFileSync(path.join(ROOT_DIR, jsFile), 'utf8');
    const matches = js.matchAll(/document\.getElementById\(['"]([^'"]+)['"]\)/g);
    for (const m of matches) {
      assert.ok(html.includes(`id="${m[1]}"`), `${htmlFile} is missing id="${m[1]}" used in ${jsFile}`);
    }
  }
});

test('ProfileStore supports creating user-1/user-2, renaming, duplicating, deleting, and persistence', async () => {
  const adapter = ProfileStore.createMemoryStorageAdapter();
  let state = await ProfileStore.loadState(adapter);

  assert.equal(state.profiles.length, 1);
  assert.equal(state.profiles[0].name, 'user-1');

  const added = ProfileStore.addProfile(state, 'user-2');
  state = await ProfileStore.saveState(added.state, adapter);
  assert.equal(state.profiles.length, 2);
  assert.equal(state.activeProfileId, added.profile.id);

  assert.throws(() => ProfileStore.addProfile(state, 'USER-2'), /already exists/i);

  const renamed = ProfileStore.renameProfile(state, added.profile.id, 'rafi-work');
  state = await ProfileStore.saveState(renamed.state, adapter);
  assert.equal(state.profiles[1].name, 'rafi-work');

  const dup = ProfileStore.duplicateProfile(state, state.profiles[0].id);
  state = await ProfileStore.saveState(dup.state, adapter);
  assert.equal(state.profiles.length, 3);
  assert.equal(state.profiles[2].name, 'user-1-copy');

  // Deleting all profiles persists initialized state without resurrecting user-1
  state = ProfileStore.deleteProfile(state, state.profiles[0].id);
  state = ProfileStore.deleteProfile(state, state.profiles[0].id);
  state = ProfileStore.deleteProfile(state, state.profiles[0].id);
  await ProfileStore.saveState(state, adapter);

  const reloaded = await ProfileStore.loadState(adapter);
  assert.equal(reloaded.profiles.length, 0);
  assert.equal(reloaded.activeProfileId, null);
});

test('ProfileStore export and import handles canonical JSON, merge, copy, replace, and errors', async () => {
  const adapter = ProfileStore.createMemoryStorageAdapter();
  let state = await ProfileStore.loadState(adapter);
  state.profiles[0].standardFields.fullName = 'Old Name';
  state.profiles[0].standardFields.mobile = '01700000000';
  const u2 = ProfileStore.addProfile(state, 'user-2');
  state = u2.state;
  state.profiles[1].standardFields.fullName = 'Second User';

  const exportedAll = ProfileStore.exportProfilesToJson(state);
  const parsed = ProfileStore.parseImportJson(exportedAll.jsonText);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.profiles.length, 2);

  // Merge mode updates matching user-1 and adds user-3
  const importPayload = JSON.stringify([
    { name: 'user-1', fields: { fullName: 'Updated Rafi', nidNumber: '1234567890', extra_key: 'Val1' } },
    { name: 'user-3', standardFields: { fullName: 'Third Applicant' } }
  ]);
  const parsedCustom = ProfileStore.parseImportJson(importPayload);
  assert.equal(parsedCustom.ok, true);

  const merged = ProfileStore.applyImportedProfiles(state, parsedCustom.profiles, 'merge');
  assert.equal(merged.updatedCount, 1);
  assert.equal(merged.addedCount, 1);
  assert.equal(merged.state.profiles.find((p) => p.name === 'user-1').standardFields.fullName, 'Updated Rafi');
  assert.equal(merged.state.profiles.find((p) => p.name === 'user-1').customFields[0].value, 'Val1');

  // Copy mode preserves existing user-1 and renames imported collision
  const copied = ProfileStore.applyImportedProfiles(state, parsedCustom.profiles, 'copy');
  assert.equal(copied.state.profiles.some((p) => p.name === 'user-1 (2)'), true);

  // Replace mode replaces completely
  const replaced = ProfileStore.applyImportedProfiles(state, parsedCustom.profiles, 'replace');
  assert.equal(replaced.state.profiles.length, 2);

  // Invalid JSON fails gracefully
  const bad = ProfileStore.parseImportJson('{ invalid json');
  assert.equal(bad.ok, false);
  assert.match(bad.error, /Invalid JSON/i);
});

test('FormEngine fills Teletalk-style form with cascading selects, conditional sections, and skips CAPTCHA/agree', async () => {
  const doc = new MockDocument();
  const basicFs = addFieldset(doc, 'Basic Information');
  const nameEl = addLabeledControl(doc, basicFs, "Applicant's Name", 'input', { id: 'name', name: 'name' });
  const fatherEl = addLabeledControl(doc, basicFs, "Father's Name", 'input', { id: 'father', name: 'father' });
  const dobEl = addLabeledControl(doc, basicFs, 'Date of Birth', 'input', { id: 'dob', name: 'dob', type: 'date' });
  const religionEl = addLabeledControl(doc, basicFs, 'Religion', 'select', { id: 'religion', name: 'religion' }, [
    { value: '', text: 'Select' },
    { value: '1', text: 'Islam' },
    { value: '2', text: 'Hinduism' }
  ]);
  const nidSelect = addLabeledControl(doc, basicFs, 'National ID', 'select', { id: 'nid', name: 'nid' }, [
    { value: '', text: 'Select' },
    { value: '1', text: 'Yes' },
    { value: '0', text: 'No' }
  ]);
  const nidNoEl = addLabeledControl(doc, basicFs, '[National ID Number]', 'input', {
    id: 'nid_no',
    name: 'nid_no',
    style: { display: 'none' }
  });
  nidSelect.addEventListener('change', () => {
    nidNoEl.style.display = nidSelect.value === '1' ? 'block' : 'none';
  });

  const mobileEl = addLabeledControl(doc, basicFs, 'Mobile Number', 'input', { id: 'mobile', name: 'mobile', type: 'tel' });
  const confirmMobileEl = addLabeledControl(doc, basicFs, 'Confirm Mobile Number', 'input', {
    id: 'confirm_mobile',
    name: 'confirm_mobile',
    type: 'tel'
  });
  const quotaEl = addLabeledControl(doc, basicFs, 'Quota', 'select', { id: 'quota', name: 'quota' }, [
    { value: '', text: 'Select' },
    { value: '1', text: 'Child of Freedom Fighter' },
    { value: '8', text: 'Not Applicable' }
  ]);

  const presentFs = addFieldset(doc, 'Present Address');
  const presentDistEl = addLabeledControl(doc, presentFs, 'District', 'select', { id: 'present_district', name: 'present_district' }, [
    { value: '', text: 'Select' },
    { value: '14', text: 'Dhaka' }
  ]);
  const presentUpzEl = addLabeledControl(doc, presentFs, 'Upazila/P.S.', 'select', { id: 'present_upazila', name: 'present_upazila' }, [
    { value: '', text: 'Select' }
  ]);
  presentDistEl.addEventListener('change', () => {
    if (presentDistEl.value === '14') {
      addSelectOptions(presentUpzEl, doc, [
        { value: '1401', text: 'Mirpur' },
        { value: '1402', text: 'Dhanmondi' }
      ]);
    }
  });

  const permFs = addFieldset(doc, 'Permanent Address');
  const sameAsPresentEl = addLabeledControl(doc, permFs, 'Same as Present Address', 'input', {
    id: 'same_as_present',
    name: 'same_as_present',
    type: 'checkbox'
  });

  // Track whether present_upazila was already filled when same_as_present was clicked
  let upazilaAtSameClick = '';
  sameAsPresentEl.addEventListener('click', () => {
    upazilaAtSameClick = presentUpzEl.value;
  });

  const sscFs = addFieldset(doc, 'SSC/Equivalent Level');
  const sscBoardEl = addLabeledControl(doc, sscFs, 'Board', 'select', { id: 'ssc_board', name: 'ssc_board' }, [
    { value: '', text: 'Select' },
    { value: '14', text: 'Dhaka' }
  ]);
  const sscBoardOtherEl = addLabeledControl(doc, sscFs, '', 'input', {
    id: 'ssc_board_other',
    name: 'ssc_board_other'
  });

  const masFs = addFieldset(doc, 'Masters/Equivalent Level');
  const masApplicableEl = addLabeledControl(doc, masFs, 'If Applicable', 'input', {
    id: 'if_applicable_mas',
    name: 'if_applicable_mas',
    type: 'checkbox'
  });
  const masExamEl = addLabeledControl(
    doc,
    masFs,
    'Examination',
    'select',
    { id: 'mas_exam', name: 'mas_exam', disabled: true },
    [
      { value: '', text: 'Select' },
      { value: '3', text: 'M.Sc' }
    ]
  );
  masApplicableEl.addEventListener('click', () => {
    masExamEl.disabled = !masApplicableEl.checked;
  });

  const expFs = addFieldset(doc, 'Job Experiences');
  const expApplicableEl = addLabeledControl(doc, expFs, 'If Applicable', 'input', {
    id: 'if_applicable_exp',
    name: 'if_applicable_exp',
    type: 'checkbox'
  });
  const empTypeEl = addLabeledControl(
    doc,
    expFs,
    'Employed on',
    'select',
    { id: 'employment_type', name: 'job[0][employment_type]', disabled: true },
    [
      { value: '', text: 'Select' },
      { value: '8', text: 'Private Organization' }
    ]
  );
  const designationEl = addLabeledControl(doc, expFs, 'Designation/Post', 'input', {
    id: 'designation',
    name: 'job[0][designation]',
    disabled: true
  });
  const jobStartEl = addLabeledControl(doc, expFs, 'Length of Service', 'input', {
    id: 'job_start_date',
    name: 'job[0][job_start_date]',
    type: 'date',
    disabled: true
  });
  const jobEndEl = addLabeledControl(doc, expFs, 'to', 'input', {
    id: 'job_end_date',
    name: 'job[0][job_end_date]',
    type: 'date',
    disabled: true
  });
  const currentlyWorkingEl = addLabeledControl(doc, expFs, 'CurrentlyWorking', 'input', {
    id: 'currently_working',
    name: 'job[0][currently_working]',
    type: 'checkbox',
    disabled: true
  });
  const orgEl = addLabeledControl(doc, expFs, 'Organization', 'input', {
    id: 'organization',
    name: 'job[0][organization]',
    disabled: true
  });
  const officeAddrEl = addLabeledControl(doc, expFs, 'Address', 'input', {
    id: 'office_address',
    name: 'job[0][office_address]',
    disabled: true
  });
  const jobDescEl = addLabeledControl(doc, expFs, 'Job Description', 'textarea', {
    id: 'job_description',
    name: 'job[0][job_description]',
    disabled: true
  });
  expApplicableEl.addEventListener('click', () => {
    const enabled = expApplicableEl.checked;
    for (const c of [empTypeEl, designationEl, jobStartEl, jobEndEl, currentlyWorkingEl, orgEl, officeAddrEl, jobDescEl]) {
      c.disabled = !enabled;
    }
  });

  const otherExpFs = addFieldset(doc, 'Other Qualifications/Experiences');
  const compSkillEl = addLabeledControl(
    doc,
    otherExpFs,
    '1) Do you have computer operating skills?',
    'select',
    { id: 'other_exp[0][value]', name: 'other_exp[0][value]' },
    [
      { value: '', text: 'Select' },
      { value: 'Yes', text: 'Yes' },
      { value: 'No', text: 'No' }
    ]
  );

  const captchaFs = addFieldset(doc, 'Verification Code');
  const captchaEl = addLabeledControl(doc, captchaFs, 'Enter the Verification Code:', 'input', {
    id: 'captcha',
    name: 'captcha'
  });
  const agreeEl = addLabeledControl(
    doc,
    captchaFs,
    'I declare that the information provided above are correct, true and complete.',
    'input',
    { id: 'agree', name: 'agree', type: 'checkbox' }
  );

  const profile = ProfileStore.createProfile('user-1', {
    standardFields: {
      fullName: 'Md. Rafiqul Islam',
      fatherName: 'Md. Abdul Karim',
      dateOfBirth: '15/05/1998',
      religion: 'Islam',
      nidNumber: '1998123456789',
      mobile: '01711223344',
      quota: 'Non Quota',
      presentDistrict: 'Dhaka',
      presentUpazila: 'Mirpur',
      sameAsPresent: true,
      sscBoard: 'Dhaka',
      mastersExam: 'M.Sc',
      jobEmploymentType: 'Private Organization',
      jobOrganization: 'Acme Software Ltd',
      jobDesignation: 'Software Engineer',
      jobAddress: 'Banani, Dhaka',
      jobStartDate: '01/03/2022',
      jobEndDate: '31/12/2025',
      jobCurrentlyWorking: true,
      jobDescription: 'Built and maintained web services.',
      computerSkill: 'Yes'
    }
  });

  const result = await FormEngine.fillForm(profile, { document: doc, passDelayMs: 5, maxPasses: 4 });

  // Verify duration and GPA synonym matching
  const durationMatch = FormEngine.findBestOptionMatch(
    [{ value: '03', text: '03 Years' }, { value: '04', text: '04 Years' }],
    '4 Years'
  );
  assert.equal(durationMatch && durationMatch.value, '04');

  const gpaMatch = FormEngine.findBestOptionMatch(
    [{ value: '1', text: '1st Division' }, { value: '5', text: 'GPA(out of 5)' }],
    'GPA 5'
  );
  assert.equal(gpaMatch && gpaMatch.value, '5');

  assert.ok(result.filledCount >= 11);
  assert.equal(nameEl.value, 'Md. Rafiqul Islam');
  assert.equal(fatherEl.value, 'Md. Abdul Karim');
  assert.equal(dobEl.value, '1998-05-15');
  assert.equal(religionEl.value, '1');
  assert.equal(nidSelect.value, '1');
  assert.equal(nidNoEl.value, '1998123456789');
  assert.equal(mobileEl.value, '01711223344');
  assert.equal(confirmMobileEl.value, '01711223344');
  assert.equal(quotaEl.value, '8');
  assert.equal(presentDistEl.value, '14');
  assert.equal(presentUpzEl.value, '1401');
  assert.equal(sameAsPresentEl.checked, true);
  assert.equal(upazilaAtSameClick, '1401'); // Ensures same_as_present waited for present_upazila!
  assert.equal(sscBoardEl.value, '14');
  assert.equal(sscBoardOtherEl.value, ''); // Must NOT pollute *_other input
  assert.equal(masApplicableEl.checked, true);
  assert.equal(masExamEl.value, '3');

  // Job Experiences & Other Qualifications
  assert.equal(expApplicableEl.checked, true);
  assert.equal(empTypeEl.value, '8');
  assert.equal(orgEl.value, 'Acme Software Ltd');
  assert.equal(designationEl.value, 'Software Engineer');
  assert.equal(officeAddrEl.value, 'Banani, Dhaka');
  assert.equal(jobStartEl.value, '2022-03-01');
  assert.equal(currentlyWorkingEl.checked, true);
  assert.equal(jobEndEl.value, ''); // Left blank because jobCurrentlyWorking is true
  assert.equal(jobDescEl.value, 'Built and maintained web services.');
  assert.equal(compSkillEl.value, 'Yes');

  // Protected fields must remain untouched
  assert.equal(captchaEl.value, '');
  assert.equal(agreeEl.checked, false);

  // Verify jobEndDate fills when jobCurrentlyWorking is false
  jobEndEl.value = '';
  const pastJobProfile = ProfileStore.createProfile('past-job', {
    standardFields: {
      jobOrganization: 'Past Org',
      jobStartDate: '2020-01-01',
      jobEndDate: '2021-12-31',
      jobCurrentlyWorking: false
    }
  });
  await FormEngine.fillForm(pastJobProfile, { document: doc, passDelayMs: 5, maxPasses: 4 });
  assert.equal(jobEndEl.value, '2021-12-31');
  assert.equal(currentlyWorkingEl.checked, false);
});

test('FormEngine supports table layouts, split DOB dropdowns, radio groups, scan/capture, and custom overrides', async () => {
  const doc = new MockDocument();
  const table = doc.createElement('table');
  doc.body.appendChild(table);

  // Table row: <td>Mother's Name</td><td>:</td><td><input name="mname"></td>
  const tr1 = doc.createElement('tr');
  tr1.appendChild(doc.createElement('td', { textContent: "Mother's Name" }));
  tr1.appendChild(doc.createElement('td', { textContent: ':' }));
  const tdInput = doc.createElement('td');
  const motherEl = doc.createElement('input', { name: 'mname', id: 'mname' });
  tdInput.appendChild(motherEl);
  tr1.appendChild(tdInput);
  table.appendChild(tr1);

  // Split DOB dropdowns
  const dobDay = addLabeledControl(doc, doc.body, 'Birth Day', 'select', { id: 'dob_day' }, [
    { value: '', text: 'Day' },
    { value: '7', text: '07' }
  ]);
  const dobMonth = addLabeledControl(doc, doc.body, 'Birth Month', 'select', { id: 'dob_month' }, [
    { value: '', text: 'Month' },
    { value: 'May', text: 'May' }
  ]);
  const dobYear = addLabeledControl(doc, doc.body, 'Birth Year', 'select', { id: 'dob_year' }, [
    { value: '', text: 'Year' },
    { value: '1998', text: '1998' }
  ]);

  // Radio group
  const radioWrap = doc.createElement('div');
  const rMale = doc.createElement('input', { type: 'radio', name: 'gender_radio', id: 'r_m', value: 'M' });
  const rMaleLbl = doc.createElement('label', { for: 'r_m', textContent: 'Male' });
  const rFemale = doc.createElement('input', { type: 'radio', name: 'gender_radio', id: 'r_f', value: 'F' });
  const rFemaleLbl = doc.createElement('label', { for: 'r_f', textContent: 'Female' });
  radioWrap.appendChild(rMale);
  radioWrap.appendChild(rMaleLbl);
  radioWrap.appendChild(rFemale);
  radioWrap.appendChild(rFemaleLbl);
  doc.body.appendChild(radioWrap);

  const profile = ProfileStore.createProfile('user-2', {
    standardFields: {
      motherName: 'Mrs. Amena Begum',
      dateOfBirth: '1998-05-07',
      gender: 'Female'
    },
    customFields: [
      {
        label: "Mother's Name",
        matchId: 'mname',
        value: 'Custom Override Mother'
      }
    ]
  });

  await FormEngine.fillForm(profile, { document: doc, passDelayMs: 0, maxPasses: 1 });

  assert.equal(motherEl.value, 'Custom Override Mother'); // Custom field overrides standard
  assert.equal(dobDay.value, '7');
  assert.equal(dobMonth.value, 'May');
  assert.equal(dobYear.value, '1998');
  assert.equal(rFemale.checked, true);
  assert.equal(rMale.checked, false);

  // Scan & capture back into a fresh profile
  const scanned = FormEngine.scanForm(doc);
  assert.ok(scanned.length >= 5);
  const fresh = ProfileStore.createProfile('captured-user');
  const captured = ProfileStore.mergeScannedFieldsIntoProfile(fresh, scanned, { onlyWithValues: true });
  assert.ok(captured.capturedCount >= 5);
  assert.equal(captured.profile.standardFields.gender, 'Female');
});

test('manager.js preserves multiple field edits, custom fields, and instant pre-debounce edits across page refreshes', async () => {
  const managerHtml = fs.readFileSync(path.join(ROOT_DIR, 'manager.html'), 'utf8');
  const stdJs = fs.readFileSync(path.join(ROOT_DIR, 'src/standard-fields.js'), 'utf8');
  const storeJs = fs.readFileSync(path.join(ROOT_DIR, 'src/profile-store.js'), 'utf8');
  const managerJs = fs.readFileSync(path.join(ROOT_DIR, 'manager.js'), 'utf8');
  const chromeStoreData = {};
  const localMap = new Map();
  const sessionMap = new Map();

  function createWebStorageMock(map) {
    return {
      getItem: (k) => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => map.set(k, String(v)),
      removeItem: (k) => map.delete(k)
    };
  }

  function bootManagerSession() {
    const doc = new MockDocument();
    // Create every element referenced by ID in manager.html
    for (const m of managerHtml.matchAll(/id="([^"]+)"/g)) {
      const id = m[1];
      const tag = id.includes('Select') ? 'select' : id.includes('Text') ? 'textarea' : id.includes('Input') ? 'input' : 'div';
      const el = doc.createElement(tag, { id });
      doc.body.appendChild(el);
    }

    const windowListeners = {};
    const docListeners = {};
    doc.addEventListener = (t, fn) => {
      if (!docListeners[t]) docListeners[t] = [];
      docListeners[t].push(fn);
    };
    doc.visibilityState = 'visible';

    const chromeMock = {
      runtime: {},
      tabs: {
        query: async () => [],
        onActivated: { addListener: () => {} },
        onUpdated: { addListener: () => {} }
      },
      storage: {
        local: {
          get: (keys, cb) => {
            const out = {};
            for (const k of keys) {
              if (Object.prototype.hasOwnProperty.call(chromeStoreData, k)) {
                out[k] = JSON.parse(JSON.stringify(chromeStoreData[k]));
              }
            }
            cb(out);
          },
          set: (items, cb) => {
            for (const [k, v] of Object.entries(items)) {
              chromeStoreData[k] = JSON.parse(JSON.stringify(v));
            }
            cb();
          }
        },
        onChanged: { addListener: () => {} }
      }
    };

    const ctx = {
      chrome: chromeMock,
      document: doc,
      window: {
        location: { search: '' },
        addEventListener: (t, fn) => {
          if (!windowListeners[t]) windowListeners[t] = [];
          windowListeners[t].push(fn);
        },
        dispatch: (t) => {
          for (const fn of windowListeners[t] || []) fn();
        }
      },
      localStorage: createWebStorageMock(localMap),
      sessionStorage: createWebStorageMock(sessionMap),
      TabBridge: { listWebTabs: async () => [] },
      URLSearchParams,
      URL,
      crypto,
      setTimeout,
      clearTimeout,
      console
    };
    ctx.globalThis = ctx;

    vm.runInNewContext(stdJs, ctx);
    vm.runInNewContext(storeJs, ctx);
    vm.runInNewContext(managerJs, ctx);
    return { doc, ctx };
  }

  // Session 1: enter field 1, wait past auto-save, then enter fields 2, 3, notes, custom field, and pre-debounce field 4
  const session1 = bootManagerSession();
  await new Promise((r) => setTimeout(r, 30));
  const statusEl = session1.doc.getElementById('globalStatus');
  if (statusEl.classList.contains('error')) assert.fail(statusEl.textContent);

  const nameEl = session1.doc.getElementById('std_fullName');
  nameEl.value = 'Md. Rafiqul Islam';
  nameEl.dispatchEvent({ type: 'input', target: nameEl });

  // Wait past 120ms debounce so first auto-save completes
  await new Promise((r) => setTimeout(r, 180));

  // Previously, edits AFTER the first auto-save were lost because appState replaced the profile object reference!
  const fatherEl = session1.doc.getElementById('std_fatherName');
  fatherEl.value = 'Md. Abdul Karim';
  fatherEl.dispatchEvent({ type: 'input', target: fatherEl });

  const mobileEl = session1.doc.getElementById('std_mobile');
  mobileEl.value = '01711223344';
  mobileEl.dispatchEvent({ type: 'input', target: mobileEl });

  const notesEl = session1.doc.getElementById('profileNotesInput');
  notesEl.value = 'Primary govt job profile';
  notesEl.dispatchEvent({ type: 'input', target: notesEl });

  // Add and edit a custom field
  session1.doc.getElementById('addCustomFieldBtn').click();
  await new Promise((r) => setTimeout(r, 180));

  const customContainer = session1.doc.getElementById('customFieldsContainer');
  const customInputs = customContainer.querySelectorAll('input');
  const customLabelInput = customInputs.find((i) => i.placeholder === 'Field label');
  const customValInput = customInputs.find((i) => i.placeholder === 'Value to fill');
  customLabelInput.value = 'Typing Speed';
  customLabelInput.dispatchEvent({ type: 'input', target: customLabelInput });
  customValInput.value = '30 WPM';
  customValInput.dispatchEvent({ type: 'input', target: customValInput });

  await new Promise((r) => setTimeout(r, 180));

  // Edit Job Organization & Job Description (textarea) + Mother's Name, then refresh
  const jobOrgInput = session1.doc.getElementById('std_jobOrganization');
  jobOrgInput.value = 'Beta Systems Ltd';
  jobOrgInput.dispatchEvent({ type: 'input', target: jobOrgInput });

  const jobDescInput = session1.doc.getElementById('std_jobDescription');
  jobDescInput.value = 'Handled API integration and testing.';
  jobDescInput.dispatchEvent({ type: 'input', target: jobDescInput });

  // Edit Mother's Name and immediately simulate page refresh (0ms before debounce fires!)
  const motherEl = session1.doc.getElementById('std_motherName');
  motherEl.value = 'Mrs. Amena Begum';
  motherEl.dispatchEvent({ type: 'input', target: motherEl });
  session1.ctx.window.dispatch('beforeunload');

  // Session 2: fresh reload of manager.js
  const session2 = bootManagerSession();
  await new Promise((r) => setTimeout(r, 50));

  assert.equal(session2.doc.getElementById('std_fullName').value, 'Md. Rafiqul Islam');
  assert.equal(session2.doc.getElementById('std_fatherName').value, 'Md. Abdul Karim');
  assert.equal(session2.doc.getElementById('std_mobile').value, '01711223344');
  assert.equal(session2.doc.getElementById('std_motherName').value, 'Mrs. Amena Begum');
  assert.equal(session2.doc.getElementById('std_jobOrganization').value, 'Beta Systems Ltd');
  assert.equal(session2.doc.getElementById('std_jobDescription').value, 'Handled API integration and testing.');
  assert.equal(session2.doc.getElementById('profileNotesInput').value, 'Primary govt job profile');

  const reloadedCustomInputs = session2.doc.getElementById('customFieldsContainer').querySelectorAll('input');
  assert.equal(reloadedCustomInputs.find((i) => i.placeholder === 'Field label').value, 'Typing Speed');
  assert.equal(reloadedCustomInputs.find((i) => i.placeholder === 'Value to fill').value, '30 WPM');
});

test('FormEngine isolates SSC/HSC/Graduation/Masters fields even with id-bound customFields and handles Graduation If Applicable', async () => {
  const doc = new MockDocument();
  // Outer fieldset wrapper without legend (ensures getSectionContext uses direct legend only)
  const outerFs = doc.createElement('fieldset');
  doc.body.appendChild(outerFs);

  const sscFs = doc.createElement('fieldset');
  sscFs.appendChild(doc.createElement('legend', { textContent: 'SSC/Equivalent Level' }));
  outerFs.appendChild(sscFs);
  const sscExam = addLabeledControl(doc, sscFs, 'Examination', 'select', { id: 'ssc_exam', name: 'ssc_exam' }, [
    { value: '', text: 'Select' },
    { value: '1', text: 'S.S.C' }
  ]);
  const sscYear = addLabeledControl(doc, sscFs, 'Passing Year', 'select', { id: 'ssc_year', name: 'ssc_year' }, [
    { value: '', text: 'Select' },
    { value: '2015', text: '2015' },
    { value: '2017', text: '2017' }
  ]);

  const hscFs = doc.createElement('fieldset');
  hscFs.appendChild(doc.createElement('legend', { textContent: 'HSC/Equivalent Level' }));
  outerFs.appendChild(hscFs);
  const hscExam = addLabeledControl(doc, hscFs, 'Examination', 'select', { id: 'hsc_exam', name: 'hsc_exam' }, [
    { value: '', text: 'Select' },
    { value: '1', text: 'H.S.C' }
  ]);
  const hscYear = addLabeledControl(doc, hscFs, 'Passing Year', 'select', { id: 'hsc_year', name: 'hsc_year' }, [
    { value: '', text: 'Select' },
    { value: '2015', text: '2015' },
    { value: '2017', text: '2017' }
  ]);

  const graFs = doc.createElement('fieldset');
  graFs.appendChild(doc.createElement('legend', { textContent: 'Graduation/Equivalent Level' }));
  outerFs.appendChild(graFs);
  const graApplicable = addLabeledControl(doc, graFs, 'If Applicable', 'input', {
    id: 'if_applicable_gra',
    name: 'if_applicable_gra',
    type: 'checkbox'
  });
  const graExam = addLabeledControl(doc, graFs, 'Examination', 'select', { id: 'gra_exam', name: 'gra_exam', disabled: true }, [
    { value: '', text: 'Select' },
    { value: '1', text: 'B.Sc Engineering' },
    { value: '4', text: 'Honors' }
  ]);
  const graSubject = addLabeledControl(doc, graFs, 'Subject/Degree', 'select', { id: 'gra_subject', name: 'gra_subject', disabled: true }, [
    { value: '', text: 'Select' }
  ]);
  const graInst = addLabeledControl(doc, graFs, 'University/Inst.', 'select', { id: 'gra_institute', name: 'gra_institute', disabled: true }, [
    { value: '', text: 'Select' },
    { value: '201', text: 'City University' }
  ]);
  const graResultType = addLabeledControl(doc, graFs, 'Result', 'select', { id: 'gra_result_type', name: 'gra_result_type', disabled: true }, [
    { value: '', text: 'Select' },
    { value: '5', text: 'CGPA(out of 5)' }
  ]);
  const graResult = addLabeledControl(doc, graFs, '', 'input', { id: 'gra_result', name: 'gra_result', disabled: true });
  const graYear = addLabeledControl(doc, graFs, 'Passing Year', 'select', { id: 'gra_year', name: 'gra_year', disabled: true }, [
    { value: '', text: 'Select' },
    { value: '2015', text: '2015' },
    { value: '2021', text: '2021' }
  ]);
  const graDuration = addLabeledControl(doc, graFs, 'Course Duration', 'select', { id: 'gra_duration', name: 'gra_duration', disabled: true }, [
    { value: '', text: 'Select' },
    { value: '04', text: '04 Years' }
  ]);

  graApplicable.addEventListener('click', () => {
    const en = graApplicable.checked;
    for (const el of [graExam, graSubject, graInst, graResultType, graResult, graYear, graDuration]) {
      el.disabled = !en;
    }
  });
  graExam.addEventListener('change', () => {
    if (graExam.value === '4') {
      addSelectOptions(graSubject, doc, [{ value: '301', text: 'English' }]);
    } else if (graExam.value === '1') {
      addSelectOptions(graSubject, doc, [{ value: '101', text: 'Computer Science' }]);
    }
  });

  const masFs = doc.createElement('fieldset');
  masFs.appendChild(doc.createElement('legend', { textContent: 'Masters/Equivalent Level' }));
  outerFs.appendChild(masFs);
  const masApplicable = addLabeledControl(doc, masFs, 'If Applicable', 'input', {
    id: 'if_applicable_mas',
    name: 'if_applicable_mas',
    type: 'checkbox'
  });
  const masExam = addLabeledControl(doc, masFs, 'Examination', 'select', { id: 'mas_exam', name: 'mas_exam', disabled: true }, [
    { value: '', text: 'Select' },
    { value: '1', text: 'M.A' }
  ]);
  const masYear = addLabeledControl(doc, masFs, 'Passing Year', 'select', { id: 'mas_year', name: 'mas_year', disabled: true }, [
    { value: '', text: 'Select' },
    { value: '2015', text: '2015' },
    { value: '2022', text: '2022' }
  ]);
  const masDuration = addLabeledControl(doc, masFs, 'Course Duration', 'select', { id: 'mas_duration', name: 'mas_duration', disabled: true }, [
    { value: '', text: 'Select' },
    { value: '01', text: '01 Year' },
    { value: '02', text: '02 Years' }
  ]);
  masApplicable.addEventListener('click', () => {
    const en = masApplicable.checked;
    for (const el of [masExam, masYear, masDuration]) el.disabled = !en;
  });

  // Even if profile has ID-bound customFields for ssc_exam / ssc_year / gra_duration,
  // they must NOT bleed across sections by shared label!
  const profile = ProfileStore.createProfile('user-1', {
    standardFields: {
      sscExam: 'S.S.C',
      sscPassingYear: '2015',
      hscExam: 'H.S.C',
      hscPassingYear: '2017',
      gradExam: 'Honors',
      gradSubject: 'English',
      gradUniversity: 'City University',
      gradResultType: 'CGPA(out of 5)',
      gradResult: '3.05',
      gradPassingYear: '2021',
      gradDuration: '04 Years',
      mastersExam: 'M.A',
      mastersPassingYear: '2022',
      mastersDuration: '01 Year'
    },
    customFields: [
      { label: 'Examination', matchId: 'ssc_exam', matchName: 'ssc_exam', value: '1' },
      { label: 'Passing Year', matchId: 'ssc_year', matchName: 'ssc_year', value: '2015' },
      { label: 'Course Duration', matchId: 'gra_duration', matchName: 'gra_duration', value: '04' }
    ]
  });

  await FormEngine.fillForm(profile, { document: doc, passDelayMs: 5, maxPasses: 4 });

  assert.equal(sscExam.value, '1');
  assert.equal(sscYear.value, '2015');
  assert.equal(hscExam.value, '1');
  assert.equal(hscYear.value, '2017');
  assert.equal(graApplicable.checked, true);
  assert.equal(graExam.value, '4');
  assert.equal(graSubject.value, '301');
  assert.equal(graInst.value, '201');
  assert.equal(graResultType.value, '5');
  assert.equal(graResult.value, '3.05');
  assert.equal(graYear.value, '2021');
  assert.equal(graDuration.value, '04');
  assert.equal(masApplicable.checked, true);
  assert.equal(masExam.value, '1');
  assert.equal(masYear.value, '2022');
  assert.equal(masDuration.value, '01');

  // Verify Capture Page updates standardFields without duplicating them into customFields
  const scanned = FormEngine.scanForm(doc);
  const captured = ProfileStore.mergeScannedFieldsIntoProfile(profile, scanned, { onlyWithValues: true });
  assert.equal(captured.profile.standardFields.gradExam, 'Honors');
  assert.equal(captured.profile.standardFields.hscPassingYear, '2017');
  assert.equal(captured.profile.customFields.length, 0);
});
