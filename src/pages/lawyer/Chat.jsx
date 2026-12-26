import AiChat from '../shared/AiChat'

// Lawyer portal: AI Legal Chat. The same assistant, worded for a professional.
export default function LawyerChat() {
  return <AiChat pro title="AI Legal Chat" intro="Find the sections for your matter"
    examples={['Grounds for eviction of a tenant', 'Procedure for khula in the Family Court', 'Partition of inherited property between heirs']} />
}
