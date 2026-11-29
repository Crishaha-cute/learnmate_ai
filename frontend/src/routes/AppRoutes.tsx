import { Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "../layouts/AppShell";
import { AuthPage } from "../pages/AuthPage";
import { DashboardPage } from "../pages/DashboardPage";
import { DocumentsPage } from "../pages/DocumentsPage";
import { LearningPage } from "../pages/LearningPage";
import { LearningSessionPage } from "../pages/LearningSessionPage";
import { GeneratedQuizPage } from "../pages/GeneratedQuizPage";
import { PasswordRecoveryPage, VerifyEmailPage } from "../pages/RecoveryPages";
import { LeaderboardPage, ProfilePage, SettingsPage } from "../pages/FeaturePages";
import { QuizzesPage } from "../pages/QuizzesPage";
import { ChoosePetPage, NamePetPage } from "../pages/PetSetupPages";
import { PetsPage } from "../pages/PetsPage";
import { LandingPage, OnboardingPage, SplashPage } from "../pages/WelcomePages";
import { useAuth } from "../hooks/useAuth";
import { PetStatus } from "../components/PetStatus";
import { AuthStatus } from "../components/AuthStatus";
import { useDemo } from "../hooks/useDemo";
import { WorkspaceProvider } from "../hooks/WorkspaceProvider";
import { FlashcardsPage } from "../pages/FlashcardsPage";
import { StudyAssistantPage } from "../pages/StudyAssistantPage";
import { ProgressPage } from "../pages/ProgressPage";
import { TeacherDashboardPage } from "../pages/TeacherDashboardPage";

function ProtectedShell() {
 const { profile, isPetLoading, petLoadError } = useDemo();
 const { user, isAuthenticated, isLoading, error } = useAuth();
 if (isLoading || error) return <AuthStatus />;
 if (!isAuthenticated) return <Navigate to="/login" replace />;
 if (user?.role === "teacher") return <Navigate to="/teacher/dashboard" replace />;
 if (isPetLoading || petLoadError) return <PetStatus />;
 if (!profile.petSetupComplete || !profile.petSpecies || profile.petName.trim().length < 1) {
  return <Navigate to={profile.petSetupComplete && profile.petSpecies ? "/name-pet" : "/choose-pet"} replace />;
 }
 return <WorkspaceProvider key={profile.email.trim().toLowerCase()} email={profile.email}><AppShell /></WorkspaceProvider>;
}

function TeacherProtectedShell() {
 const { user, isAuthenticated, isLoading, error } = useAuth();
 if (isLoading || error) return <AuthStatus />;
 if (!isAuthenticated) return <Navigate to="/teacher/login" replace />;
 if (user?.role !== "teacher") return <Navigate to="/dashboard" replace />;
 return <TeacherDashboardPage />;
}
export function AppRoutes() {
 return <Routes>
  <Route path="/" element={<SplashPage />} /><Route path="/welcome" element={<LandingPage />} /><Route path="/onboarding" element={<OnboardingPage />} />
  <Route path="/login" element={<AuthPage key="login" mode="login" />} /><Route path="/register" element={<AuthPage key="register" mode="register" />} />
  <Route path="/teacher/login" element={<AuthPage key="teacher-login" mode="login" portal="teacher" />} /><Route path="/teacher/register" element={<AuthPage key="teacher-register" mode="register" portal="teacher" />} />
  <Route path="/teacher/dashboard" element={<TeacherProtectedShell />} />
  <Route path="/choose-pet" element={<ChoosePetPage />} /><Route path="/name-pet" element={<NamePetPage />} />
  <Route element={<ProtectedShell />}><Route path="/quiz/:sessionId" element={<GeneratedQuizPage />} /><Route path="/learning" element={<LearningPage />} /><Route path="/learning/:sessionId" element={<LearningSessionPage />} /><Route path="/dashboard" element={<DashboardPage />} /><Route path="/documents" element={<DocumentsPage />} /><Route path="/materials" element={<Navigate to="/documents" replace />} /><Route path="/pets" element={<PetsPage />} /><Route path="/quizzes" element={<QuizzesPage />} /><Route path="/leaderboard" element={<LeaderboardPage />} /><Route path="/flashcards" element={<FlashcardsPage />} /><Route path="/tutor" element={<StudyAssistantPage />} /><Route path="/progress" element={<ProgressPage />} /><Route path="/profile" element={<ProfilePage />} /><Route path="/settings" element={<SettingsPage />} /></Route>
  <Route path="*" element={<Navigate to="/" replace />} />
  <Route path="/forgot-password" element={<PasswordRecoveryPage />} /><Route path="/reset-password" element={<PasswordRecoveryPage reset />} /><Route path="/verify-email" element={<VerifyEmailPage />} />
 </Routes>;
}
