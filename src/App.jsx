import { lazy, Suspense, useEffect } from "react";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { BrowserRouter as Router, Navigate, Route, Routes, useLocation, useSearchParams } from "react-router-dom";
import AppLayout from "@/components/ml/AppLayout";
import CookieConsent from "@/components/CookieConsent";
import ProtectedRoute from "@/components/ProtectedRoute";
import ScrollToTop from "@/components/ScrollToTop";
import { Toaster } from "@/components/ui/toaster";
import UserNotRegisteredError from "@/components/UserNotRegisteredError";
import YandexMetrika from "@/components/YandexMetrika";
import { AuthProvider, useAuth } from "@/lib/AuthContext";
import { api } from "@/api/mlArenaApi";
import PageNotFound from "@/lib/PageNotFound";
import { queryClientInstance } from "@/lib/query-client";
import { SITE_ORIGIN } from "@/lib/yandex-metrika";
const Blog = lazy(() => import("@/pages/Blog"));
const BlogPost = lazy(() => import("@/pages/BlogPost"));
const CompanyDashboard = lazy(() => import("@/pages/CompanyDashboard"));
const CommunityCompetitionCreate = lazy(() => import("@/pages/CommunityCompetitionCreate"));
const CompetitionDetail = lazy(() => import("@/pages/CompetitionDetail"));
const Competitions = lazy(() => import("@/pages/Competitions"));
const Cooperation = lazy(() => import("@/pages/Cooperation"));
const DuelLobby = lazy(() => import("@/pages/DuelLobby"));
const Duels = lazy(() => import("@/pages/Duels"));
const ForgotPassword = lazy(() => import("@/pages/ForgotPassword"));
const Help = lazy(() => import("@/pages/Help"));
const Landing = lazy(() => import("@/pages/LandingNext"));
const Leaderboard = lazy(() => import("@/pages/Leaderboard"));
const RatingMethodology = lazy(() => import("@/pages/Leaderboard").then((module) => ({ default: module.RatingMethodology })));
const LegalNotice = lazy(() => import("@/pages/LegalNotice"));
const Login = lazy(() => import("@/pages/Login"));
const ProfileEdit = lazy(() => import("@/pages/ProfileEdit"));
const Pricing = lazy(() => import("@/pages/Pricing"));
const Profile = lazy(() => import("@/pages/Profile"));
const ResetPassword = lazy(() => import("@/pages/ResetPassword"));
const VerifyEmail = lazy(() => import("@/pages/VerifyEmail"));
const Admin = lazy(() => import("@/pages/Admin"));

const defaultMeta = {
  title: "ML-Арена — соревнования по ИИ и машинному обучению",
  description: "Решайте реальные задачи, участвуйте в дуэлях и подтверждайте навыки результатами.",
};

const pageMeta = [
  ["/blog", "Блог — ML-Арена", "Новости ML-Арены, разборы задач, подготовка к соревнованиям и практические материалы по машинному обучению."],
  ["/competitions", "Соревнования — ML-Арена", "Соревнования по машинному обучению с реальными задачами, рейтингом и призами."],
  ["/duels", "Дуэли 1×1 — ML-Арена", "Быстрые ML-дуэли один на один для проверки навыков и пополнения ML-паспорта."],
  ["/rating", "Рейтинг участников — ML-Арена", "Общий рейтинг участников ML-Арены и путь от Бронзы до Платины."],
  ["/leaderboard", "Рейтинг участников — ML-Арена", "Общий рейтинг участников ML-Арены и путь от Бронзы до Платины."],
  ["/ml-passport", "ML-паспорт — ML-Арена", "Подтвержденные результаты, навыки и достижения участника ML-Арены."],
  ["/profile/edit", "Редактирование профиля — ML-Арена", "Настройка профиля и данных ML-паспорта."],
  ["/profile", "ML-паспорт — ML-Арена", "Подтвержденные результаты, навыки и достижения участника ML-Арены."],
  ["/company/dashboard", "Кабинет компании — ML-Арена", "Управление соревнованиями и поиск ML-специалистов с подтвержденными навыками."],
  ["/pricing", "Тарифы — ML-Арена", "Тарифы ML-Арены для тренировок, соревнований и развития ML-навыков."],
  ["/admin", "Панель администратора — ML-Арена", "Управление платформой ML-Арена."],
  ["/support", "Поддержка — ML-Арена", "Ответы на частые вопросы и форма обращения в поддержку ML-Арены."],
  ["/companies", "Компаниям — ML-Арена", "Практические ML-соревнования, проверка специалистов и совместные проекты для компаний."],
  ["/login", "Вход — ML-Арена", "Войдите в аккаунт ML-Арены."],
  ["/verify-email", "Подтверждение почты — ML-Арена", "Подтвердите адрес электронной почты для входа в ML-Арену."],
  ["/forgot-password", "Восстановление пароля — ML-Арена", "Восстановите доступ к аккаунту ML-Арены."],
  ["/reset-password", "Новый пароль — ML-Арена", "Задайте новый пароль для аккаунта ML-Арены."],
  ["/terms", "Условия использования — ML-Арена", "Условия использования платформы ML-Арена."],
  ["/privacy", "Политика конфиденциальности — ML-Арена", "Политика обработки персональных данных ML-Арены."],
];

function PageMetadata() {
  const { pathname } = useLocation();

  useEffect(() => {
    const matched = pageMeta.find(([path]) => pathname === path || pathname.startsWith(`${path}/`));
    const meta = matched ? { title: matched[1], description: matched[2] } : defaultMeta;
    document.title = meta.title;
    document.querySelector('meta[name="description"]')?.setAttribute("content", meta.description);
    document.querySelector('meta[property="og:title"]')?.setAttribute("content", meta.title);
    document.querySelector('meta[property="og:description"]')?.setAttribute("content", meta.description);
    document.querySelector('meta[name="twitter:title"]')?.setAttribute("content", meta.title);
    document.querySelector('meta[name="twitter:description"]')?.setAttribute("content", meta.description);
    const tag = document.createElement(pathname === "/" ? "link" : "meta");
    if (pathname === "/") {
      tag.rel = "canonical";
      tag.href = SITE_ORIGIN + "/";
    } else {
      tag.name = "robots";
      tag.content = "noindex,nofollow";
    }
    document.head.appendChild(tag);
    return () => tag.remove();
  }, [pathname]);

  return null;
}

function AdminEntry() {
  const { user } = useAuth();
  if (user?.role !== "admin") return <Navigate to="/" replace />;
  return <Admin />;
}

function CompanyEntry() {
  const { user } = useAuth();
  if (user?.role === "admin") return <Navigate to="/admin?section=resources&resource=metrics" replace />;
  if (user?.role !== "organization") return <Navigate to="/" replace />;
  return <CompanyDashboard />;
}

function RouteFallback() {
  return <div className="flex min-h-[50vh] items-center justify-center bg-background" role="status" aria-label="Загрузка страницы"><div className="h-8 w-8 animate-spin rounded-full border-4 border-border border-t-primary" /></div>;
}

function CompetitionInviteAccept() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const invite = useQuery({ queryKey: ["competition-invite", token], queryFn: () => api.communityCompetitions.acceptInvite(token), enabled: Boolean(token), retry: false });
  if (!token) return <Navigate to="/competitions" replace />;
  if (invite.isLoading) return <div className="flex min-h-[50vh] items-center justify-center text-sm text-muted-foreground">Принимаем приглашение…</div>;
  if (invite.error) return <div className="mx-auto max-w-xl px-5 py-16 text-center"><h1 className="font-heading text-2xl font-extrabold">Приглашение не принято</h1><p className="mt-3 text-sm text-muted-foreground">{invite.error.message}</p></div>;
  return <Navigate to={`/competitions/${invite.data?.competition_id || invite.data?.competition?.id || ""}`} replace />;
}

function AppRoutes() {
  const { authError } = useAuth();
  if (authError?.type === "user_not_registered") return <UserNotRegisteredError />;

  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Navigate to="/login" replace />} />
      <Route path="/verify-email" element={<VerifyEmail />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      <Route element={<ProtectedRoute />}>
        <Route path="/terms" element={<LegalNotice type="terms" />} />
        <Route path="/privacy" element={<LegalNotice type="privacy" />} />
        <Route path="/help" element={<Navigate to="/support" replace />} />
        <Route path="/contacts" element={<Navigate to="/support" replace />} />
        <Route path="/contacts/cooperation" element={<Navigate to="/companies" replace />} />
        <Route path="/cooperation" element={<Navigate to="/companies" replace />} />

        <Route element={<AppLayout />}>
          <Route path="/blog" element={<Blog />} />
          <Route path="/blog/:slug" element={<BlogPost />} />
          <Route path="/companies" element={<Cooperation embedded />} />
          <Route path="/support" element={<Help embedded />} />
          <Route path="/competitions/invites/accept" element={<CompetitionInviteAccept />} />
          <Route path="/competitions" element={<Competitions />} />
          <Route path="/competitions/community/create" element={<CommunityCompetitionCreate />} />
          <Route path="/competitions/:id/:section?" element={<CompetitionDetail />} />
          <Route path="/duels" element={<Duels />} />
          <Route path="/duels/matchmaking" element={<Duels />} />
          <Route path="/duels/history" element={<Duels />} />
          <Route path="/duels/rating" element={<Duels />} />
          <Route path="/duels/challenges/:attemptId" element={<Duels />} />
          <Route path="/duels/:id/:stage?" element={<DuelLobby />} />
          <Route path="/rating" element={<Leaderboard />} />
          <Route path="/rating/methodology" element={<RatingMethodology />} />
          <Route path="/ml-passport" element={<Navigate to="/profile" replace />} />
          <Route path="/leaderboard" element={<Navigate to="/rating" replace />} />
          <Route path="/pricing" element={<Pricing />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/profile/me" element={<Navigate to="/profile" replace />} />
          <Route path="/profile/:id" element={<Profile />} />
          <Route path="/profile/edit" element={<ProfileEdit />} />
          <Route path="/company/dashboard" element={<CompanyEntry />} />
          <Route path="/admin" element={<AdminEntry />} />
        </Route>
        <Route path="*" element={<PageNotFound />} />
      </Route>
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router><PageMetadata /><ScrollToTop /><AppRoutes /><CookieConsent /><YandexMetrika /></Router>
        <Toaster />
      </QueryClientProvider>
    </AuthProvider>
  );
}
