const linkStyle = "font-medium text-primary underline underline-offset-2";

export default function AnalyticsPrivacy({ showWebvisor }) {
  return (
    <div className="space-y-3">
      <p><strong className="text-foreground">Необходимые данные.</strong> ML-Арена использует cookie и хранилище браузера для работы входа, сохранения темы и вашего выбора в настройках cookie.</p>
      <p><strong className="text-foreground">Яндекс Метрика.</strong> Если вы разрешите аналитику, Яндекс получит сведения о просмотрах и нажатиях на отдельные ссылки, а также технические данные: IP-адрес, идентификаторы браузера из cookie и его хранилища, сведения о браузере и устройстве. Статистика помогает понять, какие разделы используют и что нужно улучшить. В событиях просмотра ML-Арена передаёт тип страницы вместо адреса с идентификатором пользователя, поиска или токена.</p>
      {showWebvisor && (
        <p><strong className="text-foreground">Вебвизор.</strong> При отдельном согласии Яндекс может записывать клики, движения указателя, прокрутку и видимые части главной и стартовых страниц блога, соревнований, дуэлей, рейтинга и тарифов. Запись помогает находить проблемы интерфейса. Вход, профили и админка исключены, вводимые значения скрываются. Яндекс хранит <a className={linkStyle} href="https://yandex.ru/support/metrica/ru/webvisor/requirements">записи до 15 дней</a>.</p>
      )}
      <p><strong className="text-foreground">Как отказаться.</strong> Откройте «Настройки cookie» и выберите «Только необходимые», чтобы остановить дальнейшую отправку данных.{showWebvisor && " Чтобы оставить только статистику, снимите галочку «Разрешить Вебвизор» и сохраните выбор."} Отказ не ограничивает доступ к функциям сайта.</p>
      <p>Подробнее: <a className={linkStyle} href="https://yandex.ru/support/metrica/ru/general/cookie-usage">файлы cookie Метрики</a> и <a className={linkStyle} href="https://yandex.ru/legal/confidential/ru/">политика конфиденциальности Яндекса</a>.</p>
    </div>
  );
}
