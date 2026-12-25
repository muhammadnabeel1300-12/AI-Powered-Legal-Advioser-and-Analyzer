// Case progress: labels shown in the UI and the matching status values stored in MongoDB (cases.status)
export const CASE_STAGES = ['Submitted', 'Under Review', 'Lawyer Assigned', 'In Progress', 'Resolved', 'Closed']
export const STAGE_KEY = ['submitted', 'under_review', 'lawyer_assigned', 'in_progress', 'resolved', 'closed']

// the kinds of document the analysis knows (same keys as the server)
export const DOC_KINDS = { rent_agreement: 'Rent agreement', sale_deed: 'Sale deed', sale_agreement: 'Agreement to sell', property_agreement: 'Property agreement', marriage: 'Marriage document', divorce: 'Divorce document',
  family_dispute: 'Family dispute document', inheritance: 'Inheritance document', power_of_attorney: 'Power of attorney', affidavit: 'Affidavit', legal_notice: 'Legal notice', court_order: 'Court order', fir: 'FIR', other: 'Other legal document' }

export const COMPLAINT_KINDS = { lawyer: 'A lawyer', account: 'My account', technical: 'Something does not work', legal_content: 'A mistake in a law or an answer', privacy: 'Privacy', payment: 'A payment or fee', other: 'Something else' }
export const COMPLAINT_STATUS = { open: ['New', 'info'], in_progress: ['In progress', 'warning'], resolved: ['Solved', 'success'], closed: ['Closed', ''] }
