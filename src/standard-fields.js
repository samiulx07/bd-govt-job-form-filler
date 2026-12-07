(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.StandardFieldsCatalog = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /**
   * Ordered sections and standard field definitions shared across
   * the profile editor UI, import/export normalization, and smart autofill matching.
   */
  const SECTIONS = [
    { id: 'personal', title: 'Personal Information' },
    { id: 'contact', title: 'Contact Information' },
    { id: 'presentAddress', title: 'Present Address' },
    { id: 'permanentAddress', title: 'Permanent Address' },
    { id: 'ssc', title: 'SSC / Equivalent' },
    { id: 'hsc', title: 'HSC / Equivalent' },
    { id: 'graduation', title: 'Graduation / Equivalent' },
    { id: 'masters', title: 'Masters / Equivalent' },
    { id: 'jobExperience', title: 'Job Experiences' },
    { id: 'other', title: 'Quota, Departmental & Skills' }
  ];

  const FIELDS = [
    // Personal Information
    {
      key: 'fullName',
      section: 'personal',
      label: "Applicant's Name",
      type: 'text',
      placeholder: 'e.g. Md. Rafiqul Islam',
      aliases: ['applicant name', "applicant's name", 'candidate name', 'full name', 'name of applicant', 'name_en', 'applicant_name'],
      excludeTokens: ['father', 'mother', 'spouse', 'bangla', 'bn', 'guardian', 'care of', 'post', 'exam', 'username', 'user id']
    },
    {
      key: 'fullNameBn',
      section: 'personal',
      label: "Applicant's Name (Bangla)",
      type: 'text',
      placeholder: 'বাংলায় নাম',
      aliases: ['applicant name bangla', "applicant's name (bangla)", 'name (bn)', 'name_bn', 'bangla name'],
      excludeTokens: ['father', 'mother', 'spouse']
    },
    {
      key: 'fatherName',
      section: 'personal',
      label: "Father's Name",
      type: 'text',
      placeholder: 'e.g. Md. Abdul Karim',
      aliases: ["father's name", 'father name', 'father_name', 'fname', 'f_name'],
      excludeTokens: ['bangla', 'bn']
    },
    {
      key: 'fatherNameBn',
      section: 'personal',
      label: "Father's Name (Bangla)",
      type: 'text',
      placeholder: 'পিতার নাম',
      aliases: ["father's name (bangla)", 'father name bangla', 'father_name_bn', 'father bn'],
      excludeTokens: []
    },
    {
      key: 'motherName',
      section: 'personal',
      label: "Mother's Name",
      type: 'text',
      placeholder: 'e.g. Mrs. Amena Begum',
      aliases: ["mother's name", 'mother name', 'mother_name', 'mname', 'm_name'],
      excludeTokens: ['bangla', 'bn']
    },
    {
      key: 'motherNameBn',
      section: 'personal',
      label: "Mother's Name (Bangla)",
      type: 'text',
      placeholder: 'মাতার নাম',
      aliases: ["mother's name (bangla)", 'mother name bangla', 'mother_name_bn', 'mother bn'],
      excludeTokens: []
    },
    {
      key: 'dateOfBirth',
      section: 'personal',
      label: 'Date of Birth',
      type: 'date',
      placeholder: 'YYYY-MM-DD',
      aliases: ['date of birth', 'dob', 'birth date', 'date_of_birth', 'b_day'],
      excludeTokens: ['place', 'certificate', 'reg']
    },
    {
      key: 'gender',
      section: 'personal',
      label: 'Gender',
      type: 'select',
      options: ['', 'Male', 'Female', 'Third Gender'],
      aliases: ['gender', 'sex'],
      excludeTokens: []
    },
    {
      key: 'religion',
      section: 'personal',
      label: 'Religion',
      type: 'select',
      options: ['', 'Islam', 'Hinduism', 'Christianity', 'Buddhism', 'Other'],
      aliases: ['religion'],
      excludeTokens: []
    },
    {
      key: 'nationality',
      section: 'personal',
      label: 'Nationality',
      type: 'text',
      placeholder: 'Bangladeshi',
      defaultValue: 'Bangladeshi',
      aliases: ['nationality', 'citizenship'],
      excludeTokens: []
    },
    {
      key: 'nidNumber',
      section: 'personal',
      label: 'National ID (NID)',
      type: 'text',
      placeholder: '10 or 17 digit NID',
      aliases: ['national id number', 'national id', 'nid_no', 'nid no', 'nid number', 'nid', 'national_id'],
      excludeTokens: ['birth', 'passport', 'breg']
    },
    {
      key: 'birthRegNumber',
      section: 'personal',
      label: 'Birth Registration No',
      type: 'text',
      placeholder: '17 digit Birth Registration No',
      aliases: ['birth registration number', 'birth registration', 'birth reg', 'breg_no', 'breg', 'birth_reg'],
      excludeTokens: []
    },
    {
      key: 'passportNumber',
      section: 'personal',
      label: 'Passport ID',
      type: 'text',
      placeholder: 'Passport number (if any)',
      aliases: ['passport number', 'passport id', 'passport_no', 'passport no', 'passport'],
      excludeTokens: []
    },
    {
      key: 'maritalStatus',
      section: 'personal',
      label: 'Marital Status',
      type: 'select',
      options: ['', 'Single', 'Married', 'Divorced', 'Widowed'],
      aliases: ['marital status', 'marital_status', 'married'],
      excludeTokens: []
    },
    {
      key: 'spouseName',
      section: 'personal',
      label: 'Spouse Name',
      type: 'text',
      placeholder: 'If married',
      aliases: ['spouse name', 'spouse_name', 'husband name', 'wife name'],
      excludeTokens: []
    },

    // Contact Information
    {
      key: 'mobile',
      section: 'contact',
      label: 'Mobile Number',
      type: 'tel',
      placeholder: '01XXXXXXXXX',
      aliases: ['mobile number', 'mobile no', 'mobile', 'phone number', 'contact number', 'cell phone', 'mobile_no'],
      excludeTokens: ['confirm', 're-type', 'retype', 'verify', 'alternative', 'alt']
    },
    {
      key: 'confirmMobile',
      section: 'contact',
      label: 'Confirm Mobile Number',
      type: 'tel',
      placeholder: 'Re-type mobile number',
      fallbackKey: 'mobile',
      aliases: ['confirm mobile', 're-type mobile', 'retype mobile', 'confirm_mobile', 'verify mobile'],
      excludeTokens: []
    },
    {
      key: 'email',
      section: 'contact',
      label: 'Email Address',
      type: 'email',
      placeholder: 'example@email.com',
      aliases: ['email', 'e-mail', 'email address', 'mail'],
      excludeTokens: ['confirm']
    },

    // Present Address
    {
      key: 'presentCareOf',
      section: 'presentAddress',
      label: 'Present Care Of',
      type: 'text',
      placeholder: 'Care of name',
      aliases: ['present care of', 'care of', 'c/o', 'care_of', 'present_care'],
      requireContext: 'present',
      excludeTokens: ['permanent']
    },
    {
      key: 'presentVillage',
      section: 'presentAddress',
      label: 'Present Village / Town / Road / House',
      type: 'text',
      placeholder: 'Village, road, house/flat',
      aliases: ['village', 'town', 'road', 'house', 'address line', 'present address', 'present_village'],
      requireContext: 'present',
      excludeTokens: ['permanent', 'district', 'upazila', 'thana', 'post', 'care', 'office', 'job']
    },
    {
      key: 'presentDistrict',
      section: 'presentAddress',
      label: 'Present District',
      type: 'text',
      placeholder: 'e.g. Dhaka',
      aliases: ['present district', 'district', 'present_dist', 'present_district'],
      requireContext: 'present',
      excludeTokens: ['permanent']
    },
    {
      key: 'presentUpazila',
      section: 'presentAddress',
      label: 'Present Upazila / Thana',
      type: 'text',
      placeholder: 'e.g. Mirpur',
      aliases: ['present upazila', 'upazila', 'thana', 'p.s.', 'ps', 'present_upazila', 'present_thana'],
      requireContext: 'present',
      excludeTokens: ['permanent']
    },
    {
      key: 'presentPostOffice',
      section: 'presentAddress',
      label: 'Present Post Office',
      type: 'text',
      placeholder: 'Post office name',
      aliases: ['present post office', 'post office', 'present_post', 'post_office'],
      requireContext: 'present',
      excludeTokens: ['permanent', 'code']
    },
    {
      key: 'presentPostCode',
      section: 'presentAddress',
      label: 'Present Post Code',
      type: 'text',
      placeholder: 'e.g. 1216',
      aliases: ['present post code', 'post code', 'postal code', 'zip code', 'present_postcode', 'post_code'],
      requireContext: 'present',
      excludeTokens: ['permanent', 'office']
    },

    // Permanent Address
    {
      key: 'sameAsPresent',
      section: 'permanentAddress',
      label: 'Same as Present Address',
      type: 'checkbox',
      defaultValue: false,
      aliases: ['same as present', 'same_as_present', 'same address', 'copy present'],
      excludeTokens: []
    },
    {
      key: 'permanentCareOf',
      section: 'permanentAddress',
      label: 'Permanent Care Of',
      type: 'text',
      placeholder: 'Care of name',
      fallbackIfTrueKey: 'sameAsPresent',
      fallbackKey: 'presentCareOf',
      aliases: ['permanent care of', 'care of', 'c/o', 'permanent_care'],
      requireContext: 'permanent',
      excludeTokens: ['present']
    },
    {
      key: 'permanentVillage',
      section: 'permanentAddress',
      label: 'Permanent Village / Town / Road / House',
      type: 'text',
      placeholder: 'Village, road, house/flat',
      fallbackIfTrueKey: 'sameAsPresent',
      fallbackKey: 'presentVillage',
      aliases: ['village', 'town', 'road', 'house', 'permanent address', 'permanent_village'],
      requireContext: 'permanent',
      excludeTokens: ['present', 'district', 'upazila', 'thana', 'post', 'care', 'office', 'job']
    },
    {
      key: 'permanentDistrict',
      section: 'permanentAddress',
      label: 'Permanent District',
      type: 'text',
      placeholder: 'e.g. Cumilla',
      fallbackIfTrueKey: 'sameAsPresent',
      fallbackKey: 'presentDistrict',
      aliases: ['permanent district', 'district', 'permanent_dist', 'permanent_district'],
      requireContext: 'permanent',
      excludeTokens: ['present']
    },
    {
      key: 'permanentUpazila',
      section: 'permanentAddress',
      label: 'Permanent Upazila / Thana',
      type: 'text',
      placeholder: 'e.g. Kotwali',
      fallbackIfTrueKey: 'sameAsPresent',
      fallbackKey: 'presentUpazila',
      aliases: ['permanent upazila', 'upazila', 'thana', 'p.s.', 'ps', 'permanent_upazila', 'permanent_thana'],
      requireContext: 'permanent',
      excludeTokens: ['present']
    },
    {
      key: 'permanentPostOffice',
      section: 'permanentAddress',
      label: 'Permanent Post Office',
      type: 'text',
      placeholder: 'Post office name',
      fallbackIfTrueKey: 'sameAsPresent',
      fallbackKey: 'presentPostOffice',
      aliases: ['permanent post office', 'post office', 'permanent_post'],
      requireContext: 'permanent',
      excludeTokens: ['present', 'code']
    },
    {
      key: 'permanentPostCode',
      section: 'permanentAddress',
      label: 'Permanent Post Code',
      type: 'text',
      placeholder: 'e.g. 3500',
      fallbackIfTrueKey: 'sameAsPresent',
      fallbackKey: 'presentPostCode',
      aliases: ['permanent post code', 'post code', 'postal code', 'zip code', 'permanent_postcode'],
      requireContext: 'permanent',
      excludeTokens: ['present', 'office']
    },

    // SSC / Equivalent
    {
      key: 'sscExam',
      section: 'ssc',
      label: 'SSC Examination',
      type: 'text',
      placeholder: 'e.g. S.S.C / Dakhil',
      aliases: ['examination', 'exam', 'ssc_exam', 'ssc exam'],
      requireContext: 'ssc',
      excludeTokens: ['hsc', 'graduation', 'masters']
    },
    {
      key: 'sscBoard',
      section: 'ssc',
      label: 'SSC Board',
      type: 'text',
      placeholder: 'e.g. Dhaka',
      aliases: ['board', 'ssc_board', 'ssc board'],
      requireContext: 'ssc',
      excludeTokens: ['hsc', 'graduation', 'masters', 'other']
    },
    {
      key: 'sscRoll',
      section: 'ssc',
      label: 'SSC Roll No',
      type: 'text',
      placeholder: 'Roll number',
      aliases: ['roll no', 'roll', 'ssc_roll', 'ssc roll'],
      requireContext: 'ssc',
      excludeTokens: ['hsc', 'graduation', 'masters', 'reg']
    },
    {
      key: 'sscRegNo',
      section: 'ssc',
      label: 'SSC Registration No',
      type: 'text',
      placeholder: 'Registration number',
      aliases: ['registration no', 'reg no', 'ssc_reg'],
      requireContext: 'ssc',
      excludeTokens: ['hsc', 'graduation', 'masters']
    },
    {
      key: 'sscResultType',
      section: 'ssc',
      label: 'SSC Result Type',
      type: 'text',
      placeholder: 'e.g. GPA(out of 5)',
      aliases: ['result type', 'result_type', 'ssc_result_type'],
      requireContext: 'ssc',
      excludeTokens: ['hsc', 'graduation', 'masters']
    },
    {
      key: 'sscResult',
      section: 'ssc',
      label: 'SSC Result / GPA',
      type: 'text',
      placeholder: 'e.g. 5.00',
      aliases: ['result', 'gpa', 'cgpa', 'ssc_result', 'ssc_gpa'],
      requireContext: 'ssc',
      excludeTokens: ['type', 'hsc', 'graduation', 'masters']
    },
    {
      key: 'sscGroup',
      section: 'ssc',
      label: 'SSC Group / Subject',
      type: 'text',
      placeholder: 'e.g. Science',
      aliases: ['group', 'subject', 'ssc_group'],
      requireContext: 'ssc',
      excludeTokens: ['hsc', 'graduation', 'masters', 'blood', 'other']
    },
    {
      key: 'sscPassingYear',
      section: 'ssc',
      label: 'SSC Passing Year',
      type: 'text',
      placeholder: 'e.g. 2016',
      aliases: ['passing year', 'year', 'ssc_year', 'ssc_passing_year'],
      requireContext: 'ssc',
      excludeTokens: ['hsc', 'graduation', 'masters']
    },

    // HSC / Equivalent
    {
      key: 'hscExam',
      section: 'hsc',
      label: 'HSC Examination',
      type: 'text',
      placeholder: 'e.g. H.S.C / Alim / Diploma',
      aliases: ['examination', 'exam', 'hsc_exam', 'hsc exam'],
      requireContext: 'hsc',
      excludeTokens: ['ssc', 'graduation', 'masters']
    },
    {
      key: 'hscBoard',
      section: 'hsc',
      label: 'HSC Board',
      type: 'text',
      placeholder: 'e.g. Dhaka',
      aliases: ['board', 'hsc_board', 'hsc board'],
      requireContext: 'hsc',
      excludeTokens: ['ssc', 'graduation', 'masters', 'other']
    },
    {
      key: 'hscRoll',
      section: 'hsc',
      label: 'HSC Roll No',
      type: 'text',
      placeholder: 'Roll number',
      aliases: ['roll no', 'roll', 'hsc_roll', 'hsc roll'],
      requireContext: 'hsc',
      excludeTokens: ['ssc', 'graduation', 'masters', 'reg']
    },
    {
      key: 'hscRegNo',
      section: 'hsc',
      label: 'HSC Registration No',
      type: 'text',
      placeholder: 'Registration number',
      aliases: ['registration no', 'reg no', 'hsc_reg'],
      requireContext: 'hsc',
      excludeTokens: ['ssc', 'graduation', 'masters']
    },
    {
      key: 'hscResultType',
      section: 'hsc',
      label: 'HSC Result Type',
      type: 'text',
      placeholder: 'e.g. GPA(out of 5)',
      aliases: ['result type', 'result_type', 'hsc_result_type'],
      requireContext: 'hsc',
      excludeTokens: ['ssc', 'graduation', 'masters']
    },
    {
      key: 'hscResult',
      section: 'hsc',
      label: 'HSC Result / GPA',
      type: 'text',
      placeholder: 'e.g. 5.00',
      aliases: ['result', 'gpa', 'cgpa', 'hsc_result', 'hsc_gpa'],
      requireContext: 'hsc',
      excludeTokens: ['type', 'ssc', 'graduation', 'masters']
    },
    {
      key: 'hscGroup',
      section: 'hsc',
      label: 'HSC Group / Subject',
      type: 'text',
      placeholder: 'e.g. Science',
      aliases: ['group', 'subject', 'hsc_group'],
      requireContext: 'hsc',
      excludeTokens: ['ssc', 'graduation', 'masters', 'blood', 'other']
    },
    {
      key: 'hscPassingYear',
      section: 'hsc',
      label: 'HSC Passing Year',
      type: 'text',
      placeholder: 'e.g. 2018',
      aliases: ['passing year', 'year', 'hsc_year', 'hsc_passing_year'],
      requireContext: 'hsc',
      excludeTokens: ['ssc', 'graduation', 'masters']
    },

    // Graduation / Equivalent
    {
      key: 'gradExam',
      section: 'graduation',
      label: 'Graduation Examination',
      type: 'text',
      placeholder: 'e.g. B.Sc. (Honours) / B.A.',
      aliases: ['examination', 'exam', 'gra_exam', 'grad_exam', 'graduation exam'],
      requireContext: 'graduation',
      excludeTokens: ['ssc', 'hsc', 'masters']
    },
    {
      key: 'gradSubject',
      section: 'graduation',
      label: 'Graduation Subject / Degree',
      type: 'text',
      placeholder: 'e.g. Computer Science',
      aliases: ['subject', 'degree', 'gra_subject', 'grad_subject'],
      requireContext: 'graduation',
      excludeTokens: ['ssc', 'hsc', 'masters', 'other']
    },
    {
      key: 'gradUniversity',
      section: 'graduation',
      label: 'Graduation University / Institute',
      type: 'text',
      placeholder: 'e.g. University of Dhaka',
      aliases: ['university', 'institute', 'college', 'gra_institute', 'grad_university'],
      requireContext: 'graduation',
      excludeTokens: ['ssc', 'hsc', 'masters', 'other']
    },
    {
      key: 'gradResultType',
      section: 'graduation',
      label: 'Graduation Result Type',
      type: 'text',
      placeholder: 'e.g. CGPA(out of 4)',
      aliases: ['result type', 'result_type', 'gra_result_type'],
      requireContext: 'graduation',
      excludeTokens: ['ssc', 'hsc', 'masters']
    },
    {
      key: 'gradResult',
      section: 'graduation',
      label: 'Graduation Result / CGPA',
      type: 'text',
      placeholder: 'e.g. 3.65',
      aliases: ['result', 'cgpa', 'gpa', 'gra_result'],
      requireContext: 'graduation',
      excludeTokens: ['type', 'ssc', 'hsc', 'masters']
    },
    {
      key: 'gradPassingYear',
      section: 'graduation',
      label: 'Graduation Passing Year',
      type: 'text',
      placeholder: 'e.g. 2022',
      aliases: ['passing year', 'year', 'gra_year'],
      requireContext: 'graduation',
      excludeTokens: ['ssc', 'hsc', 'masters']
    },
    {
      key: 'gradDuration',
      section: 'graduation',
      label: 'Graduation Course Duration',
      type: 'text',
      placeholder: 'e.g. 04 Years',
      aliases: ['course duration', 'duration', 'gra_duration'],
      requireContext: 'graduation',
      excludeTokens: ['ssc', 'hsc', 'masters']
    },

    // Masters / Equivalent
    {
      key: 'mastersExam',
      section: 'masters',
      label: 'Masters Examination',
      type: 'text',
      placeholder: 'e.g. M.Sc. / M.A.',
      aliases: ['examination', 'exam', 'mas_exam', 'masters_exam'],
      requireContext: 'masters',
      excludeTokens: ['ssc', 'hsc', 'graduation']
    },
    {
      key: 'mastersSubject',
      section: 'masters',
      label: 'Masters Subject / Degree',
      type: 'text',
      placeholder: 'e.g. Computer Science',
      aliases: ['subject', 'degree', 'mas_subject', 'masters_subject'],
      requireContext: 'masters',
      excludeTokens: ['ssc', 'hsc', 'graduation', 'other']
    },
    {
      key: 'mastersUniversity',
      section: 'masters',
      label: 'Masters University / Institute',
      type: 'text',
      placeholder: 'e.g. University of Dhaka',
      aliases: ['university', 'institute', 'college', 'mas_institute'],
      requireContext: 'masters',
      excludeTokens: ['ssc', 'hsc', 'graduation', 'other']
    },
    {
      key: 'mastersResultType',
      section: 'masters',
      label: 'Masters Result Type',
      type: 'text',
      placeholder: 'e.g. CGPA(out of 4)',
      aliases: ['result type', 'result_type', 'mas_result_type'],
      requireContext: 'masters',
      excludeTokens: ['ssc', 'hsc', 'graduation']
    },
    {
      key: 'mastersResult',
      section: 'masters',
      label: 'Masters Result / CGPA',
      type: 'text',
      placeholder: 'e.g. 3.80',
      aliases: ['result', 'cgpa', 'gpa', 'mas_result'],
      requireContext: 'masters',
      excludeTokens: ['type', 'ssc', 'hsc', 'graduation']
    },
    {
      key: 'mastersPassingYear',
      section: 'masters',
      label: 'Masters Passing Year',
      type: 'text',
      placeholder: 'e.g. 2024',
      aliases: ['passing year', 'year', 'mas_year'],
      requireContext: 'masters',
      excludeTokens: ['ssc', 'hsc', 'graduation']
    },
    {
      key: 'mastersDuration',
      section: 'masters',
      label: 'Masters Course Duration',
      type: 'text',
      placeholder: 'e.g. 01 Year',
      aliases: ['course duration', 'duration', 'mas_duration'],
      requireContext: 'masters',
      excludeTokens: ['ssc', 'hsc', 'graduation']
    },

    // Job Experiences
    {
      key: 'jobEmploymentType',
      section: 'jobExperience',
      label: 'Employed on',
      type: 'select',
      options: [
        '',
        'Regular Basis Under Revenue Budget',
        'Ad-hoc Basis Under Revenue Budget',
        'Temporary Basis Under Revenue Budget',
        'Work Charged Basis Under Revenue Budget',
        'Temporary Basis Under Development Project',
        'Work Charged Basis Under Development Project',
        'Autonomous/Semi Autonomous Organization',
        'Private Organization',
        'Business/Self Employed'
      ],
      aliases: ['employed on', 'employment_type', 'employment type', 'job[0][employment_type]'],
      requireContext: 'experience',
      excludeTokens: []
    },
    {
      key: 'jobOrganization',
      section: 'jobExperience',
      label: 'Organization',
      type: 'text',
      placeholder: 'Company / organization name',
      aliases: ['organization', 'organisation', 'employer', 'company', 'job[0][organization]'],
      requireContext: 'experience',
      excludeTokens: []
    },
    {
      key: 'jobDesignation',
      section: 'jobExperience',
      label: 'Designation / Post',
      type: 'text',
      placeholder: 'e.g. Software Engineer / Officer',
      aliases: ['designation/post', 'designation', 'post', 'job title', 'position', 'job[0][designation]'],
      requireContext: 'experience',
      excludeTokens: ['name of the post']
    },
    {
      key: 'jobAddress',
      section: 'jobExperience',
      label: 'Office Address',
      type: 'text',
      placeholder: 'Organization / office address',
      aliases: ['office_address', 'office address', 'job address', 'organization address', 'address', 'job[0][office_address]'],
      requireContext: 'experience',
      excludeTokens: ['present', 'permanent', 'email']
    },
    {
      key: 'jobStartDate',
      section: 'jobExperience',
      label: 'Length of Service (Start Date)',
      type: 'date',
      placeholder: 'YYYY-MM-DD',
      aliases: ['length of service', 'job_start_date', 'job start date', 'start date', 'from date', 'job[0][job_start_date]'],
      requireContext: 'experience',
      excludeTokens: ['end']
    },
    {
      key: 'jobEndDate',
      section: 'jobExperience',
      label: 'Length of Service (End Date)',
      type: 'date',
      placeholder: 'YYYY-MM-DD (leave empty if currently working)',
      aliases: ['job_end_date', 'job end date', 'end date', 'to date', 'job[0][job_end_date]'],
      requireContext: 'experience',
      excludeTokens: ['start']
    },
    {
      key: 'jobCurrentlyWorking',
      section: 'jobExperience',
      label: 'Currently Working',
      type: 'checkbox',
      defaultValue: false,
      aliases: ['currently working', 'currently_working', 'currentlyworking', 'presently working', 'job[0][currently_working]'],
      requireContext: 'experience',
      excludeTokens: []
    },
    {
      key: 'jobDescription',
      section: 'jobExperience',
      label: 'Job Description (max 300 chars)',
      type: 'textarea',
      maxLength: 300,
      placeholder: 'Brief responsibilities (max 300 characters)',
      aliases: ['job description', 'job_description', 'responsibilities', 'duties', 'job[0][job_description]'],
      requireContext: 'experience',
      excludeTokens: []
    },

    // Other
    {
      key: 'quota',
      section: 'other',
      label: 'Quota',
      type: 'text',
      placeholder: 'e.g. Not Applicable / Non Quota',
      aliases: ['quota'],
      excludeTokens: ['details']
    },
    {
      key: 'quotaDetails',
      section: 'other',
      label: 'Quota Details (if applicable)',
      type: 'text',
      placeholder: 'Certificate no / details',
      aliases: ['quota_details', 'quota details', 'freedom fighter details'],
      excludeTokens: []
    },
    {
      key: 'departmentalStatus',
      section: 'other',
      label: 'Departmental Candidate',
      type: 'text',
      placeholder: 'e.g. Not Applicable / No',
      aliases: ['departmental', 'departmental candidate', 'departmental status', 'dept_status', 'dep_status'],
      excludeTokens: []
    },
    {
      key: 'computerSkill',
      section: 'other',
      label: 'Computer Operating Skills',
      type: 'select',
      options: ['', 'Yes', 'No'],
      aliases: ['computer operating skills', 'computer skill', 'other_exp'],
      excludeTokens: []
    }
  ];

  const FIELD_MAP = Object.create(null);
  for (const field of FIELDS) {
    FIELD_MAP[field.key] = field;
  }

  /**
   * Creates a fresh standardFields object populated with defaults.
   */
  function createDefaultStandardFields() {
    const result = {};
    for (const field of FIELDS) {
      result[field.key] = field.defaultValue !== undefined ? field.defaultValue : '';
    }
    return result;
  }

  /**
   * Resolves a standard field's effective value, applying configured fallbacks
   * (such as confirmMobile -> mobile, or permanent* -> present* when sameAsPresent is checked).
   */
  function resolveStandardValue(standardFields, key) {
    if (!standardFields || !key) return '';
    const raw = standardFields[key];
    if (typeof raw === 'boolean') return raw;
    if (raw !== undefined && raw !== null && String(raw).trim() !== '') {
      return String(raw);
    }

    const def = FIELD_MAP[key];
    if (!def || !def.fallbackKey) return '';
    if (def.fallbackIfTrueKey && !standardFields[def.fallbackIfTrueKey]) {
      return '';
    }
    const fallbackVal = standardFields[def.fallbackKey];
    return fallbackVal !== undefined && fallbackVal !== null ? String(fallbackVal) : '';
  }

  return {
    SECTIONS,
    FIELDS,
    FIELD_MAP,
    createDefaultStandardFields,
    resolveStandardValue
  };
});
