// All data is fictional sample data for UI demonstration. No real credentials, licence numbers or verification claims.
// cat: Case updates | Lawyer responses | Documents | Requests | Verification | System. `to` is where the notification leads.
export const NOTIFS = {
  admin: [
    { id: 1, cat: 'Verification', t: '5 lawyer registrations awaiting review', d: 'Oldest has been waiting 3 days.', time: '10 min ago', unread: true, to: '/admin/lawyers' },
    { id: 2, cat: 'System', t: 'Withheld answers need a look', d: '3 answers were withheld because no verified source supported them.', time: '2 h ago', unread: true, to: '/admin/ai-monitoring' },
    { id: 3, cat: 'Requests', t: '3 reports in the moderation queue', d: 'Two reviews and one profile headline were reported.', time: '4 h ago', unread: true, to: '/admin/moderation' },
    { id: 4, cat: 'System', t: 'New legal source indexed', d: 'West Pakistan Family Courts Act 1964, 41 sections.', time: 'Yesterday', unread: false, to: '/admin/knowledge-base' },
    { id: 5, cat: 'Verification', t: 'Adv. Haris Javed approved', d: 'Approved by Hamza Rauf. The profile is now listed.', time: '2 days ago', unread: false, to: '/admin/audit-log' },
  ],
  user: [
    { id: 1, cat: 'Case updates', t: 'Your lawyer posted an update', d: 'Case PK-2041: notice drafted, awaiting your approval.', time: '1 h ago', unread: true, to: '/user/cases/PK-2041' },
    { id: 2, cat: 'Lawyer responses', t: 'Adv. Daniyal Qureshi replied', d: 'Please share your rent agreement here so I can check the notice clause.', time: '3 h ago', unread: true, to: '/user/messages?c=CON-301' },
    { id: 3, cat: 'Lawyer responses', t: 'Consultation scheduled', d: 'Thursday 4:30 PM, online.', time: 'Yesterday', unread: true, to: '/user/messages' },
    { id: 4, cat: 'Documents', t: 'Sections found for your document', d: 'The AI assistant matched Rent_Agreement_2024.pdf with 3 sections.', time: '2 days ago', unread: false, to: '/user/advisor' },
    { id: 5, cat: 'Case updates', t: 'Case status changed to In Progress', d: 'PK-2041 · Landlord notice to vacate in 7 days.', time: '3 days ago', unread: false, to: '/user/cases/PK-2041' },
    { id: 6, cat: 'System', t: 'Welcome to the platform', d: 'Your email was verified. Answers cover Pakistani property and family law only.', time: 'Last week', unread: false, to: '/user/dashboard' },
  ],
  lawyer: [
    { id: 1, cat: 'Requests', t: '4 new consultation requests', d: 'Review before end of day.', time: '20 min ago', unread: true, to: '/lawyer/requests' },
    { id: 2, cat: 'Case updates', t: 'Hearing reminder', d: 'Rent recovery matter, tomorrow 9:30 AM.', time: '3 h ago', unread: true, to: '/lawyer/calendar' },
    { id: 3, cat: 'Documents', t: 'Client shared a document in chat', d: 'Inheritance matter PK-2038.', time: 'Yesterday', unread: false, to: '/lawyer/messages' },
    { id: 4, cat: 'Verification', t: 'Profile verified', d: 'An administrator approved your bar council details. You now appear in Find a Lawyer.', time: '2 weeks ago', unread: false, to: '/lawyer/profile' },
    { id: 5, cat: 'System', t: 'New review received', d: 'A client rated you 5 stars after a completed consultation.', time: '3 weeks ago', unread: false, to: '/lawyer/profile' },
  ],
}

// Lawyer-side private chats with clients whose requests were accepted (sample data)
export const LAWYER_THREADS = [
  { id: 'CON-288', client: 'Mehwish Khan', caseId: 'PK-2034', topic: 'Guardianship of minor nephew', when: 'Today', shared: ['Case summary', 'AI guidance with sources'],
    thread: [{ w: 'L', t: 'Assalam o Alaikum. I have accepted your request and read the summary.' }, { w: 'U', t: 'Thank you. I have the death certificates of both parents.' }, { w: 'U', t: 'Shared a document privately', file: 'Death_Certificates.pdf' }, { w: 'L', t: 'Received. Please also bring the B-form of the child to our first meeting.' }] },
  { id: 'CON-271', client: 'Hina Farooq', caseId: 'PK-2038', topic: 'Share in father’s inherited plot', when: 'Yesterday', shared: ['Case summary'],
    thread: [{ w: 'L', t: 'I have gone through your summary. Do you have the succession certificate?' }, { w: 'U', t: 'Shared a document privately', file: 'Succession_Certificate.pdf' }, { w: 'U', t: 'Yes, here it is.' }] },
  { id: 'CON-254', client: 'Omar Siddiqui', caseId: 'PK-2035', topic: 'Rent arrears and deposit return', when: 'Mon', shared: ['Case summary', 'AI guidance with sources'],
    thread: [{ w: 'U', t: 'The landlord is still not returning the deposit.' }, { w: 'L', t: 'Please keep the receipts safe. I am drafting a written reminder for him.' }] },
]

export const BROADCASTS = [
  { id: 'BR-14', title: 'Scheduled maintenance on Sunday', audience: 'All users', channel: 'In-app', date: '2026-11-15', status: 'Sent' },
  { id: 'BR-13', title: 'Please complete your profile education section', audience: 'Lawyers', channel: 'In-app + Email', date: '2026-11-08', status: 'Sent' },
  { id: 'BR-12', title: 'New: attach a document in the AI chat', audience: 'Citizens', channel: 'In-app', date: '2026-10-30', status: 'Sent' },
]

export const AWARENESS = [
  { t: 'A verbal notice is not the end', d: 'Eviction of a tenant normally needs a legal ground and a proper process. Keep paying rent and keep your receipts.', area: 'Property' },
  { t: 'Read your nikah nama carefully', d: 'The nikah nama records haq mehr and other terms. Keep a clear copy; it matters in dower and khula matters.', area: 'Family' },
  { t: 'Inheritance shares are fixed by law', d: 'Heirs cannot be removed by a family decision alone. A succession certificate helps transfer the share.', area: 'Property' },
]

const PEOPLE = ['Ayesha Malik', 'Bilal Ahmed', 'Hina Farooq', 'Usman Tariq', 'Zainab Raza', 'Omar Siddiqui', 'Mehwish Khan', 'Faisal Naeem', 'Sadia Anwar', 'Kamran Yousaf', 'Rabia Hussain', 'Talha Mahmood']
const CITIES = ['Islamabad', 'Lahore', 'Karachi', 'Rawalpindi', 'Peshawar', 'Multan']
const STAT = ['Active', 'Active', 'Active', 'Inactive', 'Suspended']
export const USERS = Array.from({ length: 24 }, (_, i) => {
  const name = PEOPLE[i % PEOPLE.length] + (i >= 12 ? ' ' + String.fromCharCode(65 + (i % 7)) + '.' : '')
  return { id: `USR-${(1001 + i)}`, name, email: name.toLowerCase().replace(/[^a-z]/g, '.').replace(/\.+/g, '.') + '@example.com', date: `2026-${String(1 + (i % 10)).padStart(2, '0')}-${String(3 + (i * 3) % 24).padStart(2, '0')}`, status: STAT[i % 5], consults: (i * 7) % 31 + 1, city: CITIES[i % 6] }
})

const LAW = [
  ['Adv. Sana Imtiaz', 'Family Law', 'Islamabad', 12], ['Adv. Daniyal Qureshi', 'Property Disputes', 'Lahore', 9], ['Adv. Mariam Chaudhry', 'Family Law', 'Karachi', 15],
  ['Adv. Haris Javed', 'Property Disputes', 'Karachi', 7], ['Adv. Nimra Sheikh', 'Family Law', 'Lahore', 6], ['Adv. Rehan Abbasi', 'Property Disputes', 'Islamabad', 18],
  ['Adv. Fatima Zahra', 'Family Law', 'Peshawar', 11], ['Adv. Imran Gill', 'Property Disputes', 'Multan', 8],
]
const LSTAT = ['Verified', 'Verified', 'Pending Verification', 'Verified', 'Pending Verification', 'Verified', 'Rejected', 'Suspended']
export const LAWYERS = LAW.map(([name, spec, city, exp], i) => ({
  id: `LAW-${201 + i}`, name, spec, city, exp, status: LSTAT[i], date: `2026-0${1 + (i % 9)}-1${i}`, bar: ['Islamabad Bar Council', 'Punjab Bar Council', 'Sindh Bar Council', 'Punjab Bar Council', 'Punjab Bar Council', 'Islamabad Bar Council', 'KP Bar Council', 'Punjab Bar Council'][i],
  fee: ['PKR 5,000–10,000', 'PKR 4,000–8,000', 'PKR 6,000–12,000', 'PKR 3,500–7,000', 'PKR 3,000–6,000', 'PKR 8,000–15,000', 'PKR 3,000–6,500', 'PKR 3,500–7,500'][i],
  consult: [2000, 2500, 3000, 3000, 1500, 3500, 1800, 2200][i],   // fee for one consultation (Rs)
  rating: [4.8, 4.6, 4.9, 4.4, 4.5, 4.7, 4.3, 4.2][i], reviews: [64, 41, 88, 23, 19, 72, 14, 11][i], langs: ['English, Urdu', 'Urdu, Punjabi', 'English, Urdu, Sindhi', 'Urdu, Punjabi', 'English, Urdu', 'English, Urdu', 'Urdu, Pashto', 'Urdu, Punjabi, Saraiki'][i],
  enrol: `${['ICT', 'PB', 'SB', 'PB', 'PB', 'ICT', 'KP', 'PB'][i]}-${2026 - exp}-${1104 + i * 37}`,   // bar enrolment number (sample)
  bio: spec === 'Family Law' ? 'Focuses on khula, maintenance, guardianship and custody matters, with a calm, plain-language approach to sensitive family disputes.' : 'Handles tenancy, eviction, possession and title disputes, helping clients understand documents before they reach court.',
}))

export const CASE_STAGES = ['Submitted', 'Under Review', 'Lawyer Assigned', 'In Progress', 'Resolved', 'Closed']
const CT = [['Landlord notice to vacate in 7 days', 'Property Disputes'], ['Khula and dower recovery', 'Family Law'], ['Inheritance share dispute', 'Property Disputes'], ['Child custody arrangement', 'Family Law'], ['Boundary wall encroachment', 'Property Disputes'], ['Monthly maintenance claim', 'Family Law'], ['Rent arrears and deposit', 'Property Disputes'], ['Guardianship petition', 'Family Law'], ['Sale agreement not honoured', 'Property Disputes'], ['Nikah nama clause dispute', 'Family Law']]
export const CASES = CT.map(([title, cat], i) => ({
  id: `PK-${2041 - i}`, title, cat, status: CASE_STAGES[(i * 5) % 6 === 0 ? 1 : (i % 6)], stageIdx: i % 6, user: PEOPLE[i % PEOPLE.length], lawyer: i % 6 === 0 ? '—' : LAWYERS[i % 6].name,
  date: `2026-0${1 + (i % 9)}-${String(5 + i * 2).padStart(2, '0')}`, updated: `${i + 1}h ago`,
}))
CASES.forEach(c => { c.status = CASE_STAGES[c.stageIdx]; if (c.stageIdx < 2) c.lawyer = '—' })
// PK-2041 is the citizen's active case: lawyer assigned and work in progress (matches notifications)
Object.assign(CASES[0], { stageIdx: 3, status: 'In Progress', lawyer: 'Adv. Daniyal Qureshi' })

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const growth = {
  Daily: Array.from({ length: 14 }, (_, i) => ({ name: `D${i + 1}`, users: 40 + ((i * 17) % 29) + i * 2, prev: 34 + ((i * 11) % 23) + i })),
  Weekly: Array.from({ length: 12 }, (_, i) => ({ name: `W${i + 1}`, users: 280 + ((i * 41) % 90) + i * 14, prev: 240 + ((i * 29) % 70) + i * 9 })),
  Monthly: MONTHS.map((m, i) => ({ name: m, users: 900 + i * 135 + ((i * 53) % 140), prev: 760 + i * 100 + ((i * 37) % 110) })),
  Yearly: ['2022', '2023', '2024', '2025', '2026'].map((y, i) => ({ name: y, users: 2100 + i * i * 480 + i * 900, prev: 1500 + i * i * 380 + i * 700 })),
}
export const consults = MONTHS.map((m, i) => ({ name: m, consultations: 1200 + i * 310 + ((i * 97) % 260), analyses: 420 + i * 120 + ((i * 41) % 90) }))
export const categories = [{ name: 'Property Disputes', value: 1480 }, { name: 'Family Disputes', value: 1260 }, { name: 'Tenancy & Eviction', value: 640 }, { name: 'Inheritance', value: 410 }, { name: 'Out of scope (declined)', value: 190 }]
export const usersVsLawyers = MONTHS.slice(0, 9).map((m, i) => ({ name: m, Users: 420 + i * 70 + ((i * 31) % 60), Lawyers: 18 + i * 4 + ((i * 7) % 8) }))
export const activity = [
  { t: 'New registration', d: 'Rabia Hussain joined as a citizen', time: '4 min ago', k: 'user' },
  { t: 'AI consultation', d: 'Tenancy question answered with 4 verified sources', time: '9 min ago', k: 'ai' },
  { t: 'Lawyer verification', d: 'Adv. Haris Javed approved by Hamza Rauf', time: '32 min ago', k: 'verify' },
  { t: 'New case', d: 'PK-2042 submitted — Inheritance share dispute', time: '1 h ago', k: 'case' },
  { t: 'Answer withheld', d: 'Question outside property & family scope', time: '2 h ago', k: 'ai' },
  { t: 'Source indexed', d: 'Muslim Family Laws Ordinance 1961 re-indexed', time: '3 h ago', k: 'verify' },
]
export const topics = [{ name: 'Tenancy & eviction notice', n: 1842 }, { name: 'Khula & dower', n: 1517 }, { name: 'Inheritance shares', n: 1203 }, { name: 'Child custody', n: 986 }, { name: 'Property possession', n: 874 }, { name: 'Maintenance claims', n: 701 }]
export const responseTime = Array.from({ length: 14 }, (_, i) => ({ name: `Day ${i + 1}`, sec: +(11 + Math.sin(i / 2) * 3 + (i % 4)).toFixed(1), failed: (i * 3) % 7 }))
export const KB = [
  { id: 'SRC-01', title: 'Muslim Family Laws Ordinance', type: 'Ordinance', year: 1961, area: 'Family', status: 'Verified', sections: 18 },
  { id: 'SRC-02', title: 'West Pakistan Family Courts Act', type: 'Statute', year: 1964, area: 'Family', status: 'Verified', sections: 41 },
  { id: 'SRC-03', title: 'Dissolution of Muslim Marriages Act', type: 'Statute', year: 1939, area: 'Family', status: 'Verified', sections: 6 },
  { id: 'SRC-04', title: 'Transfer of Property Act', type: 'Statute', year: 1882, area: 'Property', status: 'Verified', sections: 137 },
  { id: 'SRC-05', title: 'Islamabad Rent Restriction Ordinance', type: 'Ordinance', year: 2001, area: 'Property', status: 'Awaiting Review', sections: 33 },
  { id: 'SRC-06', title: 'Specific Relief Act', type: 'Statute', year: 1877, area: 'Property', status: 'Processing', sections: 0 },
  { id: 'SRC-07', title: 'Guardians and Wards Act', type: 'Statute', year: 1890, area: 'Family', status: 'Retired', sections: 54 },
]
// who approved / rejected which lawyer (sample history; new decisions are added in the admin portal)
const dec = (id, li, decision, reason, adminId, admin, role, time) => { const l = LAWYERS[li]; return { id, lawyerId: l.id, lawyer: l.name, bar: l.bar, enrol: l.enrol, spec: l.spec, city: l.city, decision, reason, adminId, admin, role, time } }
export const LAWYER_DECISIONS = [
  dec('DEC-009', 2, 'Documents requested', 'CNIC copy is low quality. Upload a clearer scan of both sides.', 'ADM-02', 'Maryam Khalid', 'Permissioned Admin', '2026-11-16 12:40'),
  dec('DEC-008', 3, 'Approved', '', 'ADM-01', 'Hamza Rauf', 'Super Admin', '2026-11-15 14:20'),
  dec('DEC-007', 6, 'Rejected', 'Licence documents unreadable. Enrolment number could not be matched with the bar council record.', 'ADM-01', 'Hamza Rauf', 'Super Admin', '2026-11-14 10:12'),
  dec('DEC-006', 7, 'Suspended', 'Profile headline claimed a "guaranteed win" (reported content PRF-114).', 'ADM-02', 'Maryam Khalid', 'Permissioned Admin', '2026-11-09 16:05'),
  dec('DEC-005', 6, 'Documents requested', 'Bar council licence page 2 is missing.', 'ADM-02', 'Maryam Khalid', 'Permissioned Admin', '2026-11-02 11:30'),
  dec('DEC-004', 5, 'Approved', '', 'ADM-02', 'Maryam Khalid', 'Permissioned Admin', '2026-10-21 15:10'),
  dec('DEC-003', 7, 'Approved', '', 'ADM-01', 'Hamza Rauf', 'Super Admin', '2026-10-08 10:45'),
  dec('DEC-002', 1, 'Approved', '', 'ADM-02', 'Maryam Khalid', 'Permissioned Admin', '2026-10-02 09:20'),
  dec('DEC-001', 0, 'Approved', '', 'ADM-01', 'Hamza Rauf', 'Super Admin', '2026-09-05 13:00'),
]
export const AUDIT = [
  ['Hamza Rauf', 'Approved lawyer', 'LAW-204 · Adv. Haris Javed', '2026-11-15 14:20'], ['Hamza Rauf', 'Marked source verified', 'SRC-02 · Family Courts Act', '2026-11-15 11:02'],
  ['Maryam Khalid', 'Suspended user', 'USR-1005', '2026-11-14 17:45'], ['Hamza Rauf', 'Rejected lawyer', 'LAW-207 · Documents unreadable', '2026-11-14 10:12'],
  ['Maryam Khalid', 'Retired source', 'SRC-07 · Guardians and Wards Act', '2026-11-13 16:30'], ['Hamza Rauf', 'Removed review', 'REV-882 · Reported abusive', '2026-11-12 09:48'],
  ['Maryam Khalid', 'Re-indexed source', 'SRC-01 · Family Laws Ordinance', '2026-11-11 13:05'], ['Hamza Rauf', 'Reactivated user', 'USR-1009', '2026-11-10 15:55'],
]
export const REPORTS = [
  { id: 'REV-882', type: 'Review', target: 'Review on Adv. Rehan Abbasi', reason: 'Abusive language', by: 'Usman T.', date: '2026-11-15' },
  { id: 'PRF-114', type: 'Profile', target: 'Headline of Adv. Imran Gill', reason: 'Misleading claim ("guaranteed win")', by: 'Zainab R.', date: '2026-11-14' },
  { id: 'REV-879', type: 'Review', target: 'Review on Adv. Nimra Sheikh', reason: 'Suspected fake review', by: 'Faisal N.', date: '2026-11-13' },
]

// user-side
export const monthlyCases = MONTHS.slice(0, 10).map((m, i) => ({ name: m, new: 8 + ((i * 5) % 9) + i, completed: 5 + ((i * 3) % 8) + Math.floor(i / 2) }))
export const lawyerStatus = [{ name: 'Submitted', value: 6 }, { name: 'Under Review', value: 4 }, { name: 'In Progress', value: 18 }, { name: 'Resolved', value: 31 }, { name: 'Closed', value: 22 }]
export const clientGrowth = MONTHS.slice(0, 10).map((m, i) => ({ name: m, requests: 6 + ((i * 7) % 11) + i * 2 }))
export const CLIENTS = Array.from({ length: 10 }, (_, i) => ({ id: `CL-${3001 + i}`, name: PEOPLE[(i + 2) % PEOPLE.length], email: PEOPLE[(i + 2) % PEOPLE.length].toLowerCase().replace(/ /g, '.') + '@example.com', cases: 1 + (i % 3), last: `${i + 1} day${i ? 's' : ''} ago`, status: ['Active', 'Active', 'Pending', 'Active', 'Inactive'][i % 5] }))
export const REQUESTS = [
  { id: 'REQ-501', client: 'Ayesha Malik', issue: 'Landlord asked me to vacate in 7 days', cat: 'Property Disputes', date: 'Today, 9:12 AM', desc: 'Tenant for 4 years, rent paid monthly. Received a verbal notice. Wants to know rights and a lawful notice period.', status: 'New', checklist: '5 of 8 items ready' },
  { id: 'REQ-502', client: 'Bilal Ahmed', issue: 'Khula procedure and dower recovery', cat: 'Family Law', date: 'Today, 8:30 AM', desc: 'Seeking guidance on filing khula and recovering deferred dower stated in nikah nama.', status: 'New', checklist: '3 of 7 items ready' },
  { id: 'REQ-503', client: 'Hina Farooq', issue: 'Share in father’s inherited plot', cat: 'Property Disputes', date: 'Yesterday', desc: 'Brothers refuse to partition a plot. Has death certificate and succession documents.', status: 'New', checklist: '6 of 9 items ready' },
  { id: 'REQ-504', client: 'Zainab Raza', issue: 'Monthly child maintenance', cat: 'Family Law', date: 'Yesterday', desc: 'Requests monthly maintenance for two children following separation.', status: 'New', checklist: '4 of 6 items ready' },
  { id: 'REQ-498', client: 'Omar Siddiqui', issue: 'Rent arrears and deposit return', cat: 'Property Disputes', date: '2 days ago', desc: 'Former landlord withholding security deposit.', status: 'Pending', checklist: '5 of 6 items ready' },
  { id: 'REQ-495', client: 'Mehwish Khan', issue: 'Guardianship of minor nephew', cat: 'Family Law', date: '3 days ago', desc: 'Guardianship petition after parents’ passing.', status: 'Accepted', checklist: '7 of 8 items ready' },
  { id: 'REQ-490', client: 'Faisal Naeem', issue: 'Boundary wall dispute', cat: 'Property Disputes', date: '5 days ago', desc: 'Neighbour built wall 2 feet into plot.', status: 'Rejected', checklist: '2 of 7 items ready' },
]
export const DOCS = [
  { id: 'D1', name: 'Rent_Agreement_2024.pdf', type: 'PDF', date: '2026-11-02', status: 'Analyzed', cat: 'Tenancy', size: '1.2 MB', method: 'PyMuPDF text layer' },
  { id: 'D2', name: 'Eviction_Notice_Photo.jpg', type: 'JPG', date: '2026-11-04', status: 'Analyzed', cat: 'Tenancy', size: '2.8 MB', method: 'OCR' },
  { id: 'D3', name: 'Nikah_Nama_Scan.pdf', type: 'PDF', date: '2026-10-28', status: 'Processing', cat: 'Family', size: '3.4 MB', method: 'OCR' },
  { id: 'D4', name: 'Rent_Receipts_Q3.pdf', type: 'PDF', date: '2026-10-20', status: 'Analyzed', cat: 'Tenancy', size: '0.8 MB', method: 'PyMuPDF text layer' },
  { id: 'D5', name: 'Property_Sale_Deed.png', type: 'PNG', date: '2026-10-11', status: 'Failed', cat: 'Property', size: '4.9 MB', method: 'OCR' },
  { id: 'D6', name: 'Succession_Certificate.pdf', type: 'PDF', date: '2026-09-30', status: 'Analyzed', cat: 'Inheritance', size: '1.1 MB', method: 'PyMuPDF text layer' },
]
