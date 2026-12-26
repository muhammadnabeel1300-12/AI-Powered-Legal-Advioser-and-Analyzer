import AiChat from '../shared/AiChat'

// Citizen portal: AI Legal Chat
export default function CitizenChat() {
  return <AiChat title="AI Legal Chat" intro="Ask about property or family law in Pakistan"
    examples={['My landlord wants me to leave the shop', 'How do I apply for khula?', 'My brothers are not giving me my share in our father’s property']} />
}
