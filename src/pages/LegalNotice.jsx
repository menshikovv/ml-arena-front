import { ArrowLeft, FileText } from "lucide-react";
import { Link } from "react-router-dom";
import AnalyticsPrivacy from "@/components/AnalyticsPrivacy";
import AuthLayout from "@/components/AuthLayout";
import { Button } from "@/components/ui/button";

export default function LegalNotice({ type }) {
  const privacy = type === "privacy";
  return (
    <AuthLayout wide icon={FileText} title={privacy ? "Политика обработки данных" : "Пользовательское соглашение"} subtitle={privacy ? "Cookie и веб-аналитика" : "Документы Founder Season"}>
      <div className="space-y-4 text-sm leading-7 text-muted-foreground">
        {privacy ? (
          <>
            <AnalyticsPrivacy showWebvisor />
            <p>Вопросы об обработке данных можно направить на <a className="font-medium text-primary underline underline-offset-2" href="mailto:support@mlarena.ru">support@mlarena.ru</a>.</p>
          </>
        ) : (
          <>
            <p>Персональные данные используются только для работы функций ML-Арены и обрабатываются в соответствии с политикой конфиденциальности.</p>
            <p>Перед подключением реальной регистрации здесь будет опубликована полная версия правил участия и использования ML Арены.</p>
          </>
        )}
      </div>
      <Button asChild variant="outline" className="mt-6"><Link to="/login"><ArrowLeft size={15} /> Вернуться ко входу</Link></Button>
    </AuthLayout>
  );
}
