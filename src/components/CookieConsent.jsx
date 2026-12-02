import { useEffect, useState } from "react";
import { Cookie, X } from "lucide-react";
import AnalyticsPrivacy from "@/components/AnalyticsPrivacy";
import { Button } from "@/components/ui/button";
import { isMetrikaConfigured, isWebvisorConfigured } from "@/components/YandexMetrika";
import { ANALYTICS_CONSENT, COOKIE_SETTINGS_EVENT, WEBVISOR_CONSENT, setCookieConsent, useCookieConsent } from "@/lib/cookie-consent";

export default function CookieConsent() {
  const consent = useCookieConsent();
  const [opened, setOpened] = useState(false);
  const [replayDraft, setReplayDraft] = useState(null);
  const analytics = isMetrikaConfigured();
  const webvisorAvailable = isWebvisorConfigured();
  const webvisor = webvisorAvailable && (replayDraft ?? (consent === WEBVISOR_CONSENT));
  const visible = opened || !consent || (analytics && consent === "all");

  useEffect(() => {
    const show = () => setOpened(true);
    window.addEventListener(COOKIE_SETTINGS_EVENT, show);
    return () => window.removeEventListener(COOKIE_SETTINGS_EVENT, show);
  }, []);

  const saveConsent = (value) => {
    setCookieConsent(value);
    setReplayDraft(null);
    setOpened(false);
  };

  const dismiss = () => {
    if (opened && consent && !(analytics && consent === "all")) {
      setReplayDraft(null);
      setOpened(false);
    } else {
      saveConsent("essential");
    }
  };

  if (!visible) return null;

  return (
    <section aria-labelledby="cookie-settings-title" className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-[100] sm:inset-x-auto sm:bottom-5 sm:left-5 sm:max-w-xl">
      <div className="relative max-h-[calc(100dvh-1.5rem-env(safe-area-inset-bottom))] overflow-y-auto rounded-lg border border-border bg-card/95 p-4 shadow-2xl shadow-foreground/10 backdrop-blur-xl sm:max-h-[calc(100dvh-2.5rem)] sm:p-5">
        <button type="button" onClick={dismiss} className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground" aria-label="Закрыть уведомление" title="Закрыть"><X size={15} /></button>
        <div className="flex items-start gap-3 pr-7">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary"><Cookie size={19} /></span>
          <div>
            <h2 id="cookie-settings-title" className="font-heading text-base font-extrabold">Cookie на ML-Арене</h2>
            <p className="mt-1.5 text-xs leading-5 text-muted-foreground">Необходимые cookie помогают сохранять вход в аккаунт.</p>
            {analytics && <p className="mt-1.5 text-xs leading-5 text-muted-foreground">С вашего согласия Яндекс Метрика считает просмотры страниц и переходы по ссылкам. Выбор можно изменить в настройках cookie.</p>}
          </div>
        </div>
        {webvisorAvailable && (
          <label className="mt-3 flex cursor-pointer items-start gap-2.5 rounded-md border border-border p-3 text-xs leading-5">
            <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-primary" checked={webvisor} onChange={(event) => setReplayDraft(event.target.checked)} />
            <span>
              <span className="block font-semibold">Разрешить Вебвизор</span>
              <span className="block text-muted-foreground">Запись действий на главной и в каталогах. Вход, профили и админка исключены, значения полей скрыты.</span>
            </span>
          </label>
        )}
        {analytics && (
          <details className="mt-3 text-xs leading-5 text-muted-foreground">
            <summary className="w-fit cursor-pointer font-medium text-foreground">Какие данные собираются</summary>
            <div className="mt-2 border-t border-border pt-3">
              <AnalyticsPrivacy showWebvisor={webvisorAvailable} />
            </div>
          </details>
        )}
        <div className="mt-4 grid gap-2 sm:flex sm:flex-wrap sm:justify-end">
          <Button type="button" variant="outline" size="sm" onClick={() => saveConsent("essential")}>Только необходимые</Button>
          {analytics && <Button type="button" variant="outline" size="sm" onClick={() => saveConsent(webvisor ? WEBVISOR_CONSENT : ANALYTICS_CONSENT)}>Разрешить аналитику</Button>}
        </div>
      </div>
    </section>
  );
}
