import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import Shell from './components/Shell'
import { PageSkeleton } from './components/ui'
const Login = lazy(() => import('./pages/auth/Auth').then(m => ({ default: m.Login })))
const AdminLogin = lazy(() => import('./pages/auth/Auth').then(m => ({ default: m.AdminLogin })))
const Register = lazy(() => import('./pages/auth/Auth').then(m => ({ default: m.Register })))
const Forgot = lazy(() => import('./pages/auth/Auth').then(m => ({ default: m.Forgot })))
const Welcome = lazy(() => import('./pages/auth/Auth').then(m => ({ default: m.Welcome })))
const AdminDashboard = lazy(() => import('./pages/admin/Dashboard'))
const AdminAnalytics = lazy(() => import('./pages/admin/Analytics'))
const AdminUsers = lazy(() => import('./pages/admin/Users'))
const AdminManagement = lazy(() => import('./pages/admin/Admins'))
const AdminActivity = lazy(() => import('./pages/admin/SuperLogs').then(m => ({ default: m.AdminActivity })))
const LawyerDecisions = lazy(() => import('./pages/admin/SuperLogs').then(m => ({ default: m.LawyerDecisions })))
const AdminLawyers = lazy(() => import('./pages/admin/Lawyers').then(m => ({ default: m.AdminLawyers })))
const LawyerVerification = lazy(() => import('./pages/admin/Lawyers').then(m => ({ default: m.LawyerVerification })))
const AdminCases = lazy(() => import('./pages/admin/Cases').then(m => ({ default: m.AdminCases })))
const AdminCaseDetail = lazy(() => import('./pages/admin/Cases').then(m => ({ default: m.AdminCaseDetail })))
const AIMonitoring = lazy(() => import('./pages/admin/Other').then(m => ({ default: m.AIMonitoring })))
const KnowledgeBase = lazy(() => import('./pages/admin/Other').then(m => ({ default: m.KnowledgeBase })))
const Reports = lazy(() => import('./pages/admin/Other').then(m => ({ default: m.Reports })))
const Moderation = lazy(() => import('./pages/admin/Other').then(m => ({ default: m.Moderation })))
const AuditLog = lazy(() => import('./pages/admin/Other').then(m => ({ default: m.AuditLog })))
const AdminSettings = lazy(() => import('./pages/admin/Other').then(m => ({ default: m.AdminSettings })))
const LawyerDashboard = lazy(() => import('./pages/lawyer/Dashboard'))
const LawyerAnalytics = lazy(() => import('./pages/lawyer/Analytics'))
const LCases = lazy(() => import('./pages/lawyer/Cases').then(m => ({ default: m.LCases })))
const LCaseDetail = lazy(() => import('./pages/lawyer/Cases').then(m => ({ default: m.LCaseDetail })))
const Clients = lazy(() => import('./pages/lawyer/ClientsRequests').then(m => ({ default: m.Clients })))
const Requests = lazy(() => import('./pages/lawyer/ClientsRequests').then(m => ({ default: m.Requests })))
const LawyerProfile = lazy(() => import('./pages/lawyer/Profile').then(m => ({ default: m.LawyerProfile })))
const LawyerDocuments = lazy(() => import('./pages/lawyer/Other').then(m => ({ default: m.LawyerDocuments })))
const Calendar = lazy(() => import('./pages/lawyer/Other').then(m => ({ default: m.Calendar })))
const Appointments = lazy(() => import('./pages/lawyer/Practice').then(m => ({ default: m.Appointments })))
const Earnings = lazy(() => import('./pages/lawyer/Practice').then(m => ({ default: m.Earnings })))
const Reviews = lazy(() => import('./pages/lawyer/Practice').then(m => ({ default: m.Reviews })))
const Complaints = lazy(() => import('./pages/shared/Complaints').then(m => ({ default: m.Complaints })))
const AdminComplaints = lazy(() => import('./pages/admin/Operations').then(m => ({ default: m.AdminComplaints })))
const AdminDocuments = lazy(() => import('./pages/admin/Operations').then(m => ({ default: m.AdminDocuments })))
const AdminSystem = lazy(() => import('./pages/admin/Operations').then(m => ({ default: m.AdminSystem })))
const DocumentView = lazy(() => import('./pages/shared/DocumentView').then(m => ({ default: m.DocumentView })))
const MyDocuments = lazy(() => import('./pages/user/Documents').then(m => ({ default: m.MyDocuments })))
const LawyerSettings = lazy(() => import('./pages/lawyer/Other').then(m => ({ default: m.LawyerSettings })))
const UserDashboard = lazy(() => import('./pages/user/Dashboard'))
const Advisor = lazy(() => import('./pages/user/Advisor'))
const CitizenChat = lazy(() => import('./pages/user/Chat'))
const LawyerChat = lazy(() => import('./pages/lawyer/Chat'))
const Marketplace = lazy(() => import('./pages/user/Lawyers').then(m => ({ default: m.Marketplace })))
const PublicProfile = lazy(() => import('./pages/user/Lawyers').then(m => ({ default: m.PublicProfile })))
const MyCases = lazy(() => import('./pages/user/Cases').then(m => ({ default: m.MyCases })))
const MyCaseDetail = lazy(() => import('./pages/user/Cases').then(m => ({ default: m.MyCaseDetail })))
const Messages = lazy(() => import('./pages/user/Other').then(m => ({ default: m.Messages })))
const Notifications = lazy(() => import('./pages/shared/Notifications'))
const LawyerMessages = lazy(() => import('./pages/lawyer/Messages').then(m => ({ default: m.LawyerMessages })))
const Laws = lazy(() => import('./pages/user/Extra').then(m => ({ default: m.Laws })))
const NotFound = lazy(() => import('./pages/user/Extra').then(m => ({ default: m.NotFound })))
const UserAppointments = lazy(() => import('./pages/user/Payments').then(m => ({ default: m.UserAppointments })))
const UserPayments = lazy(() => import('./pages/user/Payments').then(m => ({ default: m.UserPayments })))
const UserSettings = lazy(() => import('./pages/user/Other').then(m => ({ default: m.UserSettings })))

export default function App() {
  return (
    <Suspense fallback={<div style={{ padding: 40 }}><PageSkeleton /></div>}>
    <Routes>
      <Route path="/" element={<Welcome />} />
      <Route path="/login" element={<Login />} />
      <Route path="/login/:role" element={<Navigate to="/login" replace />} />
      <Route path="/admin/login" element={<AdminLogin />} />
      <Route path="/register" element={<Register />} />
      <Route path="/register/:role" element={<Register />} />
      <Route path="/forgot-password" element={<Forgot />} />

      <Route path="/admin" element={<Shell portal="admin" />}>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<AdminDashboard />} />
        <Route path="analytics" element={<AdminAnalytics />} />
        <Route path="users" element={<AdminUsers />} />
        <Route path="admins" element={<AdminManagement />} />
        <Route path="activity" element={<AdminActivity />} />
        <Route path="lawyer-decisions" element={<LawyerDecisions />} />
        <Route path="lawyers" element={<AdminLawyers />} />
        <Route path="lawyers/:id" element={<LawyerVerification />} />
        <Route path="cases" element={<AdminCases />} />
        <Route path="cases/:id" element={<AdminCaseDetail />} />
        <Route path="moderation" element={<Moderation />} />
        <Route path="ai-monitoring" element={<AIMonitoring />} />
        <Route path="knowledge-base" element={<KnowledgeBase />} />
        <Route path="reports" element={<Reports />} />
        <Route path="audit-log" element={<AuditLog />} />
        <Route path="complaints" element={<AdminComplaints />} />
        <Route path="documents" element={<AdminDocuments />} />
        <Route path="system" element={<AdminSystem />} />
        <Route path="settings" element={<AdminSettings />} />
        <Route path="notifications" element={<Notifications portal="admin" />} />
        <Route path="*" element={<NotFound />} />
      </Route>
      <Route path="/lawyer" element={<Shell portal="lawyer" />}>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<LawyerDashboard />} />
        <Route path="analytics" element={<LawyerAnalytics />} />
        <Route path="cases" element={<LCases />} />
        <Route path="cases/:id" element={<LCaseDetail />} />
        <Route path="clients" element={<Clients />} />
        <Route path="requests" element={<Requests />} />
        <Route path="profile" element={<LawyerProfile />} />
        <Route path="documents" element={<LawyerDocuments />} />
        <Route path="documents/:id" element={<DocumentView />} />
        <Route path="complaints" element={<Complaints />} />
        <Route path="calendar" element={<Calendar />} />
        <Route path="appointments" element={<Appointments />} />
        <Route path="earnings" element={<Earnings />} />
        <Route path="reviews" element={<Reviews />} />
        <Route path="settings" element={<LawyerSettings />} />
        <Route path="chat" element={<LawyerChat />} />
        <Route path="messages" element={<LawyerMessages />} />
        <Route path="notifications" element={<Notifications portal="lawyer" />} />
        <Route path="*" element={<NotFound />} />
      </Route>
      <Route path="/user" element={<Shell portal="user" />}>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<UserDashboard />} />
        <Route path="chat" element={<CitizenChat />} />
        <Route path="advisor" element={<Advisor />} />
        <Route path="analyzer" element={<Navigate to="/user/advisor" replace />} />
        <Route path="lawyers" element={<Marketplace />} />
        <Route path="lawyers/:id" element={<PublicProfile />} />
        <Route path="cases" element={<MyCases />} />
        <Route path="cases/:id" element={<MyCaseDetail />} />
        <Route path="messages" element={<Messages />} />
        <Route path="documents" element={<MyDocuments />} />
        <Route path="documents/:id" element={<DocumentView />} />
        <Route path="appointments" element={<UserAppointments />} />
        <Route path="payments" element={<UserPayments />} />
        <Route path="settings" element={<UserSettings />} />
        <Route path="notifications" element={<Notifications portal="user" />} />
        <Route path="complaints" element={<Complaints />} />
        <Route path="laws" element={<Laws />} />
        <Route path="*" element={<NotFound />} />
      </Route>

      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
    </Suspense>
  )
}
